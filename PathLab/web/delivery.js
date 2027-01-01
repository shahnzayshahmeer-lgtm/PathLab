"use strict";
const byId = id => document.getElementById(id);
const locations = [
  {name:"Restaurant pickup", lines:["Restaurant","Pickup"], type:"pickup", x:.115,y:.28},
  {name:"West Junction", lines:["West","Junction"], type:"junction", x:.365,y:.28},
  {name:"Grocery pickup", lines:["Grocery","Pickup"], type:"pickup", x:.115,y:.72},
  {name:"Park Junction", lines:["Park","Junction"], type:"junction", x:.365,y:.72},
  {name:"Market Square", lines:["Market","Square"], type:"junction", x:.635,y:.28},
  {name:"Service Lane", lines:["Service","Lane"], type:"junction", x:.635,y:.72},
  {name:"Maple Apartments", lines:["Maple","Apartments"], type:"customer", x:.885,y:.28},
  {name:"Business Center", lines:["Business","Center"], type:"customer", x:.885,y:.72}
];
// Each road is two directed C++ graph edges with the same distance in metres.
const roads = [
  {u:0,v:1,weight:750},{u:0,v:2,weight:150},{u:2,v:3,weight:180},
  {u:1,v:3,weight:230},{u:1,v:4,weight:350},{u:3,v:5,weight:220},
  {u:4,v:5,weight:160},{u:4,v:6,weight:200},{u:5,v:7,weight:420},{u:6,v:7,weight:300}
];
const canvas = byId("delivery-canvas");
const context = canvas.getContext("2d");
const closed = new Set();
let result = null, ready = false, request = 0, bikeProgress = 0, bikeFrame = null;
const val = id => Number(byId(id).value);
const pairKey = (a,b) => [Math.min(a,b),Math.max(a,b)].join(":");
function updateMessage(message="",error=false){
  byId("delivery-message").textContent=message;
  byId("delivery-message").classList.toggle("error",error);
}
function addOptions(id,type,initial){
  locations.forEach((location,i)=>{
    if(location.type===type){
      const option=document.createElement("option");option.value=String(i);option.textContent=location.name;byId(id).append(option);
    }
  });
  byId(id).value=String(initial);
}
function activeEdges(){
  return roads.flatMap((road,i)=>closed.has(i)?[]:[[road.u,road.v,road.weight],[road.v,road.u,road.weight]]);
}
function updateClosureCount(){
  byId("closed-count").textContent=closed.size+" closed";
  byId("closed-count").classList.toggle("muted",!closed.size);
  byId("delivery-road-count").textContent="8 locations · "+(roads.length-closed.size)+" available roads";
  byId("reopen-roads").disabled=!closed.size;
}
function buildClosureControls(){
  const container=byId("closure-list");container.replaceChildren();
  roads.forEach((road,i)=>{
    const label=document.createElement("label"),input=document.createElement("input"),text=document.createElement("span"),distance=document.createElement("span");
    input.type="checkbox";input.checked=closed.has(i);input.value=String(i);
    input.setAttribute("aria-label","Close "+locations[road.u].name+" to "+locations[road.v].name);
    text.textContent=locations[road.u].name+" ↔ "+locations[road.v].name;
    distance.className="closure-distance";distance.textContent=road.weight+" m";
    input.addEventListener("change",()=>{if(input.checked)closed.add(i);else closed.delete(i);updateClosureCount();solve();});
    label.append(input,text,distance);container.append(label);
  });
  updateClosureCount();
}
function distanceText(m){return m<1000?m.toLocaleString()+" m":(m/1000).toLocaleString(undefined,{maximumFractionDigits:2})+" km";}
function timeText(microseconds){return microseconds.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:3})+" µs";}
function routeItem(text,step,distance){
  const li=document.createElement("li"),index=document.createElement("span"),name=document.createElement("span"),meters=document.createElement("span");
  index.className="stop-index";index.textContent=step;name.className="stop-name";name.textContent=text;
  meters.className="stop-meters";meters.textContent=distance;
  li.append(index,name,meters);return li;
}
function display(){
  const target=result?.vertices.find(v=>v.id===val("delivery-target"));
  const list=byId("delivery-route");list.replaceChildren();
  if(!result||!target){
    byId("delivery-distance").textContent="—";byId("delivery-distance-unit").textContent="";
    byId("delivery-verified").textContent="Not calculated";byId("delivery-verified").classList.add("muted");
    byId("delivery-summary-note").textContent="Choose a route to calculate the distance.";
    byId("delivery-route-count").textContent="Route waypoints will appear here.";
    const empty=document.createElement("li");empty.textContent="No route calculated.";empty.className="route-placeholder";list.append(empty);
    byId("delivery-array-time").textContent=byId("delivery-heap-time").textContent="—";
    byId("delivery-array-ops").textContent="Slot inspections: —";byId("delivery-heap-ops").textContent="Heap comparisons: —";
    byId("delivery-comparison-note").textContent="Find a route to compare both implementations.";
    draw();return;
  }
  byId("delivery-verified").textContent=result.verified?"Distances agree":"Mismatch";
  byId("delivery-verified").classList.toggle("muted",!result.verified);
  if(target.distance===null){
    byId("delivery-distance").textContent="—";byId("delivery-distance-unit").textContent="";
    byId("delivery-summary-note").textContent="Customer is unreachable with the current road closures.";
    byId("delivery-route-count").textContent="No available route";
    const no=document.createElement("li");no.className="route-placeholder";no.textContent="Reopen a road or change the destination.";list.append(no);
  }else{
    const km=target.distance>=1000;
    byId("delivery-distance").textContent=km?(target.distance/1000).toLocaleString(undefined,{maximumFractionDigits:2}):target.distance.toLocaleString();
    byId("delivery-distance-unit").textContent=km?" km":" m";
    byId("delivery-summary-note").textContent=locations[result.source].name+" → "+locations[target.id].name;
    byId("delivery-route-count").textContent=(target.path.length-1)+" road segments · "+distanceText(target.distance)+" total";
    target.path.forEach((vertex,i)=>{
      const previous=i?target.path[i-1]:null;
      const road=i?roads.find(r=>pairKey(r.u,r.v)===pairKey(previous,vertex)):null;
      list.append(routeItem(locations[vertex].name,i+1,i?distanceText(road.weight):"Start"));
    });
  }
  const a=result.array,h=result.heap;
  byId("delivery-array-time").textContent=timeText(a.time_us);byId("delivery-heap-time").textContent=timeText(h.time_us);
  byId("delivery-array-ops").textContent="Slot inspections: "+a.selection+" · Edges: "+a.edges;
  byId("delivery-heap-ops").textContent="Heap comparisons: "+h.selection+" · Edges: "+h.edges;
  let note="Timing includes measured C++ core operations; small-graph results can vary.";
  if(a.time_us>0&&h.time_us>0){
    if(a.time_us>h.time_us)note="Heap measured "+(a.time_us/h.time_us).toFixed(2)+"× faster in this run. Small-graph timing can vary.";
    else if(h.time_us>a.time_us)note="Array measured "+(h.time_us/a.time_us).toFixed(2)+"× faster in this run. Small-graph timing can vary.";
    else note="Both implementations had the same measured time.";
  }
  byId("delivery-comparison-note").textContent=note;
  draw();startBike();
}
function draw(){
  if(!context)return;
  const rect=canvas.getBoundingClientRect(),w=Math.max(1,rect.width),h=Math.max(1,rect.height),dpr=window.devicePixelRatio||1;
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
  context.setTransform(dpr,0,0,dpr,0,0);context.clearRect(0,0,w,h);context.fillStyle="#eef2ec";context.fillRect(0,0,w,h);
  const dot=i=>({x:locations[i].x*w,y:locations[i].y*h});
  // Small, unlabelled schematic city blocks create visual context without
  // pretending to represent buildings or map data in a real neighborhood.
  for(let col=0;col<3;col++){
    const x=(locations[col===0?0:col===1?1:4].x+.038)*w;
    const width=(col===0?.25:col===1?.27:.25)*w-.076*w;
    const y=.36*h,height=.28*h;
    context.fillStyle=col===1?"#deebdc":"#e0e6df";context.beginPath();context.roundRect(x,y,width,height,10);context.fill();
    if(col!==1&&w>450)for(let j=0;j<3;j++){
      const margin=7,gap=5,bw=Math.max(2,(width-2*margin-2*gap)/3);
      context.fillStyle="#f6f7f4";context.fillRect(x+margin+j*(bw+gap),y+10,bw,height-20);
    }
  }
  const path=result?.vertices.find(v=>v.id===val("delivery-target"))?.path||[];
  const activeRoute=new Set(path.slice(1).map((v,i)=>pairKey(path[i],v)));
  // The path is highlighted over a network of two-way roads.
  roads.forEach((road,i)=>{
    const a=dot(road.u),b=dot(road.v),route=activeRoute.has(pairKey(road.u,road.v)),shut=closed.has(i);
    context.lineCap="round";context.lineJoin="round";
    context.beginPath();context.moveTo(a.x,a.y);context.lineTo(b.x,b.y);context.strokeStyle="#d2dad5";context.lineWidth=15;context.stroke();
    context.beginPath();context.moveTo(a.x,a.y);context.lineTo(b.x,b.y);context.strokeStyle="#f6f7f4";context.lineWidth=11;context.stroke();
    context.beginPath();context.moveTo(a.x,a.y);context.lineTo(b.x,b.y);context.strokeStyle=shut?"#cd5b57":route?"#16846c":"#8a9bb3";context.lineWidth=route?5:2.5;context.setLineDash(shut?[7,5]:route?[]:[4,5]);context.stroke();context.setLineDash([]);
    const x=(a.x+b.x)/2,y=(a.y+b.y)/2,label=shut?"Closed":road.weight+" m",fs=w<480?10:12;
    context.font="600 "+fs+"px Segoe UI, Arial, sans-serif";const tw=context.measureText(label).width+12;
    context.fillStyle=shut?"#fbe9e8":route?"#ddf5eb":"#ffffff";context.strokeStyle=shut?"#e4aeaa":route?"#9cd9c4":"#d2dad5";context.lineWidth=1;
    context.beginPath();context.roundRect(x-tw/2,y-11,tw,22,5);context.fill();context.stroke();
    context.fillStyle=shut?"#9a403d":route?"#156b57":"#52657e";context.textAlign="center";context.textBaseline="middle";context.fillText(label,x,y);
  });
  locations.forEach((loc,i)=>{
    const {x,y}=dot(i),isStart=i===val("delivery-source"),isEnd=i===val("delivery-target"),onPath=path.includes(i);
    const style=loc.type==="pickup"?["#e7efff","#244f91"]:loc.type==="customer"?["#fff2d8","#a17631"]:["#ffffff","#8a9bb3"];
    const radius=w<480?13:18;
    context.beginPath();context.arc(x,y,radius,0,Math.PI*2);context.fillStyle=isStart?"#244f91":isEnd?"#a17631":onPath?"#e6f7f0":style[0];context.fill();context.strokeStyle=onPath&&!isStart&&!isEnd?"#16846c":style[1];context.lineWidth=isStart||isEnd||onPath?2.5:1.6;context.stroke();
    context.fillStyle=isStart||isEnd?"#fff":onPath?"#156b57":style[1];context.font="700 "+(w<480?11:14)+"px Segoe UI, Arial, sans-serif";context.textAlign="center";context.textBaseline="middle";
    context.fillText(loc.type==="pickup"?"P":loc.type==="customer"?"D":String(i),x,y);
    // Top-row labels sit above their vertices, bottom-row labels below.
    const top=loc.y<.5,fs=w<480?10:12,gap=fs+2;context.textBaseline="middle";context.font=(isStart||isEnd?"700 ":"600 ")+fs+"px Segoe UI, Arial, sans-serif";context.fillStyle=isStart?"#244f91":isEnd?"#946725":"#445b5b";
    const labelY=top?y-radius-8-gap:y+radius+8;
    loc.lines.forEach((line,j)=>context.fillText(line,x,labelY+j*gap));
  });

  if(path.length>1){
    const pts=path.map(dot);let total=0;const segs=[];
    for(let i=1;i<pts.length;i++){const len=Math.hypot(pts[i].x-pts[i-1].x,pts[i].y-pts[i-1].y);segs.push(len);total+=len;}
    let d=bikeProgress*total,bx=pts[0].x,by=pts[0].y,ang=0;
    for(let i=0;i<segs.length;i++){if(d<=segs[i]||i===segs.length-1){const f=segs[i]?Math.min(1,d/segs[i]):0;bx=pts[i].x+(pts[i+1].x-pts[i].x)*f;by=pts[i].y+(pts[i+1].y-pts[i].y)*f;ang=Math.atan2(pts[i+1].y-pts[i].y,pts[i+1].x-pts[i].x);break;}d-=segs[i];}
    context.save();context.translate(bx,by);context.rotate(ang);
    context.fillStyle="#ffffff";context.strokeStyle="#16846c";context.lineWidth=2;
    context.beginPath();context.arc(0,0,15,0,Math.PI*2);context.fill();context.stroke();
    context.font="16px Segoe UI, Arial, sans-serif";context.textAlign="center";context.textBaseline="middle";context.fillText("\u{1F6F5}",0,1);
    context.restore();
  }
  context.fillStyle="#789087";context.font="600 10px Segoe UI, Arial, sans-serif";context.textAlign="left";context.textBaseline="middle";
  context.fillText(w<480?"DEMO ROAD NETWORK • METRES":"ILLUSTRATIVE ROAD NETWORK • DISTANCES IN METRES",12,h-12);
}

