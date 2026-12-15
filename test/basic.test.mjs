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
  for(const options of [{maxLabels:1,overflowStrategy:'fallback'},{maxBytes:100}]){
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

test('shared keys count once; visibility and priority precede both limits', async () => {
  const {labels,drawn,calls}=harness({options:{maxUniqueLabels:1}});
  const rows=Array(201).fill(7);
  const r=await labels.setOption({series:{data:rows}},keyed);
  assert.equal(r.rendered,1);
  assert.equal(r.reused,200);
  const o={xAxis:{min:0,max:10},series:{type:'scatter',data:[[-1,5],[3,7],[5,9],[7,10]]}};
  const partial=await labels.setOption(o,{
    visible:p=>p.dataIndex!==3, priority:p=>p.value[1], render:p=>String(p.dataIndex)
  });
  assert.deepEqual(drawn,['7','2']);
  assert.equal(partial.mode,'html');
  assert.deepEqual(partial.issues.map(i=>[i.dataIndex,i.reason]),[[1,'limit']]);
  assert.equal(calls[1][0].series.data[0],o.series.data[0]);
  assert.equal(calls[1][0].series.data[3],o.series.data[3]);
});

test('failed render, oversize tile and hidden labels do not discard good labels', async () => {
  const {labels,calls,attached}=harness({options:{maxBytes:9000}});
  const input={series:[{data:[1,2,3]},{data:[4]},{name:'hidden',data:[5]}],
    legend:{selected:{hidden:false}}};
  const result=await labels.setOption(input,[
    {render:p=>{if(p.value===2) throw Error('bad item');return 'ok'}},
    {...rule,seriesIndex:1,width:100,height:100},{...rule,seriesIndex:2}
  ]);
  assert.equal(result.rendered,2);
  assert.deepEqual(result.issues.map(i=>[i.seriesIndex,i.dataIndex,i.reason]),[[0,1,'error'],[1,0,'limit']]);
  assert.equal(calls[0][0].series[0].data[1],2);
  assert.equal(calls[0][0].series[1],input.series[1]);
  assert.equal(attached.size,0);
});

test('static dataset forms, named and numeric encode, sourceHeader and datasetId', async () => {
  for(const [source,extra] of [
    [[['city','sales'],['A',20]],{}],
    [[['A',20]],{dimensions:['city','sales'],sourceHeader:false}],
    [[['city','A'],['sales',20]],{seriesLayoutBy:'row'}],
    [[{city:'A',sales:20}],{}],
    [{city:['A'],sales:[20]},{}]
  ]) {
    const {labels,calls}=harness();
    const o={dataset:[{source:[]},{source,...extra,id:'main'}],
      series:{type:'bar',datasetId:'main',encode:{x:'city',itemName:0,y:'sales',tooltip:[1,0]}}};
    const before=structuredClone(o);
    let p;
    const r=await labels.setOption(o,{render:params=>{p=params;return p.name}});
    assert.equal(r.mode,'html');
    assert.equal(p.name,'A');
    assert.deepEqual(p.encoded.y,[20]);
    assert.deepEqual(p.encoded.tooltip,[20,'A']);
    assert.deepEqual(p.dimensionNames,['city','sales']);
    assert.deepEqual(calls[0][0].series.data[0].value,['A',20]);
    assert.deepEqual(o,before);
  }
  const {labels,calls}=harness();
  const o={dataset:{transform:{type:'sort'}},series:{type:'bar'}};
  assert.equal((await labels.setOption(o,rule)).reason,'empty');
  assert.equal(calls[0][0],o);
});

test('incremental dataset and series patches preserve original sources and only rasterize changes',async()=>{
  const {labels,calls}=harness();
  const o={dataset:{source:[['city','sales'],['A',20],['B',40]]},
    series:[{type:'bar',encode:{itemName:'city',value:1}},{data:[1,2]}]};
  const snapshot=structuredClone(o);
  const rules=[{...rule,cache:'auto'},{...rule,cache:'auto',seriesIndex:1}];
  await assert.rejects(labels.updateData([]),/setOption/);
  assert.equal((await labels.setOption(o,rules)).rendered,4);
  const r=await labels.updateData([{datasetIndex:0,dataIndex:0,data:['A',28]},{seriesIndex:1,dataIndex:1,data:5}]);
  assert.equal(r.rendered,2);
  assert.equal(r.reused,2);
  assert.equal(calls[1][0].series[1].data[1].value,5);
  assert.deepEqual(calls[1][0].series[0].data[0].value,['A',28]);
  assert.deepEqual(o,snapshot);
  await assert.rejects(labels.updateData([{seriesIndex:1,dataIndex:5,data:6}]),/dataIndex/);
  assert.equal((await labels.updateData([])).reused,4);
});

test('automatic cache respects data, callback, version, viewport and state identity',async()=>{
  const {labels,calls,chart}=harness();
  const render=p=>p.state+' '+p.value;
  const rules={render,cache:'auto',states:{emphasis:render,select:render,blur:render}};
  const o={series:{data:[{value:12,blur:{label:{show:false}},select:{label:{distance:8}}}]}};
  assert.equal((await labels.setOption(o,rules)).rendered,3);
  const d=calls[0][0].series.data[0];
  assert.equal(d.select.label.distance,8);
  assert.notEqual(d.select.label.rich.htmlTile.backgroundColor.image,d.label.rich.htmlTile.backgroundColor.image);
  assert.equal(d.blur.label.show,false);
  assert.equal((await labels.setOption(o,rules)).rendered,0);
  o.series.data[0].value=19;
  assert.equal((await labels.setOption(o,rules)).rendered,3);
  assert.equal((await labels.setOption(o,{...rules,render:p=>String(p.value)})).rendered,1);
  rules.version=2;
  assert.equal((await labels.setOption(o,rules)).rendered,3);
  chart.getDom().ownerDocument.body.className='dark';
  assert.equal((await labels.setOption(o,rules)).rendered,3);
});

test('cache key, filtering and template failures stay local to each row and state',async()=>{
  const {labels,calls}=harness();
  const r=await labels.setOption({series:{data:[1,2,3]}},{
    ...rule,key:p=>p.dataIndex===0 ? NaN : p.value,
    filter:p=>{if(p.value===2)throw Error('filter');return true},
    states:{emphasis:()=>{throw Error('state')}}
  });
  assert.equal(r.rendered,1);
  assert.deepEqual(r.issues.map(i=>[i.dataIndex,i.state]),[[1,"normal"],[0,"normal"],[0,"emphasis"],[2,"emphasis"]]);
  assert.equal(calls[0][0].series.data[2].emphasis,undefined);
});

test('font readiness, invalidation and removal of font listeners',async()=>{
  const {labels,chart,drawn}=harness();
  const doc=chart.getDom().ownerDocument;
  let release;
  const fonts=doc.fonts=Object.assign(new EventTarget(),{
    status:'loading',ready:new Promise(resolve=>{release=resolve})
  });
  const create=doc.createElement;
  doc.createElement=()=>{const el=create();el.requestPaint=()=>queueMicrotask(()=>el.dispatchEvent(new Event('paint')));return el};
  const pending=labels.setOption(input,keyed);
  await new Promise(resolve=>setTimeout(resolve,5));
  assert.equal(drawn.length,0);
  fonts.status='loaded';release();
  assert.equal((await pending).rendered,2);
  assert.equal((await labels.setOption(input,keyed)).reused,2);
  fonts.dispatchEvent(new Event('loadingdone'));
  assert.equal((await labels.setOption(input,keyed)).rendered,2);
  const {getEventListeners}=await import('node:events');
  labels.dispose();
  assert.equal(getEventListeners(fonts,'loadingdone').length,0);
  assert.equal(getEventListeners(fonts,'loadingerror').length,0);
});

test('merges in-flight row patches and drops a failed chart commit',async()=>{
  const {labels,calls,chart}=harness();
  await labels.setOption(input,keyed);
  const a=labels.updateData([{seriesIndex:0,dataIndex:0,data:10}]);
  const b=labels.updateData([{seriesIndex:0,dataIndex:1,data:20}]);
  assert.equal((await a).mode,'cancelled');
  assert.equal((await b).mode,'html');
  assert.deepEqual(calls.at(-1)[0].series.data.map(d=>d.value),[10,20]);
  const commit=chart.setOption;
  chart.setOption=()=>{throw Error('bad chart')};
  await assert.rejects(labels.updateData([{seriesIndex:0,dataIndex:1,data:33}]),/bad chart/);
  chart.setOption=commit;
  await labels.updateData([]);
  assert.deepEqual(calls.at(-1)[0].series.data.map(d=>d.value),[10,20]);
});

test('cached low-priority items cannot displace new higher-priority bitmaps',async()=>{
  const {labels,calls}=harness({options:{maxBytes:4500}});
  await labels.setOption({series:{data:[1]}},keyed);
  const result=await labels.setOption(input,{...keyed,priority:p=>p.value});
  assert.equal(result.rendered,1);
  assert.equal(result.issues[0].dataIndex,0);
  assert.equal(calls[1][0].series.data[0],1);
  assert.equal(calls[1][0].series.data[1].value,2);
});

test('asset timeout and abort remove probes and prevent stale commits',async()=>{
  const {labels,chart,attached,calls}=harness({options:{timeoutMs:15}});
  const doc=chart.getDom().ownerDocument;
  doc.fonts=Object.assign(new EventTarget(),{status:'loading',ready:new Promise(()=>{})});
  assert.equal((await labels.setOption(input,rule)).reason,'timeout');
  const a=labels.setOption(input,rule);
  const b=labels.setOption(input,[]);
  assert.equal((await a).mode,'cancelled');
  assert.equal((await b).reason,'disabled');
  assert.equal(attached.size,0);
  assert.equal(calls.length,2);
  labels.dispose();
});

test('500 identical updates and one-row invalidation',async()=>{
  const {labels,drawn}=harness();
  const data=Array.from({length:500},(_,i)=>i);
  const config={...rule,cache:'auto'};
  assert.equal((await labels.setOption({series:{data}},config)).rendered,500);
  assert.equal((await labels.setOption({series:{data}},config)).reused,500);
  const patch=await labels.updateData([{seriesIndex:0,dataIndex:20,data:3000}]);
  assert.equal(patch.rendered,1);
  assert.equal(patch.reused,499);
  assert.equal(drawn.length,501);
});

test('patches keyed columns and transposed datasets using logical row indices',async()=>{
  for(const [source,extra,data] of [
    [{city:['A','B'],users:[100,200]}, {}, {city:'C',users:300}],
    [[['city','A','B'],['users',100,200]], {seriesLayoutBy:'row'}, ['C',300]]
  ]){
    const {labels,calls}=harness();
    const o={dataset:{source,...extra},series:{type:'bar',encode:{x:'city',y:'users'}}};
    const before=structuredClone(o);
    await labels.setOption(o,{...rule,cache:'auto'});
    const r=await labels.updateData([{datasetIndex:0,dataIndex:1,data}]);
    assert.equal(r.rendered,1);
    assert.equal(r.reused,1);
    assert.deepEqual(calls[1][0].series.data[1].value,['C',300]);
    assert.deepEqual(o,before);
  }
});

test('numeric priority chooses the highest values with stable ties',async()=>{
  const {labels,calls}=harness({options:{maxLabels:2,overflowStrategy:'priority'}});
  const result=await labels.setOption({series:{data:[1,9,9,9]}},keyed);
  assert.deepEqual(result.issues.map(i=>i.dataIndex),[3,0]);
  assert.equal(result.rendered,1);
  assert.equal(result.reused,1);
  assert.equal(calls[0][0].series.data[3],9);
});

test('component rules keep category identities, existing rich styles and native fallbacks',async()=>{
  const {labels,calls}=harness();
  const o={xAxis:[{type:'value'},{type:'category',data:['A',{value:'B'},'A'],axisLabel:{
    formatter:(v,i)=>v+'-'+i,rich:{ehl_xAxis_0:{color:'red'}}}}],
    yAxis:{type:'category',data:['A']},title:[{text:'Total',subtext:'All'}],
    legend:{formatter:'metric {name}',data:['A','B']},series:{type:'bar',name:'A',data:[1,2]}};
  const before=structuredClone({...o,xAxis:undefined});
  const seen=[];
  const rules=['xAxis','yAxis','title','subtext','legend'].map(target=>({
    target,componentIndex:target==='xAxis'?1:0,cache:'auto',
    render:p=>{seen.push([p.target,p.componentIndex,p.name]);return p.name==='B'?null:p.name}
  }));
  const r=await labels.setOption(o,rules);
  assert.equal(r.rendered,5);
  assert.deepEqual(seen.slice(0,2),[['xAxis',1,'A'],['xAxis',1,'B']]);
  const out=calls[0][0];
  const axis=out.xAxis[1].axisLabel;
  assert.equal(axis.formatter('A',8),'{ehl_xAxis_0_| }');
  assert.equal(axis.formatter('B',9),'B-9');
  assert.equal(axis.rich.ehl_xAxis_0.color,'red');
  assert.equal(out.xAxis[0],o.xAxis[0]);
  assert.equal(out.legend.formatter('B'),'metric B');
  assert.deepEqual(out.legend.data,['A','B']);
  assert.equal(out.title[0].text,'{ehl_title_0| }');
  assert.equal(out.title[0].subtext,'{ehl_subtext_0| }');
  assert.equal(out.title[0].subtextStyle.rich.ehl_subtext_0.width,23);
  assert.deepEqual({...o,xAxis:undefined},before);
  assert.equal(o.xAxis[1].axisLabel.formatter('A',1),'A-1');
  assert.equal((await labels.setOption(o,rules)).reused,5);
  await labels.setOption(o,[]);
  const native=calls.at(-1)[0];
  assert.equal(native.xAxis[1].axisLabel.formatter,o.xAxis[1].axisLabel.formatter);
  assert.equal(native.xAxis[1].axisLabel.rich.ehl_xAxis_0_.backgroundColor,null);
  assert.equal(native.title[0].text,'Total');
});

test('series, marker objects and endpoint pairs share a batch but not bitmap identities',async()=>{
  const {labels,calls}=harness();
  const option={series:{type:'line',data:[1,2],markPoint:{data:[{coord:[1,2],value:2}]},
    markLine:{data:[{yAxis:3},[{coord:[0,1],label:{position:'middle'}},{coord:[1,2]}]]}}};
  const before=structuredClone(option);
  const rules=['series','markPoint','markLine'].map(target=>({target,key:p=>p.dataIndex+':'+String(p.value),
    render:p=>p.target+String(p.value)}));
  const r=await labels.setOption(option,rules);
  assert.equal(r.rendered,5);
  const s=calls[0][0].series;
  assert.equal(s.data[0].label.formatter,'{htmlTile| }');
  assert.equal(s.markPoint.data[0].label.rich.htmlTile.height,12);
  assert.equal(s.markLine.data[0].yAxis,3);
  assert.equal(s.markLine.data[1][0].label.position,'middle');
  assert.equal(s.markLine.data[1][0].label.rich.htmlTile.width,23);
  assert.equal(s.markLine.data[1][1],option.series.markLine.data[1][1]);
  assert.deepEqual(option,before);
  const patch=await labels.updateData([{seriesIndex:0,dataIndex:0,data:7}]);
  assert.equal(patch.reused,4);
  assert.equal(patch.rendered,1);
  assert.equal(calls.at(-1)[0].series.data[0].value,7);
});

test('infer legend names and isolate component errors, duplicates and hidden items',async()=>{
  const {labels,calls}=harness();
  const o={title:{show:false,text:'Skip'},legend:{},xAxis:{type:'value'},yAxis:{axisLabel:{show:false},data:['Y']},
    series:[{name:'Sales',type:'bar',data:[4]}, {name:'Cost',type:'bar',data:[2]}]};
  const seen=[];
  const rules=['legend','xAxis','yAxis','title'].map(target=>({target,render:p=>{
    seen.push(p.name);if(p.name==='Sales')throw Error('bad');return p.name;
  }}));
  const r=await labels.setOption(o,rules);
  assert.deepEqual(seen,['Sales','Cost']);
  assert.equal(r.rendered,1);
  assert.equal(r.issues[0].target,'legend');
  assert.equal(calls[0][0].legend.formatter('Sales'),'Sales');
  assert.equal(calls[0][0].legend.formatter('Cost'),'{ehl_legend_1| }');
  assert.equal((await labels.setOption(o,[rules[0],rules[0]])).reason,'error');
});

test('partial component admission respects the shared budget and returns native labels on SVG',async()=>{
  const option={xAxis:{data:['A','B'],axisLabel:{formatter:'[{value}]'}},title:{text:'Total'}};
  const rules=[{target:'xAxis',...rule},{target:'title',priority:()=>10,...rule}];
  const {labels,calls}=harness({options:{maxLabels:2}});
  const result=await labels.setOption(option,rules);
  assert.equal(result.issues[0].target,'xAxis');
  assert.equal(calls[0][0].xAxis.axisLabel.formatter('B'),'[B]');
  assert.equal(result.rendered,2);
  const svg=harness({type:'svg'});
  assert.equal((await svg.labels.setOption(option,rules)).reason,'unsupported');
  assert.equal(svg.calls[0][0],option);
});
