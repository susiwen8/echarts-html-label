import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {selectPoints} from '../dist/selection.js';
import {createViewportLabels} from 'echarts-html-label/viewport';
import * as templates from 'echarts-html-label/templates';

function frame(rows) {
  return {width:1000,height:500,x:[0,100,0,10],y:[0,100,500,-5],data:{
    count:()=>rows.length, mapDimension:dim=>dim==='x'?0:1,
    get:(dim,i)=>rows[i][dim],getRawIndex:i=>i+100
  }};
}
const rule={width:60,height:20,gap:4,render:()=>null};
test('subpath imports, SSR and unsupported painter leave the chart alone',async()=>{
  const require=createRequire(import.meta.url);
  for (const key of Object.keys(templates)) assert.equal(typeof require('echarts-html-label/templates')[key],'function');
  assert.equal(typeof require('echarts-html-label/viewport').createViewportLabels,'function');
  const controller=createViewportLabels({setOption:()=>assert.fail()},rule);
  assert.equal((await controller.whenReady()).mode,'native');
  controller.dispose();
  await assert.rejects(controller.refresh(),/Disposed/);
});
test('invalid geometry and bitmap budgets are rejected before allocation',()=>{
  for (const other of [{pixelRatio:0},{width:0},{gap:-1},{maxBytes:5},{maxLabels:0}])
    assert.throws(()=>createViewportLabels({}, {...rule,...other}),RangeError);
});
test('visible positions, original data indices, reversed axes and invalid points',()=>{
  const f=frame([[10,20],[-1,0],[50,90],[NaN,30],[1,120],[101,50]]);
  const selection=selectPoints(f,rule,10);
  assert.equal(selection.visible,2);
  assert.deepEqual(selection.winners.map(t=>t.dataIndex).sort(),[100,102]);
  const mirror=selectPoints({...f,x:[0,100,1000,-10]},rule,10);
  assert.equal(mirror.winners.find(t=>t.dataIndex===100).left,870);
});
test('priority is stable across equal scores and adjacent cell edges',()=>{
  const f=frame([[9,20],[9.6,20],[9.7,20],[26,20]]);
  const selected=selectPoints(f,{...rule,priority:p=>p.dataIndex===100?1:2},10);
  assert.deepEqual(selected.winners.map(t=>t.dataIndex),[101,103]);
});
test('10k points respect count, gap, viewport and deterministic selection',()=>{
  const f=frame(Array.from({length:10000},(_,i)=>[i%100,Math.floor(i/100)]));
  const {visible,winners}=selectPoints(f,rule,35);
  assert.equal(visible,10000);
  assert.equal(winners.length,35);
  assert.deepEqual(winners,selectPoints(f,rule,35).winners);
  for (const a of winners) {
    assert.ok(a.left>=0 && a.top>=0 && a.left+60<=1000 && a.top+20<=500);
    for (const b of winners) if (a!==b) assert.ok(Math.abs(a.left-b.left)>=64 || Math.abs(a.top-b.top)>=24);
  }
});