function startBike(){
  if(bikeFrame)cancelAnimationFrame(bikeFrame);
  const path=result?.vertices.find(v=>v.id===val("delivery-target"))?.path||[];
  if(path.length<2){bikeProgress=0;return;}
  const started=performance.now(),duration=2600;
  const step=now=>{bikeProgress=Math.min(1,(now-started)/duration);draw();if(bikeProgress<1)bikeFrame=requestAnimationFrame(step);};
  bikeProgress=0;bikeFrame=requestAnimationFrame(step);
}
async function solve(){
  if(!ready){result=null;display();return;}
  const id=++request;result=null;display();byId("delivery-solve").disabled=true;byId("delivery-solve").textContent="Calculating…";updateMessage("");
  try{
    const response=await fetch("/api/solve",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({n:locations.length,source:val("delivery-source"),edges:activeEdges(),runs:Math.max(1,Math.min(100,Math.round(Number(byId("delivery-runs").value)||5)))})});
    const payload=await response.json();if(!response.ok)throw new Error(payload.error||"C++ engine could not complete the calculation.");
    if(id!==request)return;
    result=payload;display();updateMessage("Route calculated using both C++ implementations.");
  }catch(error){if(id===request)updateMessage(error.message,true);}
  finally{if(id===request){byId("delivery-solve").disabled=!ready;byId("delivery-solve").textContent="Find shortest delivery route →";}}
}
addOptions("delivery-source","pickup",0);addOptions("delivery-target","customer",6);
buildClosureControls();
byId("delivery-runs").addEventListener("change",()=>{byId("delivery-runs-note").textContent="Median of "+Math.max(1,Math.min(100,Math.round(Number(byId("delivery-runs").value)||5)))+" executions by the C++ engine";});
byId("delivery-form").addEventListener("submit",event=>{event.preventDefault();solve();});
byId("delivery-source").addEventListener("change",solve);byId("delivery-target").addEventListener("change",solve);
byId("reopen-roads").addEventListener("click",()=>{closed.clear();buildClosureControls();solve();});
byId("reset-delivery").addEventListener("click",()=>{closed.clear();byId("delivery-source").value="0";byId("delivery-target").value="6";buildClosureControls();solve();});
new ResizeObserver(draw).observe(canvas);
display();
fetch("/api/health").then(r=>{if(!r.ok)throw new Error();return r.json();}).then(()=>{
  ready=true;byId("delivery-engine").className="engine ready";byId("delivery-engine").innerHTML="<span></span>C++ engine ready";solve();
}).catch(()=>{
  byId("delivery-engine").className="engine failed";byId("delivery-engine").innerHTML="<span></span>C++ engine unavailable";updateMessage("The C++ engine is unavailable. Refresh the page or start server.py if running locally.",true);
});
