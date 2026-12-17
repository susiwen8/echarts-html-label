import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlLabel, install, whenHtmlLabelsReady } from '../dist/index.js';

function setup({supported=true,paint=true}={}) {
  const attached = new Set();
  const doc = {body:{append:el=>attached.add(el)}};
  doc.createElement = ()=>Object.assign(new EventTarget(),{
    ownerDocument:doc,style:{},nodeType:1,
    append(){},setAttribute(k,v){this[k]=v},remove(){attached.delete(this)},
    getBoundingClientRect(){return {width:40,height:20}},
    requestPaint(){if(paint) queueMicrotask(()=>this.dispatchEvent(new Event('paint')))},
    getContext(){return supported ? {clearRect(){},drawElementImage(){},drawImage(){}} : {}}
  });
  let before,update;
  install({
    registerUpdateLifecycle(name,fn){assert.equal(name,'series:beforeupdate');before=fn},
    registerPostUpdate(fn){update=fn}
  });
  const texts = [0,1].map(i=>({
    style:{text:'native '+i},states:{},
    useStyle(style){this.style=style},
    ensureState(s){return this.states[s]??={style:{text:s}}}
  }));
  const hosts = texts.map(text=>({getTextContent:()=>text}));
  const data = {
    count:()=>texts.length, getItemModel:()=>({get:()=>true}),
    getItemGraphicEl:i=>hosts[i]
  };
  const series = {
    subType:'bar',option:{},getData:()=>data,
    getDataParams:i=>({seriesIndex:0,dataIndex:i,value:7})
  };
  const model = {eachSeries:fn=>fn(series)};
  const zr = {painter:{getType:()=>'canvas'},refreshImmediately(){}};
  const api = {getDom:()=>({ownerDocument:doc}),getZr:()=>zr,isDisposed:()=>false};
  function set(label,states={}) {
    before(model,api);
    series.option = {label,...states};
    update(model,api);
    return whenHtmlLabelsReady(api);
  }
  return {texts,attached,set,series,model,data,api};
}

test('unsupported and progressive charts never run factories or hide native text',async()=>{
  const label = htmlLabel({htmlPlaceholder:'hidden',htmlFormatter:()=>assert.fail()});
  assert.equal(label.show,true);
  assert.equal(label.renderMode,'html');
  const a = setup({supported:false});
  assert.equal((await a.set(label)).reason,'unsupported');
  assert.equal(a.texts[0].style.text,'native 0');
  const b = setup();
  b.series.pipelineContext = {progressiveRender:true};
  assert.equal((await b.set(label)).reason,'disabled');
  assert.equal(b.texts[0].style.text,'native 0');
});

test('explicit keys deduplicate within a chart and respect version, dimensions and opt-out',async()=>{
  const a = setup(), b = setup();
  let calls = 0;
  const label = htmlLabel({htmlFormatter:p=>{calls++;return String(p.value)},htmlKey:p=>p.value});
  assert.deepEqual(await a.set(label),{mode:'html',rendered:1,reused:1});
  assert.equal((await a.set(label)).reused,2);
  assert.equal((await b.set(label)).rendered,1);
  assert.equal((await a.set({...label,htmlVersion:2})).rendered,1);
  assert.equal((await a.set({...label,htmlWidth:50,htmlHeight:32})).rendered,1);
  assert.equal(a.texts[0].style.width,50);
  assert.equal(a.texts[0].style.height,32);
  assert.equal((await a.set({...label,htmlCache:false})).rendered,2);
  assert.equal(calls,6);
  assert.equal(a.attached.size,0);
});

test('failed snapshots restore the native placeholder and state styles',async()=>{
  const {texts,set} = setup();
  const label = htmlLabel({htmlFormatter:()=>'ok'});
  const original = texts[0].style;
  await set(label,{select:{label:{htmlFormatter:()=>null}}});
  assert.equal(texts[0].states.select.style.text,'select');
  const pending = set({...label,htmlWidth:0,htmlPlaceholder:'hidden'});
  assert.equal(texts[0].style.opacity,0);
  assert.equal((await pending).issues.length,2);
  assert.equal(texts[0].style,original);
  assert.deepEqual(texts[0].states.select.style,{text:'select'});
  await set(label);
  await set({...label,renderMode:'native'});
  assert.equal(texts[0].style,original);
});

test('superseding a pending paint restores styles, releases the canvas and resolves waiters',async()=>{
  const {texts,set,attached} = setup({paint:false});
  const first = set(htmlLabel({htmlFormatter:()=>'old',htmlPlaceholder:'hidden'}));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(attached.size,1);
  await set(undefined);
  assert.equal((await first).reason,'disabled');
  assert.equal(attached.size,0);
  assert.equal(texts[0].style.text,'native 0');
});

test('shared admission filters run once per row outside the ECharts update, before states and budget',async()=>{
  const a=setup(),calls=[],filtered=[];
  a.model.option={htmlLabels:{maxLabels:1,maxUniqueLabels:2}};
  const render=p=>{calls.push([p.dataIndex,p.state]);return p.name};
  const label=htmlLabel({htmlFormatter:render,htmlFilter:p=>{filtered.push(p.dataIndex);return true},
    htmlPriority:p=>p.dataIndex});
  const task=a.set(label,{select:{label:{htmlFormatter:render}}});
  assert.deepEqual(filtered,[]);
  const result=await task;
  assert.deepEqual(filtered,[0,1]);
  assert.deepEqual(calls,[[1,'normal'],[1,'select']]);
  assert.equal(result.rendered,2);
  assert.equal(result.issues.length,2);
  const filteredOut=await a.set({...label,htmlVisible:()=>false,htmlPlaceholder:'hidden'});
  assert.equal(filteredOut.reason,'empty');
  assert.equal(a.texts[1].style.text,'native 1');
});

