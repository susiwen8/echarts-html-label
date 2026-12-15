import type { LayoutOptions } from './index.js';

export interface Bounds { x:number; y:number; width:number; height:number }
export interface Candidate extends Bounds {
  priority: number;
  anchor?: readonly [number,number];
  layout?: LayoutOptions | boolean;
}

// The caller supplies viewport-space bounds, including scale and rotation.
// Limit the search radius to avoid moving a label arbitrarily far from its point.
export function place<T extends Candidate>(items: T[], width: number, height: number) {
  const result = new Map<T,{dx:number;dy:number}>();
  const grid = new Map<number,Bounds[]>();
  const columns = Math.ceil(width/96) + 1;
  function cells(box: Bounds, margin: number, visit:(id:number)=>boolean) {
    const x0 = Math.max(0,Math.floor((box.x-margin)/96));
    const y0 = Math.max(0,Math.floor((box.y-margin)/96));
    const x1 = Math.floor(Math.min(width,box.x+box.width+margin)/96);
    const y1 = Math.floor(Math.min(height,box.y+box.height+margin)/96);
    for (let y=y0;y<=y1;y++) for (let x=x0;x<=x1;x++) {
      if (visit(y*columns+x)) return true;
    }
    return false;
  }
  function reserve(box:Bounds) {
    cells(box,0,id => {
      const cell = grid.get(id);
      if (cell) cell.push(box);
      else grid.set(id,[box]);
      return false;
    });
  }
  for (const {anchor} of items) {
    if (anchor) reserve({x:anchor[0]-5,y:anchor[1]-5,width:10,height:10});
  }
  const sorted = items.slice().sort((a,b) => Number(!!a.layout)-Number(!!b.layout) || b.priority-a.priority);
  for (const item of sorted) {
    const {x,y,width:w,height:h} = item;
    if (![x,y,w,h].every(Number.isFinite) || w<=0 || h<=0) continue;
    if (!item.anchor && (x>=width || y>=height || x+w<=0 || y+h<=0)) continue;
    const config = typeof item.layout === 'object' ? item.layout : {};
    const pad = config.padding ?? 4;
    const gap = config.gap ?? 4;
    const limit = config.maxShift ?? 80;
    if (item.layout && (w+2*pad>width || h+2*pad>height)) continue;
    const baseX = item.layout ? Math.max(pad,Math.min(x,width-pad-w)) : x;
    const baseY = item.layout ? Math.max(pad,Math.min(y,height-pad-h)) : y;
    const tryAt = (left:number,top:number) => {
      const box = {x:left,y:top,width:w,height:h};
      if (item.layout) {
        if (left<pad || top<pad || left+w>width-pad || top+h>height-pad
            || Math.hypot(left-x,top-y)>limit) return false;
        if (cells(box,gap,id => grid.get(id)?.some(other =>
          left < other.x+other.width+gap && left+w+gap > other.x &&
          top < other.y+other.height+gap && top+h+gap > other.y) ?? false)) return false;
      }
      reserve(box);
      result.set(item,{dx:left-x,dy:top-y});
      return true;
    };
    if (tryAt(baseX,baseY) || !item.layout) continue;
    if (item.anchor) {
      const [ax,ay] = item.anchor;
      const distance = 7+gap;
      if (tryAt(baseX,ay+distance) || tryAt(ax+distance,ay-h/2)
        || tryAt(ax-w-distance,ay-h/2)) continue;
    }
    for (let step=1;step<=6;step++) {
      const dy = step*(h+gap), dx = step*(w+gap);
      if (Math.min(dx,dy)>limit) break;
      if (tryAt(baseX,baseY-dy) || tryAt(baseX,baseY+dy)
          || tryAt(baseX+dx,baseY) || tryAt(baseX-dx,baseY)) break;
    }
  }
  return result;
}
