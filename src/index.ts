/** Structural types let the same package work with echarts/core and full builds. */
export interface Chart {
  setOption(option: any, opts?: any): void;
  isDisposed?(): boolean;
  getDom?(): HTMLElement;
  getZr?(): { painter?: { getType?(): string } };
}
export interface UpdateOptions {
  notMerge?: boolean;
  replaceMerge?: string | string[];
  lazyUpdate?: boolean;
  silent?: boolean;
}
export interface LabelParams {
  readonly seriesIndex: number;
  readonly dataIndex: number;
  readonly name: string;
  readonly value: unknown;
  readonly data: unknown;
}
export interface LabelRule {
  /** Index in the supplied series array. Defaults to 0. */
  seriesIndex?: number;
  /** CSS pixels. Omit either dimension for intrinsic measurement. */
  width?: number;
  height?: number;
  /** Return a new detached element, plain text, or null to keep the native label. */
  render(params: LabelParams): HTMLElement | string | null;
  /** Opt-in. Include all inputs to the rendered appearance, including theme. */
  key?(params: LabelParams): string | number;
  filter?(params: LabelParams): boolean;
}
export interface Options {
  pixelRatio?: number;
  maxLabels?: number;
  maxCacheEntries?: number;
  /** Maximum estimated RGBA bytes per batch and, independently, per LRU cache. */
  maxBytes?: number;
  timeoutMs?: number;
}
export interface Result {
  mode: 'html' | 'native' | 'cancelled';
  rendered: number;
  reused: number;
  reason?: 'disabled' | 'unsupported' | 'limit' | 'empty' | 'timeout' | 'error';
  error?: unknown;
}
type Dict = Record<string, any>;
type DrawContext = CanvasRenderingContext2D & {
  drawElementImage(el: HTMLElement, x: number, y: number, w: number, h: number): void;
};
interface Tile {
  image: HTMLCanvasElement;
  width: number;
  height: number;
  bytes: number;
}
interface Pending {
  box: HTMLElement;
  key?: string;
  width: number;
  height: number;
  tile?: Tile;
}
interface Target {
  si: number;
  di: number;
  rule: LabelRule;
  params: LabelParams;
  source?: Pending | Tile;
}
class Limit extends Error {}
class Timeout extends Error {}
function positive(n: number, name: string, zero = false): number {
  if (!Number.isSafeInteger(n) || n < (zero ? 0 : 1)) throw new RangeError(name);
  return n;
}
function record(v: unknown): v is Dict {
  return v !== null && typeof v === 'object' && !Array.isArray(v) && !ArrayBuffer.isView(v);
}
function sources(option: Dict): Dict[] {
  return Array.isArray(option.series) ? option.series : option.series ? [option.series] : [];
}
function context(doc: Document) {
  const canvas = doc.createElement('canvas');
  canvas.setAttribute('content', 'drawable');
  if ((canvas as HTMLCanvasElement & {content?: string}).content !== 'drawable') return;
  const ctx = canvas.getContext('2d') as DrawContext | null;
  if (ctx && typeof ctx.drawElementImage === 'function') return { canvas, ctx };
}
export function supportsHtmlLabels(doc = globalThis.document): boolean {
  try { return !!doc && !!context(doc); } catch { return false; }
}
function collect(option: Dict, rules: LabelRule[], max: number) {
  const series = sources(option);
  const used = new Set<number>();
  const list: Target[] = [];
  for (const rule of rules) {
    const si = positive(rule.seriesIndex ?? 0, 'seriesIndex', true);
    if (used.has(si)) throw new TypeError('Duplicate rule for series ' + si);
    used.add(si);
    if (rule.width !== undefined) positive(rule.width, 'width');
    if (rule.height !== undefined) positive(rule.height, 'height');
    const s = series[si];
    if (!s || !Array.isArray(s.data)) continue;
    for (let di = 0; di < s.data.length; ++di) {
      const data = s.data[di];
      if (data == null || data === '-') continue;
      const item = record(data) ? data : undefined;
      if ((item?.label?.show ?? s.label?.show) === false) continue;
      const params = {seriesIndex:si, dataIndex:di, data, name:String(item?.name ?? ''),
        value:item ? item.value : data};
      if (rule.filter && !rule.filter(params)) continue;
      if (list.length >= max) throw new Limit('maxLabels');
      list.push({si,di,rule,params});
    }
  }
  return list;
}
function applyTiles(option: Dict, targets: Target[]): Dict {
  const series = sources(option).slice();
  const copied = new Set<number>();
  for (const {si,di,source} of targets) {
    if (!source) continue;
    const tile = 'image' in source ? source : source.tile!;
    if (!copied.has(si)) {
      series[si] = {...series[si], data:series[si].data.slice()};
      copied.add(si);
    }
    const data = series[si].data;
    const item = record(data[di]) ? data[di] : {value:data[di]};
    const {image,width,height} = tile;
    // Only override the label box. ECharts retains position, distance, rotation and layout.
    data[di] = {...item, label:{...item.label, show:true, formatter:'{htmlTile| }',
      padding:0, borderWidth:0, backgroundColor:'transparent', width, height, lineHeight:height,
      rich:{...item.label?.rich, htmlTile:{width,height,lineHeight:height,padding:0,
        backgroundColor:{image}}}}};
  }
  return {...option, series:Array.isArray(option.series) ? series : series[0]};
}

