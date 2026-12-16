import { selectPoints, type Frame, type Data, type Candidate } from './selection.js';
import { context, createTask, positive, rasterize, type Task, type Tile } from './bitmap.js';
import type { Chart, ImageOptions } from './index.js';

export interface Point {
  /** Original index before dataZoom filtering. */
  dataIndex: number;
  x: number;
  y: number;
}
export interface ViewportOptions {
  seriesIndex?: number;
  /** Fixed cell size in CSS pixels. */
  width: number;
  height: number;
  gap?: number;
  pixelRatio?: number;
  maxLabels?: number;
  maxCacheEntries?: number;
  maxBytes?: number;
  timeoutMs?: number;
  priority?(point: Point): number;
  render(point: Point): HTMLElement | string | null;
  /** Simpler template when visible points outnumber the label budget. */
  compact?(point: Point): HTMLElement | string | null;
  /** Include any external dependencies. Detail level is already isolated. */
  key?(point: Point): string | number;
}
export interface ViewportStats {
  mode: 'html' | 'native';
  visible: number;
  selected: number;
  rendered: number;
  reused: number;
  failed: number;
  compact: boolean;
  entries: number;
  atlasBytes: number;
  layerBytes: number;
  elapsedMs: number;
  error?: unknown;
}
type Axis = {type:string; scale:{getExtent():number[]}; dataToCoord(n:number):number; toGlobalCoord(n:number):number};
type Series = {subType:string;coordinateSystem?:{type:string;getAxis(dir:string):Axis};getData():Data};
type Model = {getSeriesByIndex(i:number):Series|undefined;isSeriesFiltered?(s:Series):boolean};
type Surface = {
  painter:{getType():string;getViewportRoot():HTMLElement};
  on(event:string,fn:()=>void):void;
  off(event:string,fn:()=>void):void;
  getWidth():number;
  getHeight():number;
};
type Sprite = Tile & {sx:number;sy:number};

// A Cartesian value axis is affine. Read the final grid bounds once per frame,
// then use arithmetic in the hot loop instead of calling convertToPixel per row.
function scale(axis:Axis) {
  if (axis?.type !== 'value') return;
  const [a,b] = axis.scale.getExtent();
  const start = axis.toGlobalCoord(axis.dataToCoord(a));
  const end = axis.toGlobalCoord(axis.dataToCoord(b));
  if (!(b>a) || ![a,b,start,end].every(Number.isFinite)) return;
  return [a,b,start,(end-start)/(b-a)];
}
function read(chart:Chart, zr:Surface, index:number):Frame|undefined {
  const model = (chart as Chart & {getModel?():Model}).getModel?.();
  const series = model?.getSeriesByIndex(index);
  const coord = series?.coordinateSystem;
  if (!series || series.subType !== 'scatter' || model?.isSeriesFiltered?.(series)
    || coord?.type !== 'cartesian2d') return;
  const x = scale(coord.getAxis('x')), y = scale(coord.getAxis('y'));
  const width = zr.getWidth(), height = zr.getHeight();
  if (!x || !y || !width || !height) return;
  const data = series.getData();
  return {data,x,y,width,height,signature:[...x,...y,width,height,data.count()].join('/')};
}

