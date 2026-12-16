import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createHtmlLabels } from '../dist/index.js';

function setup(options={},paint=true) {
  const attached=new Set();
  const doc={body:{append:el=>attached.add(el)}};
  doc.createElement=()=>Object.assign(new EventTarget(),{
    ownerDocument:doc,style:{},nodeType:1,
    append(){},setAttribute(k,v){this[k]=v},remove(){attached.delete(this)},
    getBoundingClientRect(){return {width:40,height:20}},
    requestPaint(){if(paint) queueMicrotask(()=>this.dispatchEvent(new Event('paint')))},
    getContext(){return {clearRect(){},drawElementImage(){},drawImage(){}}}
  });
  const labels=createHtmlLabels({getDom:()=>({ownerDocument:doc}),setOption(){}},options);
  return {labels,attached};
}
const data={series:{data:[1,1,2]}};
const rule=mountBatch=>({key:p=>p.value, render:p=>({kind:'ehl-snapshot',value:p.value,mountBatch})});

test('framework entry points load independently in ESM and CommonJS',async()=>{
  const require=createRequire(import.meta.url);
  for(const name of ['react','vue','svelte']){
    const path='echarts-html-label/'+name;
    for(const api of [await import(path),require(path)]) assert.equal(typeof api[name+'Label'],'function');
  }
});
test('a batch contains only unique cache misses and unmounts before release',async()=>{
  const {labels,attached}=setup();
  const events=[];
  const render=rule(entries=>{
    events.push(['mount',attached.size,...entries.map(e=>e.value)]);
    return {ready:Promise.resolve(),dispose(){events.push(['dispose',attached.size])}};
  });
  const cold=await labels.setOption(data,render);
  assert.equal(cold.rendered,2);
  assert.equal((await labels.setOption(data,render)).reused,3);
  assert.deepEqual(events,[['mount',1,1,2],['dispose',1]]);
  assert.equal(attached.size,0);
});
test('failure in one entry preserves its sibling and cleans up',async()=>{
  const {labels,attached}=setup();
  let count=0;
  const result=await labels.setOption(data,rule(entries=>{
    entries[1].fail(Error('bad'));
    return {ready:Promise.resolve(),dispose(){count++}};
  }));
  assert.equal(result.rendered,1);
  assert.equal(result.issues[0].dataIndex,2);
  assert.equal(count,1);
  assert.equal(attached.size,0);
});
test('commit failure, timeouts and exceeded budgets always unmount',async()=>{
  for (const mode of ['commit','timeout','budget','paint']) {
    const {labels,attached}=setup({timeoutMs:15,maxBytes:mode==='budget'?1:65536},mode!=='paint');
    let disposed=0;
    const result=await labels.setOption(data,rule(()=>({
      ready:mode==='commit'?Promise.reject(Error('failed')):mode==='timeout'?new Promise(()=>{}):Promise.resolve(),
      dispose(){disposed++}
    })));
    assert.equal(result.reason,mode==='budget'?'limit':mode==='commit'?'error':'timeout');
    assert.equal(disposed,1);
    assert.equal(attached.size,0);
  }
});
test('superseded and disposed controllers abort pending commits',async()=>{
  for(const dispose of [true,false]){
    const {labels,attached}=setup();
    const events=[];
    const initial=labels.setOption(data,rule((_,signal)=>{
      signal.addEventListener('abort',()=>events.push('abort'));
      return {ready:new Promise(()=>{}),dispose(){events.push('dispose')}};
    }));
    if(dispose) labels.dispose();
    else await labels.setOption(data,[]);
    assert.equal((await initial).mode,'cancelled');
    assert.deepEqual(events,['abort','dispose']);
    assert.equal(attached.size,0);
  }
});
