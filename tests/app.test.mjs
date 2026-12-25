// Lightweight integration test of the real frontend event handlers & DOM writes.
// Does not replace a rendered browser/visual test.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
test("catalog renders, custom demo calculates and model/consistency controls work",async()=>{
  class FakeElement{
    constructor(id="",type=""){Object.assign(this,{id,type,value:"",checked:false,disabled:false,hidden:false,children:[],textContent:"",handlers:{},style:{}})}
    append(...items){this.children.push(...items);if(this.type==="select"&&!this.value)this.value=this.children.find(x=>x.value)?.value||""}
    replaceChildren(...items){this.children=items;this.value=items.find(x=>x.value)?.value||"";}
    addEventListener(event,fn){this.handlers[event]=fn}
  }
  const elements={};
  for(const m of read("index.html").matchAll(/<([a-z]+)[^>]*\bid="([^"]+)"[^>]*>/g)){
    const type=m[0].match(/\btype="([^"]+)"/)?.[1]||m[1];
    elements[m[2]]=new FakeElement(m[2],type)
  }
  elements.riskForm.elements=Object.values(elements).filter(e=>["text","input","number","checkbox","select"].includes(e.type));
  globalThis.document={getElementById:id=>elements[id]||null,createElement:tag=>new FakeElement("",tag)};
  globalThis.fetch=async path=>({ok:true,json:async()=>JSON.parse(read(path.replace("./","")))});
  await import("../app.mjs");
  await new Promise(resolve=>setTimeout(resolve,20));
  assert.equal(elements.modelCount.textContent,29);
  assert.equal(elements.firmCount.textContent,5);
  assert.equal(elements.ruleDaily.textContent,"3%");
  elements.demo.handlers.click();
  elements.confirmed.checked=true;
  elements.riskForm.handlers.submit({preventDefault(){},currentTarget:elements.riskForm});
  assert.equal(elements.results.hidden,false,elements.calcError.textContent);
  assert.equal(elements.lots.textContent,"0.09");
  elements.bestDay.value="150";elements.totalProfit.value="500";elements.maxShare.value="15";
  elements.consistencyCalc.handlers.click();
  assert.match(elements.consistencyResult.textContent,/30%/);
  elements.firm.value="Blueberry Funded";elements.firm.handlers.change();
  elements.model.value="bb-instant-elite";elements.model.handlers.change();
  assert.equal(elements.ruleDaily.textContent,"None");
  assert.equal(elements.noIdeaCap.disabled,true);
  assert.equal(elements.results.hidden,true);
});
