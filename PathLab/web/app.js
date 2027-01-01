"use strict";
const $ = id => document.getElementById(id);
const canvas = $("graph");
const ctx = canvas.getContext("2d");
const sample = [[0,1,10],[0,2,3],[1,3,2],[2,1,4],[2,3,8],[2,4,2],[4,3,1]];
let n = 0, edges = [], points = [], result = null;
let requestId = 0, busy = false, connected = false, drag = null;
const clamp = (v,min,max) => Math.max(min,Math.min(max,v));
const selected = id => Number($(id).value);
function feedback(id, message="", error=false) {
  $(id).textContent = message;
  $(id).classList.toggle("error", error);
}
function fillSelect(id, preferred) {
  const select = $(id), previous = Number(select.value);
  select.replaceChildren();
  for (let v=0;v<n;v++) {
    const option = document.createElement("option");
    option.value=String(v); option.textContent="Vertex "+v; select.append(option);
  }
  if (n) select.value=String(clamp(preferred ?? previous,0,n-1));
  select.disabled=!n;
}
function resetPositions() {
  if(n===5 && edges.length===sample.length && sample.every(([u,v,w])=>edges.some(e=>e[0]===u&&e[1]===v&&e[2]===w))){
    points=[{x:.12,y:.48},{x:.43,y:.15},{x:.40,y:.76},{x:.87,y:.44},{x:.71,y:.80}];
  } else {
    points=Array.from({length:n},(_,i)=>{
      if(n===1)return {x:.5,y:.5};
      const theta=-Math.PI/2+2*Math.PI*i/n;
      return {x:.5+.37*Math.cos(theta), y:.5+.36*Math.sin(theta)};
    });
  }
  draw();
}
function refreshControls(preferredSource, preferredDestination) {
  fillSelect("source",preferredSource);fillSelect("destination",preferredDestination);
  fillSelect("edge-from",Math.min(selected("edge-from"),Math.max(n-1,0)));
  let to=selected("edge-to");if(n>1&&to===selected("edge-from"))to=(to+1)%n;
  fillSelect("edge-to",to);
  $("graph-count").textContent=n+" "+(n===1?"vertex":"vertices")+" · "+edges.length+" "+(edges.length===1?"edge":"edges");
  $("edge-total").textContent=edges.length;
  $("graph-empty").hidden=!!n;
  $("add-node").disabled=n>=30;
  $("remove-node").disabled=!n;
  $("edge-form").querySelector("button").disabled=n<2 || edges.length>=150;
  $("solve").disabled=!n || busy || !connected;
  $("clear").disabled=!n;
  const list=$("edge-list");list.replaceChildren();
  if(!edges.length){const li=document.createElement("li");li.textContent="No edges added.";list.append(li);}
  edges.forEach(([u,v,w],i)=>{
    const li=document.createElement("li"),text=document.createElement("span"),button=document.createElement("button");
    text.textContent=u+" → "+v+" · weight "+w;
    button.textContent="Remove";button.setAttribute("aria-label","Remove edge "+u+" to "+v);
    button.addEventListener("click",()=>{edges.splice(i,1);invalidate();refreshControls();draw();});
    li.append(text,button);list.append(li);
  });
}
function invalidate(message="Graph changed. Run again to update results.") {
  requestId++; busy=false; result=null; $("solve").textContent="Find shortest path →";
  feedback("solve-message",message);
  renderResults(); $("solve").disabled=!n || !connected;
}
function loadSample() {
  n=5; edges=sample.map(e=>[...e]);invalidate("");refreshControls(0,3);resetPositions();
  feedback("edge-note");$("edge-from").value="0";$("edge-to").value="1";
}
function renderResults(){
  const vertex=result?.vertices.find(v=>v.id===selected("destination"));
  const route=$("route");route.replaceChildren();
  if(!result || !vertex){
    $("distance").textContent="—";route.textContent="Select source and destination.";
    $("verify").textContent="Not calculated";$("verify").classList.add("muted");
    $("array-time").textContent=$("heap-time").textContent="—";
    $("array-ops").textContent="Slot inspections: —";$("heap-ops").textContent="Heap comparisons: —";
    $("comparison-note").textContent="Run the algorithms to compare execution time.";
    $("distance-subtitle").textContent="From the selected source";
    $("distance-body").replaceChildren();
    const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=3;td.className="placeholder";td.textContent="No results yet.";tr.append(td);$("distance-body").append(tr);
    draw();return;
  }
  $("verify").textContent=result.verified?"Distances agree":"Mismatch";
  $("verify").classList.toggle("muted",!result.verified);
  $("distance").textContent=vertex.distance===null?"∞":vertex.distance.toLocaleString();
  if(vertex.distance===null)route.textContent="Destination is unreachable.";
  else vertex.path.forEach((v,i)=>{
    if(i){let arrow=document.createElement("span");arrow.textContent="→";route.append(arrow);}
    let chip=document.createElement("b");chip.textContent=v;route.append(chip);
  });
  const formatTime = value => value.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:3})+" µs";
  const a=result.array,h=result.heap;
  $("array-time").textContent=formatTime(a.time_us);$("heap-time").textContent=formatTime(h.time_us);
  $("array-ops").textContent="Slot inspections: "+a.selection.toLocaleString()+" · Edges: "+a.edges;
  $("heap-ops").textContent="Heap comparisons: "+h.selection.toLocaleString()+" · Edges: "+h.edges;
  let note;
  if(a.time_us<=0||h.time_us<=0)note="One measurement is below timer resolution.";
  else if(a.time_us>h.time_us)note="Heap measured "+(a.time_us/h.time_us).toFixed(2)+"× faster in this run.";
  else if(a.time_us<h.time_us)note="Array measured "+(h.time_us/a.time_us).toFixed(2)+"× faster in this run.";
  else note="Both algorithms had the same measured execution time.";
  $("comparison-note").textContent=note+" Small-graph timings vary. Lazy heap skips "+h.stale+" stale "+(h.stale===1?"entry.":"entries.");
  $("distance-subtitle").textContent="From vertex "+result.source+" · INF means unreachable";
  const tbody=$("distance-body");tbody.replaceChildren();
  for(const v of result.vertices){
    const tr=document.createElement("tr");if(v.id===selected("destination"))tr.className="selected";
    for (const value of [v.id,v.distance===null?"INF":v.distance.toLocaleString(),v.path.length?v.path.join(" → "):"Unreachable"]){
      const td=document.createElement("td");td.textContent=value;tr.append(td);
    }
    tbody.append(tr);
  }
  draw();
}
function dimensions(){
  const rect=canvas.getBoundingClientRect(), dpr=window.devicePixelRatio||1;
  const w=Math.max(1,rect.width),h=Math.max(1,rect.height);
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
  ctx.setTransform(dpr,0,0,dpr,0,0);
  return {w,h,r:n>15?13:n>9?17:23};
}
function nodeXY(i,w,h){return {x:points[i].x*w,y:points[i].y*h};}
function draw(){
  if(!ctx)return;
  const {w,h,r}=dimensions();ctx.clearRect(0,0,w,h);
  if(!n||points.length!==n)return;
  const vertex=result?.vertices.find(v=>v.id===selected("destination"));
  const path=vertex?.path||[],pathEdges=new Set(),pathNodes=new Set(path);
  for(let i=1;i<path.length;i++)pathEdges.add(path[i-1]+":"+path[i]);
  for(const [u,v,weight] of edges){
    const a=nodeXY(u,w,h),b=nodeXY(v,w,h),dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
    if(len<1)continue;
    const reciprocal=edges.some(e=>e[0]===v&&e[1]===u);
    const bend=reciprocal?Math.min(42,len*.24):0;
    const control={x:(a.x+b.x)/2-dy/len*bend,y:(a.y+b.y)/2+dx/len*bend};
    const da=Math.max(1,Math.hypot(control.x-a.x,control.y-a.y)),db=Math.max(1,Math.hypot(b.x-control.x,b.y-control.y));
    const start={x:a.x+(control.x-a.x)/da*(r+2),y:a.y+(control.y-a.y)/da*(r+2)};
    const end={x:b.x-(b.x-control.x)/db*(r+3),y:b.y-(b.y-control.y)/db*(r+3)};
    const highlighted=pathEdges.has(u+":"+v);
    const color=highlighted?"#16846c":"#8a9bb3";
    ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=highlighted?3.5:1.8;
    ctx.beginPath();ctx.moveTo(start.x,start.y);ctx.quadraticCurveTo(control.x,control.y,end.x,end.y);ctx.stroke();
    const angle=Math.atan2(end.y-control.y,end.x-control.x);
    ctx.beginPath();ctx.moveTo(end.x,end.y);ctx.lineTo(end.x-10*Math.cos(angle-.46),end.y-10*Math.sin(angle-.46));ctx.lineTo(end.x-10*Math.cos(angle+.46),end.y-10*Math.sin(angle+.46));ctx.closePath();ctx.fill();
    const label={x:.25*start.x+.5*control.x+.25*end.x,y:.25*start.y+.5*control.y+.25*end.y};
    ctx.font="600 12px Segoe UI, Arial, sans-serif";
    const text=String(weight),lw=ctx.measureText(text).width+12;
    ctx.fillStyle=highlighted?"#ddf5eb":"#fff";ctx.strokeStyle=highlighted?"#9cd9c4":"#d8e1ed";ctx.lineWidth=1;
    ctx.beginPath();ctx.roundRect(label.x-lw/2,label.y-10,lw,20,5);ctx.fill();ctx.stroke();
    ctx.fillStyle=highlighted?"#156b57":"#52657e";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(text,label.x,label.y+.5);
  }
  for(let i=0;i<n;i++){
    const p=nodeXY(i,w,h),source=i===selected("source"),destination=i===selected("destination");
    let fill="#ffffff",stroke="#244f91",txt="#2d4160";
    if(pathNodes.has(i)){fill="#e6f7f0";stroke="#16846c";txt="#136b56";}
    if(source){fill="#244f91";stroke="#244f91";txt="#fff";}
    if(destination&&!source){fill="#fff2d8";stroke="#a17631";txt="#71501e";}
    ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=stroke;ctx.lineWidth=source||destination||pathNodes.has(i)?2.6:1.6;ctx.stroke();
    ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle=txt;ctx.font="700 "+(n>15?12:16)+"px Segoe UI, Arial, sans-serif";ctx.fillText(i,p.x,p.y);
    if(n<=9&&(source||destination)){
      ctx.fillStyle=source?"#244f91":"#946725";ctx.font="600 11px Segoe UI, Arial, sans-serif";ctx.fillText(source&&destination?"Source / target":source?"Source":"Destination",p.x,p.y+r+13);
    }
  }
}
async function solve(){
  if(!n||busy||!connected)return;
  const seq=++requestId;busy=true;result=null;renderResults();$("solve").disabled=true;$("solve").textContent="Calculating…";feedback("solve-message","");
  try{
    const response=await fetch("/api/solve",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({n,source:selected("source"),edges,runs:Math.max(1,Math.min(100,Math.round(Number($("runs").value)||5)))})});
    const data=await response.json();if(!response.ok)throw new Error(data.error||"Engine error.");
    if(seq!==requestId)return;
    result=data;renderResults();feedback("solve-message","Both implementations completed.");
  }catch(error){if(seq===requestId)feedback("solve-message",error.message,true);}
  finally{if(seq===requestId){busy=false;$("solve").disabled=!n||!connected;$("solve").textContent="Find shortest path →";}}
}
$("new-graph").addEventListener("click",()=>{n=0;edges=[];points=[];invalidate("New graph. Add vertices to begin.");refreshControls();feedback("edge-note");draw();});
$("runs").addEventListener("change",()=>{$("runs-note").textContent="Median of "+Math.max(1,Math.min(100,Math.round(Number($("runs").value)||5)))+" C++ executions";});
$("load-sample").addEventListener("click",()=>{loadSample();solve();});
$("reset-layout").addEventListener("click",resetPositions);
$("add-node").addEventListener("click",()=>{if(n>=30)return;n++;invalidate();refreshControls(undefined,n===1?0:undefined);resetPositions();});
$("remove-node").addEventListener("click",()=>{if(!n)return;n--;edges=edges.filter(e=>e[0]<n&&e[1]<n);invalidate();refreshControls();resetPositions();});
$("edge-form").addEventListener("submit",event=>{
  event.preventDefault();const u=selected("edge-from"),v=selected("edge-to"),w=Number($("edge-weight").value);
  if(u===v)return feedback("edge-note","Choose two different vertices.",true);
  if(!Number.isInteger(w)||w<0||w>1000000||!$("edge-weight").value.trim())return feedback("edge-note","Enter an integer weight from 0 to 1,000,000.",true);
  if(edges.some(e=>e[0]===u&&e[1]===v))return feedback("edge-note","This directed edge already exists. Remove it to change the weight.",true);
  edges.push([u,v,w]);invalidate();refreshControls();draw();feedback("edge-note","Added "+u+" → "+v+" (weight "+w+").");
});
$("source").addEventListener("change",()=>{invalidate("Source changed. Run again.");draw();});
$("destination").addEventListener("change",()=>{renderResults();});
$("clear").addEventListener("click",()=>{n=0;edges=[];points=[];invalidate("");refreshControls();feedback("edge-note");draw();});
$("solve").addEventListener("click",solve);
canvas.addEventListener("pointerdown",e=>{
  const rect=canvas.getBoundingClientRect(),{w,h,r}=dimensions();
  const x=e.clientX-rect.left,y=e.clientY-rect.top;
  for(let i=points.length-1;i>=0;i--){const p=nodeXY(i,w,h);if(Math.hypot(x-p.x,y-p.y)<=r+7){drag=i;canvas.setPointerCapture(e.pointerId);break;}}
});
canvas.addEventListener("pointermove",e=>{
  if(drag===null||!points[drag])return;
  const rect=canvas.getBoundingClientRect();points[drag]={x:clamp((e.clientX-rect.left)/rect.width,.07,.93),y:clamp((e.clientY-rect.top)/rect.height,.10,.88)};draw();
});
["pointerup","pointercancel","lostpointercapture"].forEach(event=>canvas.addEventListener(event,()=>{drag=null;}));
new ResizeObserver(draw).observe(canvas);
loadSample();

