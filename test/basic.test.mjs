import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHtmlLabels, supportsHtmlLabels} from '../dist/index.js';

function harness({paint = true, type='canvas', options={}}={}) {
  const calls=[], attached=new Set(), drawn=[];
  const doc = {body:{append(el){ attached.add(el); if(paint) queueMicrotask(()=>el.dispatchEvent(new Event('paint'))); }}};
  doc.createElement = () => Object.assign(new EventTarget(), {
    ownerDocument:doc, nodeType:1, style:{}, children:[],
    setAttribute(k,v){this[k]=v}, append(...items){this.children.push(...items)},
    remove(){attached.delete(this)},getBoundingClientRect(){return {width:22.3,height:11.2}},
    getContext(){return {clearRect(){},drawElementImage(el){drawn.push(el.textContent)},drawImage(){}}}
  });
  const chart={getDom:()=>({ownerDocument:doc}), getZr:()=>({painter:{getType:()=>type}}),
    setOption(...args){calls.push(args)}};
  return {chart,drawn,calls,attached,labels:createHtmlLabels(chart,{pixelRatio:2,...options})};
}
const input = {series:{type:'bar', data:[1,2]}};
const rule = {render:p=>String(p.value)};
const keyed = {...rule,key:p=>p.value};

test('CommonJS and SSR without document',async()=>{
  const api = createRequire(import.meta.url)('../dist/index.cjs');
  assert.equal(supportsHtmlLabels(),false);
  let received;
  const r = await api.createHtmlLabels({setOption(o){received=o}}).setOption(input,rule);
  assert.equal(r.reason,'unsupported');assert.equal(received,input);
});
test('SVG leaves original formatter and data intact',async()=>{
  const {labels,calls}=harness({type:'svg'});
  assert.equal((await labels.setOption(input,rule)).reason,'unsupported');
  assert.equal(calls[0][0],input);
});
test('auto size, DPR, options and immutable source',async()=>{
  const {labels,calls,attached}=harness();
  const o={series:[{data:[{value:5,id:'a',label:{position:'left',formatter:'old'}}]},input.series]};
  const copy=structuredClone(o);
  const result=await labels.setOption(o,rule,{notMerge:true});
  assert.equal(result.mode,'html');assert.deepEqual(copy,o);
  const [next,opts]=calls[0];const item=next.series[0].data[0];
  assert.equal(next.series[1],o.series[1]);assert.equal(item.id,'a');
  assert.equal(item.label.position,'left');assert.equal(item.label.width,23);
  assert.equal(item.label.rich.htmlTile.backgroundColor.image.height,24);
  assert.equal(opts.notMerge,true);assert.equal(attached.size,0);
});
test('series selection, tuple preservation, null, filter and hidden items',async()=>{
  const {labels,calls}=harness();
  const data=[null,'-', [2,4],{value:5,label:{show:false}},6,7];
  const r=await labels.setOption({series:[input.series,{data}]},[
    {...rule,filter:p=>p.dataIndex===1},
    {seriesIndex:1,render:p=>p.value===7?null:p.name+'x',filter:p=>p.value!==6}
  ]);
  assert.equal(r.rendered,2);
  const after=calls[0][0].series[1].data;
  assert.deepEqual(after[2].value,[2,4]);
  for(const i of [0,1,3,4,5])assert.equal(after[i],data[i]);
});
test('deduplication, LRU eviction and invalidation',async()=>{
  const {labels,drawn}=harness({options:{maxCacheEntries:2}});
  const render=(...data)=>labels.setOption({series:{data}},keyed);
  assert.equal((await render(1,1,2)).reused,1);
  assert.equal((await render(1)).rendered,0);await render(3);
  assert.equal((await render(2)).rendered,1);
  assert.deepEqual(drawn,['1','2','3','2']);
  assert.deepEqual(labels.getCacheStats(),{entries:2,bytes:2*46*24*4});
  labels.clearCache();assert.equal(labels.getCacheStats().bytes,0);
});
test('size participates in cache key and unkeyed items stay fresh',async()=>{
  const {labels,drawn}=harness();
  await labels.setOption(input,keyed);await labels.setOption(input,{...keyed,width:20,height:25});
  await labels.setOption(input,rule);assert.equal(drawn.length,6);
});
test('budget overflow falls back without partial cache or leaked DOM',async()=>{
  for(const options of [{maxLabels:1},{maxBytes:100}]){
    const {labels,attached,calls}=harness({options});
    assert.equal((await labels.setOption(input,keyed)).reason,'limit');
    assert.equal(calls[0][0],input);assert.equal(attached.size,0);
    assert.equal(labels.getCacheStats().entries,0);
  }
});
test('paint timeout and render failures restore native option',async()=>{
  const {labels,attached,calls}=harness({paint:false,options:{timeoutMs:10}});
  assert.equal((await labels.setOption(input,keyed)).reason,'timeout');
  assert.equal((await labels.setOption(input,{render:()=>{throw Error('test')}})).reason,'error');
  assert.equal(attached.size,0);assert.ok(calls.every(c=>c[0]===input));
});
test('latest request wins even when switching to native',async()=>{
  const {labels,calls,attached}=harness({paint:false});
  const first=labels.setOption(input,rule);
  const last=labels.setOption({series:[]});
  assert.equal((await first).mode,'cancelled');assert.equal((await last).mode,'native');
  assert.equal(calls.length,1);assert.equal(attached.size,0);
});
test('dispose cancels in-flight work without disposing the chart',async()=>{
  const {labels,calls,attached}=harness({paint:false});
  const r=labels.setOption(input,rule);labels.dispose();labels.dispose();
  assert.equal((await r).mode,'cancelled');assert.equal(calls.length,0);assert.equal(attached.size,0);
  await assert.rejects(labels.setOption(input),/Disposed/);
});
test('chart errors propagate and do not trigger duplicate calls',async()=>{
  const {labels,chart}=harness();let n=0;chart.setOption=()=>{n++;throw Error('chart')};
  await assert.rejects(labels.setOption(input,rule),/chart/);assert.equal(n,1);
});
