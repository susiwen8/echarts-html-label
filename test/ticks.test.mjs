import test from 'node:test';
import assert from 'node:assert/strict';
import {axisPatch,numericRules,watchTicks} from '../dist/ticks.js';

test('numeric updates patch only requested axis labels and preserve component ids',()=>{
  const option={xAxis:[{type:'category',data:['A']},{id:'revenue',type:'value',min:12,axisLabel:{color:'red'}}],
    yAxis:{type:'log'},series:{type:'bar'},dataZoom:[{start:10}]};
  const rules=numericRules(option,[
    {target:'xAxis',componentIndex:0,ticks:'auto'},
    {target:'xAxis',componentIndex:1,ticks:'auto'},
    {target:'yAxis',ticks:'auto'}
  ]);
  assert.equal(rules.length,1);
  assert.deepEqual(axisPatch(option,rules),{xAxis:[{},{id:'revenue',axisLabel:{color:'red'}}]});
});

test('tick watcher coalesces render events and cancels stale work on zoom and disposal',async()=>{
  const callbacks=new Set(),jobs=[];
  let values=[0,1,2];
  const chart={
    getZr:()=>({on:(event,fn)=>callbacks.add(fn),off:(event,fn)=>callbacks.delete(fn)}),
    getModel:()=>({getComponent:()=>({axis:{type:'value',scale:{
      getTicks:()=>values.map(value=>({value})),getLabel:({value})=>'v'+value
    }}})})
  };
  const w=watchTicks(chart,[{target:'xAxis'}],async (ticks,signal)=>{
    jobs.push({ticks,signal});
    return {mode:'html',rendered:0,reused:0};
  });
  await w.refresh();
  assert.equal(jobs[0].ticks[0].format(10),'v10');
  const emit=()=>callbacks.forEach(fn=>fn());
  emit();emit();await Promise.resolve();
  assert.equal(jobs.length,1);
  values=[1,2];emit();values=[2];emit();await Promise.resolve();
  assert.equal(jobs.length,2);
  assert.ok(jobs[0].signal.aborted);
  assert.deepEqual(jobs[1].ticks[0].values,[2]);
  emit();w.stop();await Promise.resolve();
  assert.ok(jobs[1].signal.aborted);
  assert.equal(callbacks.size,0);
  assert.equal(jobs.length,2);
});
