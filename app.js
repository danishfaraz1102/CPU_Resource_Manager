const $ = id => document.getElementById(id);
let jobs = [], processData = [], cpuHistory = Array(30).fill(0);
const palette = ['#7863e8','#3996d9','#28b98b','#e99a55','#d76b9b','#63758f'];

function formatUptime(seconds){
  const d=Math.floor(seconds/86400), h=Math.floor(seconds%86400/3600), m=Math.floor(seconds%3600/60);
  return `${d}d ${h}h ${m}m`;
}
function setMetric(name, value){
  $(name+'Value').textContent = value;
  $(name+'Bar').style.width = `${Math.max(0,Math.min(100,Number(value)))}%`;
}
async function loadStats(){
  try{
    const r=await fetch('/api/stats'); if(!r.ok) throw new Error('Stats unavailable');
    const s=await r.json();
    setMetric('cpu',s.cpu.toFixed(1)); setMetric('ram',s.ram.toFixed(1)); setMetric('disk',s.disk.toFixed(1));
    $('coresValue').textContent=s.threads; $('coresBar').style.width='100%';
    $('ramMeta').textContent=`${s.ram_used_gb} GB used / ${s.ram_total_gb} GB total`;
    $('diskMeta').textContent=`${s.disk_used_gb} GB used / ${s.disk_total_gb} GB total`;
    $('coresMeta').textContent=`Physical cores: ${s.physical_cores}`;
    $('osValue').textContent=s.platform; $('uptimeValue').textContent=formatUptime(s.uptime_seconds);
    $('sentValue').textContent=s.network_sent_mb+' MB'; $('recvValue').textContent=s.network_recv_mb+' MB';
    $('chartCurrent').textContent=s.cpu.toFixed(1)+'%';
    cpuHistory.push(s.cpu); cpuHistory.shift(); drawChart();
  }catch(e){console.error(e)}
}
function drawChart(){
  const canvas=$('cpuChart'), rect=canvas.getBoundingClientRect(), dpr=window.devicePixelRatio||1;
  canvas.width=rect.width*dpr; canvas.height=rect.height*dpr;
  const ctx=canvas.getContext('2d'); ctx.scale(dpr,dpr);
  const w=rect.width,h=rect.height,pad=5;
  ctx.strokeStyle='#eef0f6';ctx.lineWidth=1;
  for(let i=0;i<4;i++){let y=pad+i*(h-2*pad)/3;ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke()}
  const pts=cpuHistory.map((v,i)=>({x:i*(w/(cpuHistory.length-1)),y:h-pad-(v/100)*(h-2*pad)}));
  ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.lineTo(w,h);ctx.lineTo(0,h);ctx.closePath();ctx.fillStyle='rgba(120,99,232,.09)';ctx.fill();
  ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.strokeStyle='#806be8';ctx.lineWidth=2;ctx.stroke();
}
async function loadProcesses(){
  try{
    const r=await fetch('/api/processes');processData=await r.json();renderProcesses();
  }catch(e){$('processRows').innerHTML='<tr><td colspan="5" class="empty">Could not load processes.</td></tr>'}
}
function renderProcesses(){
  const q=$('processSearch').value.toLowerCase();
  const rows=processData.filter(p=>p.name.toLowerCase().includes(q)||String(p.pid).includes(q));
  $('processCount').textContent=`${rows.length} processes`;
  $('processRows').innerHTML=rows.map(p=>`<tr><td>${escapeHtml(p.name)}</td><td>${p.pid}</td><td>${p.memory_mb.toFixed(1)} MB</td><td><span class="tag">${escapeHtml(p.status)}</span></td><td>${escapeHtml(p.user)}</td></tr>`).join('')||'<tr><td colspan="5" class="empty">No matching processes.</td></tr>';
}
function escapeHtml(v){return String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function renderJobs(){
  $('jobList').innerHTML=jobs.length?jobs.map((j,i)=>`<div class="job-row"><span><b>P${i+1}</b> &nbsp; AT ${j.arrival} · BT ${j.burst} · Priority ${j.priority}</span><button class="remove-job" data-index="${i}" title="Remove">×</button></div>`).join(''):'<div class="empty">No processes added yet.</div>';
  document.querySelectorAll('.remove-job').forEach(b=>b.onclick=()=>{jobs.splice(Number(b.dataset.index),1);renderJobs()});
}
$('addProcess').onclick=()=>{
  const arrival=Number($('arrival').value),burst=Number($('burst').value),priority=Number($('priority').value);
  if(!Number.isInteger(arrival)||arrival<0||!Number.isInteger(burst)||burst<1||!Number.isInteger(priority)){ $('scheduleError').textContent='Enter valid whole numbers. Arrival ≥ 0 and burst ≥ 1.';return}
  jobs.push({arrival,burst,priority});$('scheduleError').textContent='';renderJobs();
};
$('clearProcesses').onclick=()=>{jobs=[];renderJobs();$('results').classList.add('hidden');$('emptyResults').classList.remove('hidden')};
$('algorithm').onchange=()=> $('quantumWrap').classList.toggle('hidden',$('algorithm').value!=='RR');
$('runSchedule').onclick=async()=>{
  $('scheduleError').textContent='';
  if(!jobs.length){$('scheduleError').textContent='Add at least one process first.';return}
  const res=await fetch('/api/schedule',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jobs,algorithm:$('algorithm').value,quantum:Number($('quantum').value)})});
  const data=await res.json();if(!res.ok){$('scheduleError').textContent=data.error||'Simulation failed';return}
  showResults(data);
};
function showResults(data){
  $('emptyResults').classList.add('hidden');$('results').classList.remove('hidden');
  $('avgWaiting').textContent=data.avg_waiting;$('avgTurnaround').textContent=data.avg_turnaround;
  const total=Math.max(1,...data.gantt.map(g=>g.end));
  $('gantt').innerHTML=data.gantt.map((g,i)=>`<div class="gantt-block" title="${g.pid}: ${g.start}–${g.end}" style="width:${(g.end-g.start)/total*100}%;background:${g.pid==='IDLE'?'#aeb5c2':palette[Number(String(g.pid).replace('P',''))%palette.length]}">${g.pid}</div>`).join('');
  $('ganttAxis').innerHTML=`<span>0</span><span>${total} time units</span>`;
  $('resultRows').innerHTML=data.results.map(r=>`<tr><td>${r.pid}</td><td>${r.start}</td><td>${r.finish}</td><td>${r.waiting}</td><td>${r.turnaround}</td></tr>`).join('');
}
function tickClock(){$('clock').textContent=new Date().toLocaleTimeString()}
loadStats();loadProcesses();tickClock();setInterval(loadStats,2000);setInterval(tickClock,1000);
$('refreshProcesses').onclick=loadProcesses;$('processSearch').oninput=renderProcesses;
window.addEventListener('resize',drawChart);
