// Run with: node tests/test_ui_logic.js  (while server.py is running)
// This uses a lightweight simulated DOM, not a real browser.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
class Elem {
  constructor(tag="div"){this.tag=tag;this._value="";this._text="";this.children=[];this.handlers={};this.disabled=false;this.hidden=false;this.className="";this.classList={toggle(){},add(){}};}
  get value(){return this._value;} set value(x){this._value=String(x);}
  get textContent(){return this._text+this.children.map(c=>c.textContent).join("");}
  set textContent(v){this.children=[];this._text=String(v);}
  append(...children){for (const child of children){this.children.push(child);if(this.tag==="select"&&this.children.length===1)this.value=child.value;}}
  replaceChildren(...children){this.children=[];this._text="";if(this.tag==="select")this._value="";this.append(...children);}
  addEventListener(type,fn){(this.handlers[type]??=[]).push(fn);}
  setAttribute(){}
  querySelector(){return this.button??=(new Elem("button"));}
  getBoundingClientRect(){return {width:680,height:400,left:0,top:0};}
  getContext(){return new Proxy({}, {get:(x,k)=>k==="measureText"?()=>({width:24}):()=>{},set:()=>true});}
  fire(type,event={}){return Promise.all((this.handlers[type]||[]).map(fn=>fn({preventDefault(){},...event})));}
}
(async()=>{
  const html=fs.readFileSync(path.join(__dirname,"../web/index.html"),"utf8");
  const elements={};
  for(const [,tag,id] of html.matchAll(/<([a-z]+)\b[^>]*\bid="([^"]+)"/g))elements[id]=new Elem(tag);
  elements["edge-weight"].value=1;
  const context=vm.createContext({console,document:{getElementById:id=>elements[id],createElement:tag=>new Elem(tag)},window:{devicePixelRatio:1},ResizeObserver:class{observe(){}},fetch:(url,args)=>fetch("http://127.0.0.1:8765"+url,args),setTimeout});
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../web/app.js"),"utf8"),context);
  async function waitFor(predicate){for(let i=0;i<100;i++){if(predicate())return;await new Promise(r=>setTimeout(r,50));}throw Error("Timeout waiting for UI state");}
  await waitFor(()=>elements.distance.textContent==="6");
  assert.equal(elements.route.textContent,"0→2→4→3");
  console.log("[PASS] Default example displays correct distance and route.");
  elements.destination.value=1;await elements.destination.fire("change");assert.equal(elements.distance.textContent,"7");
  console.log("[PASS] Destination selection updates route.");
  await elements.clear.fire("click");for(let i=0;i<3;i++)await elements["add-node"].fire("click");
  elements["edge-from"].value=0;elements["edge-to"].value=1;elements["edge-weight"].value=0;await elements["edge-form"].fire("submit");
  elements["edge-from"].value=1;elements["edge-to"].value=2;elements["edge-weight"].value=8;await elements["edge-form"].fire("submit");
  elements.destination.value=2;await elements.solve.fire("click");await waitFor(()=>elements.distance.textContent==="8");
  assert.equal(elements.route.textContent,"0→1→2");console.log("[PASS] Add custom graph, zero-weight edge, and solve using the C++ engine.");
  await elements["edge-list"].children[1].children[1].fire("click");await elements.solve.fire("click");await waitFor(()=>elements.distance.textContent==="∞");
  console.log("[PASS] Edge deletion makes destination unreachable.");
  await elements["load-sample"].fire("click");await waitFor(()=>elements.distance.textContent==="6");
  console.log("[PASS] Load sample restores original graph.");
  console.log("ALL SIMULATED UI LOGIC CHECKS PASSED.");
})().catch(error=>{console.error(error);process.exitCode=1;});
