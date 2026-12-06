# NEXORA — CPU Resource Manager

A local system-monitoring dashboard and CPU scheduling simulator built with Python, Flask, and `psutil`. NEXORA displays live resource statistics and running processes from the machine hosting the app, and lets you compare classic CPU scheduling algorithms using sample workloads.

**Author:** [@danishfaraz1102](https://github.com/danishfaraz1102)

## Features

- **Live resource overview:** CPU, memory, disk usage, logical and physical core counts, operating system, uptime, and cumulative network traffic.
- **CPU history:** A browser-rendered chart showing recent CPU utilization samples.
- **Process viewer:** Lists up to 100 active processes, ordered by resident memory use, with search by name or PID. The list can be refreshed on demand.
- **Scheduling simulator:** Run FCFS, non-preemptive Shortest Job First (SJF), non-preemptive Priority, or Round Robin (RR) against entered process workloads.
- **Scheduling results:** View an execution timeline, per-process start and finish times, waiting and turnaround times, and average waiting and turnaround times.
- **Local-first operation:** The Flask development server binds to `127.0.0.1` by default. The app does not terminate or modify operating-system processes.

## Requirements

- Python 3.10 or newer
- pip
- A supported desktop operating system with process and system metrics available through `psutil`

Google Fonts are loaded from the internet for the dashboard typography. The application and its core functionality do not depend on that connection.

## Getting started

### 1. Get the project

Clone the repository:

```bash
git clone https://github.com/danishfaraz1102/CPU_Resource_Manager.git
cd CPU_Resource_Manager
```

Alternatively, download and extract the repository, then open a terminal in the project folder.

### 2. Create and activate a virtual environment

**Windows PowerShell:**

```powershell
py -m venv .venv
.venv\Scripts\Activate.ps1
```

**Windows Command Prompt:**

```bat
py -m venv .venv
.venv\Scripts\activate.bat
```

**macOS or Linux:**

```bash
python3 -m venv .venv
source .venv/bin/activate
```

### 3. Install dependencies and run

```bash
python -m pip install -r requirements.txt
python app.py
```

Open [http://127.0.0.1:5000](http://127.0.0.1:5000) in your browser. Stop the server with **Ctrl+C** in the terminal. If the `python` command is not available on Windows, use `py` instead.

## Using the dashboard

The overview refreshes system statistics every two seconds. The running-process table loads when the page opens; use **Refresh list** to update it and the search field to filter by process name or PID.

To run a scheduling simulation:

1. Choose an algorithm.
2. Enter each process's arrival time and burst time. Enter a priority for the Priority algorithm; a smaller number means a higher priority.
3. For Round Robin, set a time quantum (the default is 2).
4. Add one or more processes and select **Run scheduling simulation**.

Arrival times must be whole numbers greater than or equal to zero; burst times and the Round Robin quantum must be positive. Time values are arbitrary simulation units, not seconds. The simulator operates only on the entered jobs and does not affect the operating system scheduler.

## Scheduling algorithms

| Algorithm | Behavior |
| --- | --- |
| FCFS | Runs ready processes in arrival order; ties are resolved by process order. |
| SJF | Selects the ready process with the shortest burst; non-preemptive. |
| Priority | Selects the ready process with the smallest priority value; non-preemptive. |
| RR | Runs each ready process for at most one time quantum, then queues unfinished work again. |

When no process has arrived yet, the simulator records the gap as **IDLE** in the timeline. Waiting time is turnaround time minus burst time; turnaround time is finish time minus arrival time.

## HTTP API

The Flask app provides these JSON endpoints:

| Method and path | Description |
| --- | --- |
| `GET /` | Serves the dashboard. |
| `GET /api/stats` | Returns current CPU, memory, disk, core, OS, uptime, and network statistics. |
| `GET /api/processes` | Returns up to 100 processes sorted by memory use. |
| `POST /api/schedule` | Simulates a scheduling workload and returns the timeline and metrics. |

Example scheduling request:

```json
{
  "algorithm": "RR",
  "quantum": 2,
  "jobs": [
    { "arrival": 0, "burst": 5, "priority": 2 },
    { "arrival": 1, "burst": 3, "priority": 1 }
  ]
}
```

Supported `algorithm` values are `FCFS`, `SJF`, `PRIORITY`, and `RR`. The response includes `gantt`, `results`, `avg_waiting`, and `avg_turnaround`. Invalid or empty workloads return an error with HTTP status `400`.

## Project structure

```text
CPU_Resource_Manager/
├── app.py                  # Flask routes, system metrics, and scheduling logic
├── requirements.txt        # Python dependencies
├── templates/
│   └── index.html          # Dashboard markup
└── static/
    ├── css/
    │   └── style.css       # Dashboard styles
    └── js/
        └── app.js          # Browser updates, charts, and interactions
```

## Dependencies

- [Flask](https://flask.palletsprojects.com/) serves the dashboard and JSON API.
- [psutil](https://psutil.readthedocs.io/) reads system and process statistics.

## Notes and limitations

- The app binds to `127.0.0.1:5000` and is intended for local use. Do not expose the built-in Flask development server to an untrusted network.
- The process view is read-only. Some process details may be unavailable because of operating-system permissions; inaccessible or short-lived processes are skipped.
- The process endpoint returns at most 100 processes and may take time to enumerate systems with many running processes.
- Disk utilization is read from the filesystem root path (`/`); the reported volume depends on how that path is mapped on the host operating system.
- Flask's built-in development server is intended for development and local demonstration, not production hosting.

## License

No license file is currently included. Contact the author for permission before redistributing or reusing this project.
<img width="1916" height="957" alt="image" src="https://github.com/user-attachments/assets/fabb5bf8-12b2-4e18-901a-e77f75fc471b" />