// One owner per atlas. Touch all hits before allocating any misses so eviction
// can never overwrite a cell selected in the same frame.
function atlas(doc:Document,w:number,h:number,capacity:number) {
  const cols = Math.min(capacity,Math.max(1,Math.floor(1024/w)));
  const rows = Math.max(1,Math.floor(1024/h));
  const perPage = cols*rows;
  const pages: HTMLCanvasElement[] = [];
  const cache = new Map<string,Sprite>();
  function get(key:string) {
    const tile = cache.get(key);
    if (tile) { cache.delete(key); cache.set(key,tile); }
    return tile;
  }
  function put(key:string,source:HTMLCanvasElement) {
    let tile:Sprite;
    if (cache.size === capacity) {
      const oldest = cache.keys().next().value!;
      tile = cache.get(oldest)!;
      cache.delete(oldest);
    } else {
      const i = cache.size;
      const last = capacity - capacity%cols;
      const page = i<last ? Math.floor(i/perPage) : Math.ceil(last/perPage);
      const offset = i<last ? i%perPage : i-last;
      if (!pages[page]) {
        const image = doc.createElement('canvas');
        image.width = Math.min(cols,capacity-i)*w;
        image.height = i<last ? h*Math.min(rows,(last-i)/cols) : h;
        pages.push(image);
      }
      tile = {image:pages[page],sx:(offset%cols)*w,sy:Math.floor(offset/cols)*h,width:w,height:h,bytes:w*h*4};
    }
    const ctx = tile.image.getContext('2d')!;
    ctx.clearRect(tile.sx,tile.sy,w,h);
    ctx.drawImage(source,0,0,w,h,tile.sx,tile.sy,w,h);
    cache.set(key,tile);
    return tile;
  }
  function clear() {
    cache.clear();
    for (const page of pages) page.width = page.height = 0;
    pages.length = 0;
  }
  return {get,put,clear,stats:()=>({entries:cache.size,atlasBytes:pages.reduce((sum,p)=>sum+p.width*p.height*4,0)})};
}