function paint(canvas: HTMLCanvasElement, signal: AbortSignal, ms: number, draw: () => void) {
  return new Promise<void>((resolve,reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      canvas.removeEventListener('paint', ready);
      signal.removeEventListener('abort', abort);
    };
    const abort = () => { cleanup(); reject(new Error('Cancelled')); };
    const ready = () => {
      cleanup();
      try { draw(); resolve(); } catch (error) { reject(error); }
    };
    const timer = setTimeout(() => { cleanup(); reject(new Timeout('paint timeout')); }, ms);
    canvas.addEventListener('paint', ready, {once:true});
    signal.addEventListener('abort', abort, {once:true});
    if (signal.aborted) abort();
  });
}

export function createHtmlLabels(chart: Chart, options: Options = {}) {
  const max = positive(options.maxLabels ?? 200, 'maxLabels', true);
  const entries = positive(options.maxCacheEntries ?? 128, 'maxCacheEntries', true);
  const budget = positive(options.maxBytes ?? 32 * 1024 * 1024, 'maxBytes');
  const timeout = positive(options.timeoutMs ?? 2500, 'timeoutMs');
  const ratio = options.pixelRatio ?? Math.min(3, globalThis.devicePixelRatio || 1);
  if (!Number.isFinite(ratio) || ratio <= 0 || ratio > 8) throw new RangeError('pixelRatio');
  let active: AbortController | undefined;
  let disposed = false;
  const lru = new Map<string,Tile>();
  let bytes = 0;
  function cache(key: string, tile: Tile) {
    if (!entries) return;
    bytes -= lru.get(key)?.bytes ?? 0;
    lru.delete(key);
    lru.set(key,tile);
    bytes += tile.bytes;
    while (lru.size > entries || bytes > budget) {
      const first = lru.keys().next().value!;
      bytes -= lru.get(first)!.bytes;
      lru.delete(first);
    }
  }
  function clearCache() {
    active?.abort();
    lru.clear();
    bytes = 0;
  }

  async function prepare(option: Dict, rules: LabelRule[], signal: AbortSignal) {
    const native = (reason: Result['reason']) => ({
      option, result:{mode:'native',rendered:0,reused:0,reason} as Result
    });
    if (!rules.length) return native('disabled');
    const doc = chart.getDom?.()?.ownerDocument ?? globalThis.document;
    const type = chart.getZr?.().painter?.getType?.();
    if (!doc?.body || (type && type !== 'canvas')) return native('unsupported');
    const support = context(doc);
    if (!support) return native('unsupported');
    const {canvas,ctx} = support;
    const targets = collect(option,rules,max);
    const queued = new Map<string,Pending>();
    const pending: Pending[] = [];
    const hits = new Set<Tile>();
    let total = 0;
    for (const target of targets) {
      const {rule,params,si} = target;
      let key: string | undefined;
      if (rule.key) {
        const id = rule.key(params);
        if (typeof id !== 'string' && !Number.isFinite(id)) throw new TypeError('Invalid cache key');
        key = JSON.stringify([si,rule.width,rule.height,id]);
        const hit = lru.get(key);
        if (hit) {
          cache(key,hit);
          hits.add(hit);
          target.source = hit;
          continue;
        }
        const existing = queued.get(key);
        if (existing) { target.source = existing; continue; }
      }
      const content = rule.render(params);
      if (content === null) continue;
      const box = doc.createElement('div');
      box.setAttribute('drawable','');
      box.style.cssText = 'position:absolute;top:0;left:0;display:grid;box-sizing:border-box;'
        + 'margin:0;padding:0;border:0;overflow:hidden;width:max-content;height:max-content';
      if (rule.width) box.style.width = rule.width + 'px';
      if (rule.height) box.style.height = rule.height + 'px';
      if (typeof content === 'string') box.textContent = content;
      else {
        if (content.nodeType !== 1 || content.parentNode || content.ownerDocument !== doc)
          throw new TypeError('Return a new detached element from the chart document');
        box.append(content);
      }
      const task: Pending = {box,key,width:rule.width ?? 0,height:rule.height ?? 0};
      pending.push(task);
      if (key !== undefined) queued.set(key,task);
      target.source = task;
    }
    const count = targets.filter(t => t.source).length;
    if (!count) return native('empty');
    for (const hit of hits) total += hit.bytes;
    if (pending.length) {
      canvas.setAttribute('aria-hidden','true');
      canvas.setAttribute('data-echarts-html-label','');
      canvas.setAttribute('inert','');
      canvas.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;opacity:0;'
        + 'width:1px;height:1px;display:block;margin:0;padding:0;border:0';
      canvas.append(...pending.map(p => p.box));
      doc.body.append(canvas);
      try {
        // One DOM write batch followed by one read batch. Never interleave draw and layout.
        let maxW = 0, maxH = 0;
        const sizes = pending.map(p => {
          if (!p.width || !p.height) {
            const rect = p.box.getBoundingClientRect();
            p.width ||= Math.ceil(rect.width);
            p.height ||= Math.ceil(rect.height);
          }
          const w = Math.ceil(p.width*ratio), h = Math.ceil(p.height*ratio);
          if (!w || !h) throw new Error('Empty HTML label');
          maxW = Math.max(w,maxW);
          maxH = Math.max(h,maxH);
          total += w*h*4;
          if (total > budget || maxW*maxH*4 > budget || Math.max(w,h)>8192)
            throw new Limit('Bitmap budget');
          return {w,h};
        });
        canvas.width = maxW;
        canvas.height = maxH;
        canvas.style.width = Math.ceil(maxW/ratio)+'px';
        canvas.style.height = Math.ceil(maxH/ratio)+'px';
        await paint(canvas, signal, timeout, () => {
          pending.forEach((p,i) => {
            const {w,h} = sizes[i];
            ctx.clearRect(0,0,w,h);
            ctx.drawElementImage(p.box,0,0,w,h);
            const image = doc.createElement('canvas');
            image.width = w;
            image.height = h;
            const copy = image.getContext('2d');
            if (!copy) throw new Error('Cannot create label bitmap');
            copy.drawImage(canvas,0,0,w,h,0,0,w,h);
            p.tile = {image,width:p.width,height:p.height,bytes:w*h*4};
          });
        });
        if (!signal.aborted) for (const p of pending) {
          if (p.key !== undefined) cache(p.key,p.tile!);
        }
      } finally {
        canvas.remove();
        canvas.width = 0;
        canvas.height = 0;
      }
    }
    return {option:applyTiles(option,targets),
      result:{mode:'html',rendered:pending.length,reused:count-pending.length} as Result};
  }

  async function setOption(option: object, rules: LabelRule | LabelRule[] = [],
    opts?: UpdateOptions): Promise<Result> {
    if (disposed || chart.isDisposed?.()) throw new Error('Disposed');
    active?.abort();
    const job = new AbortController();
    active = job;
    try {
      let prepared: {option: object; result: Result};
      try {
        prepared = await prepare(option,Array.isArray(rules) ? rules : [rules],job.signal);
      } catch (error) {
        prepared = {option,result:{mode:'native', rendered:0,reused:0,error,
          reason:error instanceof Limit ? 'limit' : error instanceof Timeout ? 'timeout' : 'error'}};
      }
      if (job.signal.aborted || disposed || chart.isDisposed?.())
        return {mode:'cancelled',rendered:0,reused:0};
      // ECharts errors belong to the caller. Do not retry a partially applied setOption.
      chart.setOption(prepared.option,opts);
      return prepared.result;
    } finally {
      if (active === job) active = undefined;
    }
  }
  return {
    setOption, clearCache,
    getCacheStats: () => ({entries:lru.size, bytes}),
    dispose() { disposed = true; clearCache(); }
  };
}
