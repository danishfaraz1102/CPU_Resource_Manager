from flask import Flask, render_template, jsonify, request
import psutil
import platform
import time

app = Flask(__name__)
_started = time.time()

@app.route("/")
def home():
    return render_template("index.html")

@app.route("/api/stats")
def stats():
    vm = psutil.virtual_memory()
    disk = psutil.disk_usage("/")
    net = psutil.net_io_counters()
    boot = psutil.boot_time()
    return jsonify({
        "cpu": psutil.cpu_percent(interval=0.25),
        "cpu_per_core": psutil.cpu_percent(interval=None, percpu=True),
        "ram": vm.percent,
        "ram_used_gb": round(vm.used / (1024**3), 2),
        "ram_total_gb": round(vm.total / (1024**3), 2),
        "disk": disk.percent,
        "disk_used_gb": round(disk.used / (1024**3), 2),
        "disk_total_gb": round(disk.total / (1024**3), 2),
        "threads": psutil.cpu_count(logical=True),
        "physical_cores": psutil.cpu_count(logical=False),
        "platform": platform.system() + " " + platform.release(),
        "uptime_seconds": int(time.time() - boot),
        "network_sent_mb": round(net.bytes_sent / (1024**2), 1),
        "network_recv_mb": round(net.bytes_recv / (1024**2), 1)
    })

@app.route("/api/processes")
def processes():
    rows = []
    for p in psutil.process_iter(["pid", "name", "username", "memory_info", "status"]):
        try:
            info = p.info
            rows.append({
                "pid": info["pid"],
                "name": info["name"] or "Unknown",
                "user": info["username"] or "-",
                "memory_mb": round(info["memory_info"].rss / (1024**2), 1) if info["memory_info"] else 0,
                "status": info["status"] or "-"
            })
        except (psutil.NoSuchProcess, psutil.AccessDenied, psutil.ZombieProcess):
            continue
    rows.sort(key=lambda x: x["memory_mb"], reverse=True)
    return jsonify(rows[:100])

def schedule_jobs(jobs, algorithm, quantum=2):
    # Jobs: {pid, arrival, burst, priority}. Lower priority number = higher priority.
    pending = sorted([dict(j) for j in jobs], key=lambda x: (x["arrival"], x["pid"]))
    remaining = {j["pid"]: j["burst"] for j in pending}
    start_times, finish_times, gantt = {}, {}, []
    time_now = 0
    completed = set()

    if algorithm in ("FCFS", "SJF", "PRIORITY"):
        while len(completed) < len(pending):
            ready = [j for j in pending if j["pid"] not in completed and j["arrival"] <= time_now]
            if not ready:
                next_arrival = min(j["arrival"] for j in pending if j["pid"] not in completed)
                if next_arrival > time_now:
                    gantt.append({"pid": "IDLE", "start": time_now, "end": next_arrival})
                    time_now = next_arrival
                ready = [j for j in pending if j["pid"] not in completed and j["arrival"] <= time_now]
            if algorithm == "FCFS":
                job = min(ready, key=lambda x: (x["arrival"], x["pid"]))
            elif algorithm == "SJF":
                job = min(ready, key=lambda x: (x["burst"], x["arrival"], x["pid"]))
            else:
                job = min(ready, key=lambda x: (x["priority"], x["arrival"], x["pid"]))
            pid = job["pid"]
            start_times.setdefault(pid, time_now)
            end = time_now + job["burst"]
            gantt.append({"pid": pid, "start": time_now, "end": end})
            time_now = end
            finish_times[pid] = time_now
            completed.add(pid)
    elif algorithm == "RR":
        from collections import deque
        queue, i = deque(), 0
        while len(completed) < len(pending):
            while i < len(pending) and pending[i]["arrival"] <= time_now:
                queue.append(pending[i]); i += 1
            if not queue:
                next_arrival = pending[i]["arrival"]
                if next_arrival > time_now:
                    gantt.append({"pid": "IDLE", "start": time_now, "end": next_arrival})
                    time_now = next_arrival
                continue
            job = queue.popleft()
            pid = job["pid"]
            start_times.setdefault(pid, time_now)
            run = min(quantum, remaining[pid])
            end = time_now + run
            gantt.append({"pid": pid, "start": time_now, "end": end})
            time_now = end
            remaining[pid] -= run
            while i < len(pending) and pending[i]["arrival"] <= time_now:
                queue.append(pending[i]); i += 1
            if remaining[pid] > 0:
                queue.append(job)
            else:
                finish_times[pid] = time_now
                completed.add(pid)
    else:
        raise ValueError("Unsupported scheduling algorithm")

    result = []
    for j in pending:
        pid = j["pid"]
        turnaround = finish_times[pid] - j["arrival"]
        waiting = turnaround - j["burst"]
        response = start_times[pid] - j["arrival"]
        result.append({
            "pid": pid, "arrival": j["arrival"], "burst": j["burst"],
            "priority": j["priority"], "start": start_times[pid],
            "finish": finish_times[pid], "waiting": waiting,
            "turnaround": turnaround, "response": response
        })
    return {
        "algorithm": algorithm, "gantt": gantt, "results": result,
        "avg_waiting": round(sum(x["waiting"] for x in result) / len(result), 2),
        "avg_turnaround": round(sum(x["turnaround"] for x in result) / len(result), 2)
    }

@app.route("/api/schedule", methods=["POST"])
def schedule():
    data = request.get_json(silent=True) or {}
    try:
        jobs = data.get("jobs", [])
        if not jobs:
            return jsonify({"error": "Add at least one process."}), 400
        clean = []
        for index, j in enumerate(jobs, 1):
            arrival, burst = int(j.get("arrival", 0)), int(j.get("burst", 0))
            priority = int(j.get("priority", 1))
            if arrival < 0 or burst <= 0:
                return jsonify({"error": "Arrival must be 0 or greater and burst must be greater than 0."}), 400
            clean.append({"pid": f"P{index}", "arrival": arrival, "burst": burst, "priority": priority})
        algorithm = data.get("algorithm", "FCFS").upper()
        quantum = max(1, int(data.get("quantum", 2)))
        return jsonify(schedule_jobs(clean, algorithm, quantum))
    except (ValueError, TypeError) as exc:
        return jsonify({"error": str(exc)}), 400

if __name__ == "__main__":
    # Local-only dashboard; open http://127.0.0.1:5000
    app.run(host="127.0.0.1", port=5000, debug=True)
