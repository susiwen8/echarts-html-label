import test from 'node:test';
import assert from 'node:assert/strict';
import {place} from '../dist/layout.js';

const box = (x,y,priority=0,layout=true) => ({x,y,width:48,height:20,priority,layout});

test('placement clamps edges, excludes offscreen items and hides oversized cards',()=>{
  const edge=box(-10,80), outside=box(-52,40), large={...box(0,0),width:110};
  const result=place([edge,outside,large],100,100);
  assert.equal(result.size,1);
  assert.deepEqual(result.get(edge),{dx:14,dy:-4});
});

test('stable priority, spacing and bounded movement across grid cells',()=>{
  const low=box(90,50), first=box(90,50,1), second=box(90,50,1);
  const result=place([low,first,second],240,160);
  assert.deepEqual(result.get(first),{dx:0,dy:0});
  assert.deepEqual(result.get(second),{dx:0,dy:-24});
  assert.deepEqual(result.get(low),{dx:0,dy:24});
  assert.equal(first.y,50);
  const hidden=box(90,50,0,{maxShift:0});
  assert.equal(place([hidden,first],240,160).has(hidden),false);
});

test('fixed anchors reserve space for movable cards and retain their original placement',()=>{
  const fixed=box(65,45,0,false), other=box(107,45,100);
  const result=place([other,fixed],240,150);
  assert.deepEqual(result.get(fixed),{dx:0,dy:0});
  assert.notEqual(result.get(other).dy,0);
});

test('dense placement returns bounded non-overlapping rectangles',()=>{
  const labels=Array.from({length:500},(_,i)=>box(i*31%640,i*19%400,i%17));
  const bounds=[...place(labels,640,400)].map(([item,{dx,dy}])=>[item.x+dx,item.y+dy]);
  assert.ok(bounds.length>50 && bounds.length<500);
  for (const [i,[x,y]] of bounds.entries()) {
    assert.ok(x>=4 && y>=4 && x+48<=636 && y+20<=396);
    for (const [u,v] of bounds.slice(i+1)) assert.ok(Math.abs(x-u)>=52 || Math.abs(y-v)>=24);
  }
});

test('custom anchors reserve point space and allow edge correction',()=>{
  const top={...box(-10,-20),anchor:[14,34]};
  const item={...box(56,40),anchor:[73,51]};
  const positions=place([top,item],180,130);
  assert.deepEqual(positions.get(top),{dx:14,dy:24});
  const {dx,dy}=positions.get(item);
  assert.ok(Math.abs(dx)>0 || Math.abs(dy)>0);
});