test('declarative rules honor atomic fallback, invalidation and row-local errors',async()=>{
  const a=setup();
  const rules=[{render:p=>String(p.value),key:p=>p.dataIndex,filter:p=>{
    if(!p.dataIndex)throw Error('bad filter');return true;
  }}];
  a.model.option={htmlLabels:{rules,overflowStrategy:'fallback'}};
  assert.equal((await a.set()).reason,'error');
  assert.equal(a.texts[1].style.text,'native 1');
  a.model.option.htmlLabels.overflowStrategy='partial';
  const mixed=await a.set();
  assert.equal(mixed.issues[0].dataIndex,0);
  assert.equal(mixed.rendered,1);
  assert.equal((await a.set()).reused,1);
  a.model.option.htmlLabels.pixelRatio=2;
  assert.equal((await a.set()).rendered,1);
  a.model.option.htmlLabels.maxBytes=-2;
  assert.equal((await a.set()).reason,'error');
  assert.equal(a.texts[1].style.text,'native 1');
});

test('unavailable or ambiguous view hosts leave native text intact',async()=>{
  const a=setup();
  const label=htmlLabel({htmlFormatter:()=>assert.fail('unexpected host')});
  a.series.subType='gauge';
  assert.equal((await a.set(undefined,{detail:label})).reason,'empty');
  a.series.subType='radar';
  a.series.coordinateSystem={getIndicatorAxes:()=>[{name:'missing'}]};
  assert.equal((await a.set(label)).reason,'empty');
  assert.equal(a.texts[0].style.text,'native 0');
  a.model.option={htmlLabels:{rules:[{target:'legend',render:()=>assert.fail()}]}};
  assert.equal((await a.set()).reason,'empty');
});

test('edge-only roles use resolved links, per-link show, states and isolated keys and limits',async()=>{
  for (const type of ['graph','sankey']) {
    const {set,texts,series,data,model}=setup();
    series.subType=type;
    const edges=texts.map(()=>({style:{text:'link'},states:{},useStyle:texts[0].useStyle,ensureState:texts[0].ensureState}));
    const roots=edges.map(t=>({getTextContent:()=>t}));
    series.getEdgeData=()=>({...data,getItemGraphicEl:i=>roots[i],getItemModel:i=>({
      get:path=>i===0 && path.join('.')===(type==='graph'?'label.show':'edgeLabel.show')
    })});
    series.getDataParams=(i,kind)=>({dataIndex:i,seriesIndex:0,value:10,
      data:kind==='edge'?{source:0,target:'B'}:{name:'A'}});
    const seen=[];
    const edgeLabel=htmlLabel({htmlKey:p=>p.dataIndex,htmlFormatter:p=>{
      seen.push([p.dataType,p.labelRole,p.edge]);return 'edge';
    }});
    await set(undefined,{edgeLabel,emphasis:{edgeLabel:{htmlFormatter:p=>p.state}}});
    assert.deepEqual(seen,[['edge','edgeLabel',{source:0,target:'B'}]]);
    assert.ok(edges[0].states.emphasis.style.rich);
    assert.equal(edges[1].style.text,'link');
    assert.equal(texts[0].style.text,'native 0');
    const label=htmlLabel({htmlKey:p=>p.dataIndex,htmlFormatter:()=> 'node'});
    const r=await set(label,{edgeLabel});
    assert.equal(r.rendered,2);
    assert.equal(r.reused,1);
    model.option={htmlLabels:{maxLabels:1}};
    const limited=await set(label,{edgeLabel});
    assert.equal(limited.issues.length,2);
    delete series.getEdgeData;
    await set(undefined,{edgeLabel});
    assert.equal(edges[0].style.text,'link');
  }
});

test('unweighted links reuse auto snapshots without treating invalid numeric values as missing',async()=>{
  const {set,series,data,texts}=setup();
  series.subType='graph';
  const edgeRows={...data,count:()=>1,getDimension:()=> 'value',get:()=>NaN};
  series.getEdgeData=()=>edgeRows;
  const link={source:'A',target:'B'};
  series.getDataParams=()=>({seriesIndex:0,dataIndex:0,data:link,value:link.value,encode:{value:[0]}});
  const values=[];
  const edgeLabel=htmlLabel({htmlCache:'auto',htmlFormatter:p=>{
    values.push(p.encoded.value);
    return 'A to B';
  }});
  assert.equal((await set(undefined,{edgeLabel})).rendered,1);
  assert.equal((await set(undefined,{edgeLabel})).reused,1);
  assert.deepEqual(values,[[]]);
  link.value=NaN;
  assert.equal((await set(undefined,{edgeLabel})).rendered,1);
  assert.ok(Number.isNaN(values[1][0]));
  assert.equal(texts[1].style.text,'native 1');
});