/** Attach after chart.setOption. This controller never writes to the series or zoom. */
export function createViewportLabels(chart:Chart, options:ViewportOptions) {
  const index = positive(options.seriesIndex ?? 0,'seriesIndex',true);
  const width = positive(options.width,'width'), height = positive(options.height,'height');
  positive(options.gap ?? 6,'gap',true);
  const doc = chart.getDom?.()?.ownerDocument ?? globalThis.document;
  const ratio = options.pixelRatio ?? Math.min(3,doc?.defaultView?.devicePixelRatio || 1);
  if (!Number.isFinite(ratio) || ratio<=0 || ratio>8) throw new RangeError('pixelRatio');
  const w = Math.ceil(width*ratio), h = Math.ceil(height*ratio);
  const budget = positive(options.maxBytes ?? 16*1024*1024,'maxBytes');
  const capacity = Math.min(positive(options.maxCacheEntries ?? 512,'maxCacheEntries'), Math.floor(budget/(w*h*4)));
  if (!capacity || Math.max(w,h)>8192) throw new RangeError('Atlas cell exceeds budget');
  const limit = Math.min(capacity,positive(options.maxLabels ?? 120,'maxLabels'));
  const timeout = positive(options.timeoutMs ?? 2500,'timeoutMs');
  const sprites = atlas(doc,w,h,capacity);
  const pool:HTMLElement[] = [];
  const zr = chart.getZr?.() as Surface|undefined;
  const root = zr?.painter?.getViewportRoot?.();
  const enabled = !!(doc?.body && root && root.tagName!=='CANVAS' && zr?.painter.getType()==='canvas'
    && chart.renderToCanvas && context(doc));
  let layer:HTMLCanvasElement|undefined;
  let current: Frame|undefined;
  let active:AbortController|undefined;
  let pending:Promise<void>|undefined;
  let disposed = false;
  function initial():ViewportStats {
    return {mode:'native',visible:0,selected:0,rendered:0,reused:0,failed:0,compact:false,
      ...sprites.stats(),layerBytes:0,elapsedMs:0};
  }
  let stats = initial();
  type Draw = {item:Candidate;key:string};
  let painted: Draw[] = [];
  function draw(ctx:CanvasRenderingContext2D, item:Candidate, tile:Sprite) {
    ctx.drawImage(tile.image,tile.sx,tile.sy,w,h,item.left,item.top,width,height);
  }
  async function update(frame:Frame, signal:AbortSignal) {
    const start = performance.now();
    const {visible,winners} = selectPoints(frame,options,limit);
    const compact = !!options.compact && visible>limit;
    const render = compact ? options.compact! : options.render;
    const next:ViewportStats = {...initial(),mode:'html',visible,compact,selected:winners.length};
    if (!layer) {
      layer = doc.createElement('canvas');
      layer.setAttribute('data-ehl-viewport','');
      layer.setAttribute('aria-hidden','true');
      layer.style.cssText = 'position:absolute;inset:0;pointer-events:none;width:100%;height:100%;z-index:1';
      root!.append(layer);
    }
    const lw = Math.ceil(frame.width*ratio), lh = Math.ceil(frame.height*ratio);
    if (layer.width!==lw || layer.height!==lh) { layer.width = lw; layer.height = lh; }
    next.layerBytes = lw*lh*4;
    const ctx = layer.getContext('2d')!;
    ctx.setTransform(lw/frame.width,0,0,lh/frame.height,0,0);
    ctx.clearRect(0,0,frame.width,frame.height);
    painted = [];
    const tasks = new Map<string,Task>();
    const missing:Draw[] = [];
    for (const item of winners) {
      try {
        const id = options.key ? options.key(item) : [item.dataIndex,item.x,item.y].join('/');
        if (typeof id!=='string' && !Number.isFinite(id)) throw new TypeError('Invalid viewport key');
        const key = JSON.stringify([compact,id]);
        const tile = sprites.get(key);
        if (tile) {
          draw(ctx,item,tile);
          painted.push({item,key});
          next.reused++;
          continue;
        }
        if (!tasks.has(key)) {
          const content = render(item);
          if (content===null) continue;
          tasks.set(key,createTask(doc,options,content,key,pool.pop()));
        }
        missing.push({item,key});
      } catch (error) { next.failed++; next.error ??= error; }
    }
    if (tasks.size) {
      const batch = [...tasks.values()];
      try {
        const support = context(doc);
        if (!support) throw new Error('HTML-in-Canvas unavailable');
        await rasterize(doc,support,batch,new Set(batch),new Set(),ratio,budget,timeout,true,signal,
          (canvas,task)=>sprites.put(task.key!,canvas));
        if (signal.aborted) return;
        next.rendered = batch.filter(task=>task.tile).length;
        for (const entry of missing) {
          const task = tasks.get(entry.key)!;
          if (!task.tile) { next.failed++; next.error ??= task.failure; continue; }
          draw(ctx,entry.item,task.tile as Sprite);
          painted.push(entry);
        }
        next.reused = painted.length-next.rendered;
      } finally {
        // Only recycle our plain wrappers. Never reuse user nodes or event handlers.
        for (const {box} of batch) {
          box.remove();
          box.replaceChildren();
          if (!disposed && pool.length<limit) pool.push(box);
        }
      }
    }
    stats = {...next,...sprites.stats(),elapsedMs:performance.now()-start};
  }
  function reset(error?:unknown) {
    active?.abort();
    current = pending = undefined;
    layer?.remove();
    layer = undefined;
    painted = [];
    stats = {...initial(),error};
  }
  function refresh() {
    if (!enabled || disposed || chart.isDisposed?.()) return;
    try {
      const frame = read(chart,zr!,index);
      if (!frame) { reset(); return; }
      if (current?.signature===frame.signature && current.data===frame.data) return;
      active?.abort();
      current = frame;
      const job = active = new AbortController();
      pending = update(frame,job.signal).catch(error=>{ if (!job.signal.aborted) reset(error); });
    } catch (error) { reset(error); }
  }
  async function whenReady():Promise<ViewportStats> {
    refresh();
    for (;;) {
      const job = pending;
      await job;
      if (disposed || chart.isDisposed?.()) throw new Error('Disposed');
      if (pending===job) return {...stats};
    }
  }
  function getDataURL(opts:ImageOptions = {}) {
    if (disposed || chart.isDisposed?.()) throw new Error('Disposed');
    if (!current || !layer) return chart.getDataURL!(opts);
    const base = chart.renderToCanvas!(opts);
    const canvas = doc.createElement('canvas');
    canvas.width = base.width;
    canvas.height = base.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(base,0,0);
    ctx.scale(base.width/current.width,base.height/current.height);
    for (const {key,item} of painted) {
      const tile = sprites.get(key);
      if (tile) draw(ctx,item,tile);
    }
    return canvas.toDataURL('image/'+(opts.type ?? 'png'));
  }
  if (enabled) { zr!.on('rendered',refresh); refresh(); }
  return {
    whenReady, getDataURL, getStats:():ViewportStats=>({...stats}),
    refresh() { current = undefined; return whenReady(); },
    clearCache() { sprites.clear(); reset(); },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (enabled && !chart.isDisposed?.()) zr!.off('rendered',refresh);
      sprites.clear();
      pool.length = 0;
      reset();
    }
  };
}
