// Simulated DOM + real local C++ API. Run while server.py is active.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
class Elem {
  constructor(tag="div"){this.tag=tag;this._value="";this._text="";this.children=[];this.handlers={};this.disabled=false;this.checked=false;this.className="";this.classList={toggle(){},add(){}};}
  get value(){return this._value;}set value(v){this._value=String(v);}
  get textContent(){return this._text+this.children.map(c=>c.textContent).join("");}
  set textContent(v){this.children=[];this._text=String(v);}
  append(...children){for(const child of children){this.children.push(child);if(this.tag==="select"&&this.children.length===1)this.value=child.value;}}
  replaceChildren(...children){this.children=[];this._text="";if(this.tag==="select")this._value="";this.append(...children);}
  addEventListener(type,fn){(this.handlers[type]??=[]).push(fn);}
  setAttribute(){}
  getBoundingClientRect(){return {width:680,height:448,left:0,top:0};}
  getContext(){return new Proxy({}, {get:(x,k)=>k==="measureText"?()=>({width:24}):()=>{},set:()=>true});}
  fire(type,event={}){return Promise.all((this.handlers[type]||[]).map(fn=>fn({preventDefault(){},...event})));}
}
(async()=>{
  const base=path.join(__dirname,"../web");
  const html=fs.readFileSync(path.join(base,"delivery.html"),"utf8");
  const homepage=fs.readFileSync(path.join(base,"index.html"),"utf8");
  assert.ok(homepage.includes('href="delivery.html">Real World Problem Solving'));
  assert.ok(html.includes('href="index.html">← Graph Lab'));
  console.log("[PASS] Main page button and return navigation.");
  const elements={};
  for(const [,tag,id] of html.matchAll(/<([a-z]+)\b[^>]*\bid="([^"]+)"/g))elements[id]=new Elem(tag);
  const context=vm.createContext({console,document:{getElementById:id=>elements[id],createElement:tag=>new Elem(tag)},window:{devicePixelRatio:1},ResizeObserver:class{observe(){}},fetch:(url,args)=>fetch("http://127.0.0.1:8765"+url,args),setTimeout});
  vm.runInContext(fs.readFileSync(path.join(base,"delivery.js"),"utf8"),context);
  const waitFor=async predicate=>{for(let i=0;i<100;i++){if(predicate())return;await new Promise(r=>setTimeout(r,50));}throw Error("Timeout waiting for route");};
  await waitFor(()=>elements["delivery-distance"].textContent==="910");
  assert.equal(elements["delivery-distance-unit"].textContent," m");
  assert.match(elements["delivery-route"].textContent,/Restaurant pickup.*Grocery pickup.*Park Junction.*Service Lane.*Market Square.*Maple Apartments/);
  assert.equal(elements["delivery-verified"].textContent,"Distances agree");
  console.log("[PASS] Default pickup-to-customer path, distance 910 m, both C++ algorithms agree.");
  let checkbox=elements["closure-list"].children[5].children[0];checkbox.checked=true;await checkbox.fire("change");
  await waitFor(()=>elements["delivery-distance"].textContent==="1.11");
  assert.equal(elements["delivery-distance-unit"].textContent," km");
  assert.equal(elements["closed-count"].textContent,"1 closed");
  assert.match(elements["delivery-route"].textContent,/West Junction/);
  console.log("[PASS] Closing Park Junction–Service Lane reroutes to 1.11 km.");
  await elements["reopen-roads"].fire("click");await waitFor(()=>elements["delivery-distance"].textContent==="910");
  console.log("[PASS] Reopening roads restores default route.");
  elements["delivery-source"].value=2;await elements["delivery-source"].fire("change");
  elements["delivery-target"].value=7;await elements["delivery-target"].fire("change");
  await waitFor(()=>elements["delivery-distance"].textContent==="820");
  console.log("[PASS] Alternate grocery pickup and business customer produce 820 m.");
  await elements["reset-delivery"].fire("click");await waitFor(()=>elements["delivery-distance"].textContent==="910");
  for(const i of [7,9]){const box=elements["closure-list"].children[i].children[0];box.checked=true;await box.fire("change");}
  await waitFor(()=>elements["delivery-summary-note"].textContent.includes("unreachable"));
  assert.equal(elements["delivery-distance"].textContent,"—");
  console.log("[PASS] Closing both customer access roads reports unreachable destination.");
  await elements["reset-delivery"].fire("click");await waitFor(()=>elements["delivery-distance"].textContent==="910");
  console.log("[PASS] Reset restores pickup, customer and all roads.");
  console.log("ALL DELIVERY INTERFACE LOGIC CHECKS PASSED (simulated DOM).");
})().catch(error=>{console.error(error);process.exitCode=1;});