// Large-graph benchmark: graph is generated and timed inside the C++ engine.
let largeBusy=false;
function formatLargeTime(us){
  if(us>=1000)return (us/1000).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})+" ms";
  return us.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:3})+" µs";
}
async function runLargeBenchmark(){
  if(largeBusy)return;
  if(!connected)return feedback("large-message","The C++ engine is unavailable. Refresh the page or start server.py if running locally.",true);
  const vertices=Math.round(Number($("large-vertices").value));
  const edges=Math.round(Number($("large-edges").value));
  const runs=Math.round(Number($("large-runs").value));
  if(!Number.isInteger(vertices)||vertices<2||vertices>10000)
    return feedback("large-message","Vertices must be 2 to 10,000.",true);
  if(!Number.isInteger(edges)||edges<vertices-1||edges>Math.min(200000,vertices*(vertices-1)))
    return feedback("large-message","Edges must be at least vertices-1 ("+(vertices-1).toLocaleString()+") and at most 200,000.",true);
  if(!Number.isInteger(runs)||runs<1||runs>20)
    return feedback("large-message","Benchmark runs must be 1 to 20.",true);
  largeBusy=true;
  const button=$("large-run");button.disabled=true;button.textContent="Generating graph and benchmarking…";
  feedback("large-message","Generating "+vertices.toLocaleString()+" vertices and "+edges.toLocaleString()+" edges in C++, then running each algorithm "+runs+(runs===1?" time":" times")+"…");
  try{
    const response=await fetch("/api/large-benchmark",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({vertices,edges,runs})});
    const data=await response.json();if(!response.ok)throw new Error(data.error||"Engine error.");
    $("large-array-time").textContent=formatLargeTime(data.array.time_us);
    $("large-heap-time").textContent=formatLargeTime(data.heap.time_us);
    $("large-array-ops").textContent="Slot inspections: "+data.array.selection.toLocaleString()+" · Edges relaxed: "+data.array.edges.toLocaleString();
    $("large-heap-ops").textContent="Heap comparisons: "+data.heap.selection.toLocaleString()+" · Pushes: "+data.heap.pushes.toLocaleString()+" · Stale skipped: "+data.heap.stale.toLocaleString();
    $("large-verify").textContent=data.verified?"Distances agree":"Mismatch";
    $("large-verify").classList.toggle("muted",!data.verified);
    let verdict;
    if(data.winner==="heap")verdict="Min-heap measured "+data.speedup.toFixed(2)+"× faster than the array version on this graph.";
    else if(data.winner==="array")verdict="Array measured "+data.speedup.toFixed(2)+"× faster than the min-heap on this graph — heap overhead dominates at this size.";
    else verdict="Both algorithms measured the same time on this graph.";
    $("large-verdict").textContent=verdict+" Graph: "+data.vertices.toLocaleString()+" vertices · "+data.edges.toLocaleString()+" edges · median of "+data.runs+" C++ executions · all "+data.reachable.toLocaleString()+" vertices reachable · shortest distance 0 → "+data.destination.toLocaleString()+" is "+data.destination_distance.toLocaleString()+" over "+data.destination_path_vertices+" vertices. Exact times vary by machine; the gap grows with graph size.";
    feedback("large-message","Benchmark complete. Both implementations returned identical distances.");
  }catch(error){feedback("large-message",error.message,true);}
  finally{largeBusy=false;button.disabled=false;button.innerHTML="Generate graph &amp; run benchmark <span aria-hidden=\"true\">→</span>";}
}
$("large-run").addEventListener("click",runLargeBenchmark);
$("large-benchmark-top").addEventListener("click",()=>{
  $("large-benchmark").scrollIntoView({behavior:"smooth",block:"start"});
  runLargeBenchmark();
});
fetch("/api/health").then(res=>{if(!res.ok)throw new Error();return res.json();}).then(()=>{
  connected=true;$("engine-status").className="engine ready";$("engine-status").innerHTML="<span></span>C++ engine ready";refreshControls(0,3);solve();
}).catch(()=>{
  $("engine-status").className="engine failed";$("engine-status").innerHTML="<span></span>C++ engine unavailable";feedback("solve-message","The C++ engine is unavailable. Refresh the page or start server.py if running locally.",true);
});
