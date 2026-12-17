import test from 'node:test';
import assert from 'node:assert/strict';
import {placeLabels} from '../dist/layout.js';

const zr={getWidth:()=>320,getHeight:()=>240};
function card(x,y,width=64,height=24,options={},priority=0) {
  const text={
    ignore:false,
    getComputedTransform:()=>[1,0,0,1,x,y],
    getBoundingRect:()=>({x:0,y:0,width,height})
  };
  const host={textConfig:{},setTextConfig(config){Object.assign(this.textConfig,config)}};
  return {text,host,options:{avoidOverlap:true,...options},priority};
}
function restore(undo){for (const f of undo) f()}

test('fixed labels reserve space across grid cells and priority wins with a stable tie',()=>{
  const fixed=card(28,36,154,48);
  fixed.options=undefined;
  const entries=[0,1,1].map(n=>card(178,57,41,23,{candidates:['current','right'],gap:6},n));
  const undo=[];
  assert.deepEqual(placeLabels([...entries,fixed],zr,undo),{moved:1,hidden:2});
  assert.deepEqual(entries.map(e=>e.text.ignore),[true,false,true]);
  assert.deepEqual(entries[1].host.textConfig.offset,[47,0]);
  restore(undo);
  for(const e of entries){
    assert.equal(e.text.ignore,false);
    assert.equal(e.host.textConfig.offset,undefined);
  }
});

test('candidate order, screen bounds, gap and bounded slide are respected',()=>{
  const fixed=card(0,0,120,52);
  const a=card(10,10,30,18,{gap:5,maxShift:24,candidates:['top','bottom']});
  const b=card(280,217,60,26,{overflow:'keep',candidates:['current']});
  const undo=[];
  assert.deepEqual(placeLabels([fixed,a,b],zr,undo),{moved:1,hidden:0});
  assert.deepEqual(a.host.textConfig.offset,[0,47]);
  restore(undo);
  a.options.maxShift=23;
  assert.deepEqual(placeLabels([fixed,a],zr,[]),{moved:0,hidden:1});
});

test('rotated host uses local offset and reverts the old offset and guide',()=>{
  const a=card(120,70,34,16,{candidates:['right'],gap:4});
  a.text.getComputedTransform=()=>[0,2,-2,0,120,70];
  a.host.textConfig.offset=[1,3];
  const points=[[10,20],[30,20],[40,20]];
  const line={shape:{points},setShape(k,p){this.shape[k]=p}};
  a.host.getTextGuideLine=()=>line;
  const undo=[];
  assert.equal(placeLabels([a],zr,undo).moved,1);
  assert.deepEqual(a.host.textConfig.offset,[1,-15]);
  assert.deepEqual(line.shape.points,[[10,20],[66,20],[76,20]]);
  restore(undo);
  assert.equal(line.shape.points,points);
  assert.deepEqual(a.host.textConfig.offset,[1,3]);
});

test('unsatisfied labels hide their guide, not other labels, and restore on cleanup',()=>{
  const a=card(0,0,380), b=card(0,0);
  const guide={ignore:false};
  a.host.getTextGuideLine=()=>guide;
  const undo=[];
  assert.equal(placeLabels([a,b],zr,undo).hidden,1);
  assert.ok(guide.ignore && a.text.ignore && !b.text.ignore);
  restore(undo);
  assert.ok(!a.text.ignore && !guide.ignore);
  assert.equal(placeLabels([a],{},[]).hidden,0);
});

test('animation settlement and roaming reflow existing tiles once and release listeners',async()=>{
  const {layoutSnapshots}=await import('../dist/layout.js');
  const events=new Map();
  const api={getZr:()=>({...zr,animation:{isFinished:()=>false}}),
    on:(name,f)=>events.set(name,f),off:name=>events.delete(name)};
  const a=card(10,10), b=card(10,10);
  b.graph=true;
  const undo=[];
  const stats=layoutSnapshots([a,b],api,undo,()=>false);
  assert.equal(stats.moved,1);
  b.text.getComputedTransform=()=>[1,0,0,1,180,180];
  events.get('finished')();
  assert.equal(stats.moved,0);
  assert.equal(events.has('finished'),false);
  assert.equal(b.host.textConfig.offset,undefined);
  b.text.getComputedTransform=a.text.getComputedTransform;
  events.get('graphroam')();
  assert.equal(stats.moved,1);
  restore(undo);
  assert.equal(events.size,0);
  assert.equal(b.host.textConfig.offset,undefined);
});

test('diagnostics report original, moved and hidden boxes only for opted-in rules',()=>{
  const fixed=card(10,10,64,24,{avoidOverlap:false,diagnostics:true});
  const moved=card(10,10,64,24,{candidates:['right'],diagnostics:true});
  const hidden=card(10,10,64,24,{candidates:['current'],diagnostics:true});
  const entries=[fixed,moved,hidden,card(210,110)];
  entries.forEach((entry,dataIndex)=>Object.assign(entry,{componentIndex:2,dataIndex}));
  const stats=placeLabels(entries,zr,[]);
  assert.ok(stats.diagnostics.elapsedMs>=0);
  const original={x:10,y:10,width:64,height:24};
  assert.deepEqual(stats.diagnostics.placements,[
    {componentIndex:2,dataIndex:0,original,placed:original},
    {componentIndex:2,dataIndex:1,original,placed:{...original,x:78}},
    {componentIndex:2,dataIndex:2,original,placed:null}
  ]);
  assert.equal(placeLabels([card(10,10)],zr,[]).diagnostics,undefined);
});
