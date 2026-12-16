import type { Point, ViewportOptions } from './viewport.js';

export type Data = {
  count():number;
  mapDimension(dir:string):string;
  get(dim:string,i:number):number;
  getRawIndex(i:number):number;
};
export type Candidate = Point & {left:number;top:number;score:number};
export type Frame = {data:Data;signature:string; x:number[]; y:number[]; width:number; height:number};

export function selectPoints(frame: Frame, options:ViewportOptions, limit:number) {
  const {data,x,y,width,height} = frame;
  const gap = options.gap ?? 6;
  const w = options.width+gap, h = options.height+gap;
  const cols = Math.ceil(width/w);
  const dx = data.mapDimension('x'), dy = data.mapDimension('y');
  const cells = new Map<number,Candidate>();
  let visible = 0;
  const n = data.count();
  for (let i=0;i<n;i++) {
    const a = data.get(dx,i), b = data.get(dy,i);
    if (!(a>=x[0] && a<=x[1] && b>=y[0] && b<=y[1])) continue;
    const px = x[2]+(a-x[0])*x[3], py = y[2]+(b-y[0])*y[3];
    if (px<0 || px>width || py<0 || py>height) continue;
    visible++;
    const left = Math.round(px-options.width/2), top = Math.round(py-options.height-5);
    if (left<0 || top<0 || left+options.width>width || top+options.height>height) continue;
    const col = Math.floor(left/w), row = Math.floor(top/h);
    const cell = row*cols+col;
    const dataIndex = data.getRawIndex(i);
    const score = options.priority ? options.priority({x:a,y:b,dataIndex})
      : -(((left/w-col)-.5)**2+((top/h-row)-.5)**2);
    if (!Number.isFinite(score) || (cells.get(cell)?.score ?? -Infinity)>=score) continue;
    cells.set(cell,{left,top,dataIndex,x:a,y:b,score});
  }
  const winners: Candidate[] = [];
  const occupied = new Map<number,Candidate>();
  for (const [cell,item] of [...cells].sort((a,b)=>b[1].score-a[1].score)) {
    let collision = false;
    for (let i=-1;i<=1;i++) for (let j=-1;j<=1;j++) {
      const other = occupied.get(cell+i*cols+j);
      if (other && Math.abs(item.left-other.left)<w && Math.abs(item.top-other.top)<h) collision = true;
    }
    if (collision) continue;
    winners.push(item);
    occupied.set(cell,item);
    if (winners.length>=limit) break;
  }
  return {visible,winners};
}
