import { axisPatch, numericRules, watchTicks, type AxisTicks } from './ticks.js';
import { createOverlay, makeSlot } from './overlay.js';

export interface LayoutOptions {
  /** Distances in CSS pixels. */
  gap?: number;
  padding?: number;
  maxShift?: number;
}
export interface ImageOptions {
  type?: 'png' | 'jpeg';
  pixelRatio?: number;
  backgroundColor?: string;
}

/** Structural types let the same package work with echarts/core and full builds. */
export interface Chart {
  setOption(option: any, opts?: any): void;
  isDisposed?(): boolean;
  renderToCanvas?(opts?: any): HTMLCanvasElement;
  getDataURL?(opts?: any): string;
  getDom?(): HTMLElement;
  getZr?(): { painter?: { getType?(): string } };
}
export interface UpdateOptions {
  notMerge?: boolean;
  replaceMerge?: string | string[];
  lazyUpdate?: boolean;
  silent?: boolean;
}
export type LabelTarget = 'series' | 'xAxis' | 'yAxis' | 'legend' | 'title' | 'subtext' | 'markPoint' | 'markLine';
export type LabelState = 'normal' | 'emphasis' | 'select' | 'blur';
export interface LabelParams {
  readonly target: LabelTarget;
  readonly componentIndex: number;
  /** -1 for axes, legend and title. */
  readonly seriesIndex: number;
  readonly dataIndex: number;
  readonly name: string;
  readonly value: unknown;
  readonly data: unknown;
  readonly state: LabelState;
  readonly dimensionNames: readonly string[];
  /** Values grouped by encode role, including x, y, itemName and tooltip. */
  readonly encoded: Readonly<Record<string, readonly unknown[]>>;
}
export type LabelRenderer = (params: LabelParams) => HTMLElement | string | null;
export interface LabelRule {
  target?: LabelTarget;
  /** Read numeric ticks from the chart after its initial layout and on zoom. */
  ticks?: 'auto';
  /** Keep an individual live subtree for pointer, keyboard and selection events. */
  interactive?: boolean;
  /** Opt into bounded, priority-based placement in chart coordinates. */
  layout?: boolean | LayoutOptions;
  /** Optional point in chart CSS pixels to reserve and connect to displaced cards. */
  anchor?(params:LabelParams): readonly [number,number] | null;
  componentIndex?: number;
  seriesIndex?: number;
  width?: number;
  height?: number;
  render: LabelRenderer;
  states?: Partial<Record<Exclude<LabelState, 'normal'>, LabelRenderer>>;
  /** Explicit keys allow identical items to share a bitmap. Include all external inputs. */
  key?(params: LabelParams): string | number;
  /** Invalidate a template on changes to dependencies outside the data. */
  version?: string | number;
  /** Use 'auto' with a stable, pure renderer to reuse unchanged rows without a key. */
  cache?: 'auto' | false;
  filter?(params: LabelParams): boolean;
  visible?(params: LabelParams): boolean;
  /** Higher scores are admitted first. Ties retain source order. */
  priority?(params: LabelParams): number;
}
export interface Options {
  pixelRatio?: number;
  maxLabels?: number;
  maxUniqueLabels?: number;
  maxCacheEntries?: number;
  maxBytes?: number;
  timeoutMs?: number;
  waitForAssets?: boolean;
  overflowStrategy?: 'partial' | 'priority' | 'fallback';
}
export interface LabelIssue {
  target: LabelTarget;
  componentIndex: number;
  seriesIndex: number;
  dataIndex: number;
  state: LabelState;
  reason: 'limit' | 'timeout' | 'error';
  error: unknown;
}
export interface Result {
  mode: 'html' | 'native' | 'cancelled';
  rendered: number;
  reused: number;
  reason?: 'disabled' | 'unsupported' | 'limit' | 'empty' | 'timeout' | 'error';
  error?: unknown;
  /** Only present for failed or over-budget templates. */
  issues?: LabelIssue[];
}
export type DataPatch = {seriesIndex: number; dataIndex: number; data: unknown}
  | {datasetIndex: number; dataIndex: number; data: unknown};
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
interface Task {
  box: HTMLElement;
  key?: string;
  width: number;
  height: number;
  tile?: Tile;
  failure?: Error;
}
interface Target {
  params: LabelParams;
  rule: LabelRule;
  priority: number;
  source?: Task | Tile;
  slot?: ReturnType<typeof makeSlot>;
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

function array<T>(v: T | T[] | undefined): T[] {
  return v == null ? [] : Array.isArray(v) ? v : [v];
}
function headerRows(rows: unknown[][], header: unknown): number {
  if (typeof header === 'number') return positive(header, 'sourceHeader', true);
  if (typeof header === 'boolean') return Number(header);
  const first = (rows[0] || []).slice(0,10).filter(v => v != null && v !== '-');
  return Number(first.length > 0 && first.every(v => typeof v === 'string'));
}
function dimNames(dims: any[]): string[] {
  return dims.map((v,i) => String(record(v) ? v.name ?? i : v ?? i));
}
function datasetIndex(option: Dict, s: Dict): number {
  return s.datasetId == null ? s.datasetIndex ?? 0
    : array<Dict>(option.dataset).findIndex(d => d.id === s.datasetId);
}
function axis(option: Dict, s: Dict, dir: 'x'|'y'): Dict {
  const field = dir + 'Axis';
  const axes = array<Dict>(option[field]);
  const id = s[field + 'Id'];
  return (id == null ? axes[s[field + 'Index'] ?? 0] : axes.find(a => a.id === id)) || {};
}

const cartesian = ['bar','line','scatter','effectScatter'];

function defaultEncode(option: Dict, si: number, index: number, ds: Dict, names: string[]) {
  const series = sources(option);
  const s = series[si];
  if (s.type === 'pie') {
    const name = names.indexOf('name');
    const value = names.indexOf('value');
    const itemName = name >= 0 ? name : 0;
    return {itemName, value:value >= 0 ? value : Number(names.length > 1 && itemName === 0)};
  }
  const cat = (model:Dict,dir:'x'|'y') => {
    const a = axis(option,model,dir);
    return a.type === 'category' || (a.type == null && !!a.data);
  };
  const layout = (model:Dict) => model.seriesLayoutBy ?? ds.seriesLayoutBy ?? 'column';
  const category = cat(s,'x') || cat(s,'y');
  const ordinal = series.slice(0,si).filter(prev => prev.data == null && !prev.encode
    && cartesian.includes(prev.type) && datasetIndex(option,prev) === index && layout(prev) === layout(s)
    && (cat(prev,'x') || cat(prev,'y')) === category).length;
  if (cat(s,'x')) return {x:0,y:ordinal+1,itemName:0,seriesName:ordinal+1};
  if (cat(s,'y')) return {x:ordinal+1,y:0,itemName:0,seriesName:ordinal+1};
  return {x:ordinal*2,y:ordinal*2+1,seriesName:[ordinal*2,ordinal*2+1]};
}

// Materialize only static sources. ECharts remains responsible for transforms and
// unsupported series. Keep the original rows available to the template.
function resolveSeries(option: Dict, si: number) {
  const series = sources(option);
  const s = series[si];
  if (!s) return;
  if (Array.isArray(s.data)) return {series:s, rows:s.data, names:dimNames(s.dimensions || [])};
  if (s.data != null || (!cartesian.includes(s.type) && s.type !== 'pie')) return;
  const index = datasetIndex(option,s);
  const ds = array<Dict>(option.dataset)[index];
  if (!ds || ds.transform || ds.fromDatasetIndex != null || ds.fromDatasetId != null) return;
  const byRow = (s.seriesLayoutBy ?? ds.seriesLayoutBy) === 'row';
  const source = ds.source;
  let rows: any[];
  let dims = s.dimensions ?? ds.dimensions;
  if (Array.isArray(source) && Array.isArray(source[0])) {
    const table = byRow ? source[0].map((_:unknown,i:number) => source.map(row => row[i])) : source;
    const offset = headerRows(table,s.sourceHeader ?? ds.sourceHeader);
    rows = table.slice(offset);
    dims ??= offset === 1 ? table[0] : table[0].map((_:unknown,i:number) => String(i));
  } else if (!byRow && Array.isArray(source) && record(source[0])) {
    rows = source;
    dims ??= Object.keys(source[0]);
  } else if (!byRow && record(source)) {
    const fields = Object.keys(source);
    if (!fields.length || !fields.every(k => Array.isArray(source[k]))) return;
    dims ??= fields;
    rows = source[fields[0]].map((_:unknown,i:number) =>
      Object.fromEntries(fields.map(k => [k,source[k][i]])));
  } else return;
  const names = dimNames(dims);
  const values = rows.map(row => Array.isArray(row) ? row : names.map(k => row[k]));
  const encode = s.encode ?? defaultEncode(option,si,index,ds,names);
  const data = values.map(value => ({value}));
  return {series:{...s, dimensions:dims, encode, data}, rows, names};
}

function parameters(s: Dict, names: string[], data: unknown, seriesIndex: number, dataIndex: number): LabelParams {
  const item = s.data[dataIndex];
  const value = record(item) ? item.value : item;
  const values = Array.isArray(value) ? value : [value];
  const encoded: Record<string, unknown[]> = Object.create(null);
  for (const role of Object.keys(s.encode || {})) {
    encoded[role] = array<string|number>(s.encode[role]).map(dim =>
      values[typeof dim === 'number' ? dim : names.indexOf(dim)]);
  }
  const name = (record(item) ? item.name : undefined) ?? encoded.itemName?.[0]
    ?? (typeof encoded.x?.[0] === 'string' ? encoded.x[0] : undefined)
    ?? (typeof encoded.y?.[0] === 'string' ? encoded.y[0] : undefined);
  return {target:'series',componentIndex:seriesIndex,seriesIndex,dataIndex,data,value,name:String(name ?? ''),state:'normal',dimensionNames:names,encoded};
}

function inViewport(option: Dict, s: Dict, p: LabelParams): boolean {
  if (array<Dict>(option.legend).some(l => l.selected?.[s.type === 'pie' ? p.name : s.name] === false)) return false;
  // Only prune points when explicit numeric bounds make the clipping unambiguous.
  if (s.clip === false || !['line','scatter','effectScatter'].includes(s.type)
      || s.stack || (s.coordinateSystem && s.coordinateSystem !== 'cartesian2d')) return true;
  for (const dir of ['x','y'] as const) {
    const a = axis(option,s,dir);
    if (a.type === 'category' || a.data || s.encode?.[dir] === -1) continue;
    const v = p.encoded[dir]?.[0] ?? (Array.isArray(p.value) ? p.value[dir === 'x' ? 0 : 1] : undefined);
    if (typeof v !== 'number') continue;
    if ((typeof a.min === 'number' && v < a.min) || (typeof a.max === 'number' && v > a.max)) return false;
  }
  return true;
}

type ComponentTarget = Exclude<LabelTarget,'series'|'markPoint'|'markLine'>;
function isComponent(target: LabelTarget): target is ComponentTarget {
  return target !== 'series' && target !== 'markPoint' && target !== 'markLine';
}

function legendNames(option: Dict) {
  const names = new Set<string>();
  for (const s of sources(option)) {
    if (s.type === 'pie' || s.type === 'funnel') {
      for (const item of array<Dict>(s.data)) if (item?.name) names.add(String(item.name));
    } else if (s.name) names.add(String(s.name));
  }
  return [...names];
}

// Collect only labels with a known identity before setOption. Numeric ticks and
// computed marker statistics belong to the subsequent ECharts layout pass.
function componentParams(option: Dict, target: Exclude<LabelTarget,'series'>, index: number, ticks?: AxisTicks): LabelParams[] {
  const component = isComponent(target);
  const model = component
    ? array<Dict>(option[target === 'subtext' ? 'title' : target])[index]
    : sources(option)[index]?.[target];
  if (!model || model.show === false) return [];
  const axis = target === 'xAxis' || target === 'yAxis';
  if (axis && (model.axisLabel?.show === false || (!ticks && model.type && model.type !== 'category'))) return [];
  const rows = ticks ? ticks.values : target === 'title' ? [model.text] : target === 'subtext' ? [model.subtext]
    : target === 'legend' ? model.data ?? legendNames(option) : model.data;
  const params: LabelParams[] = [];
  if (!Array.isArray(rows)) return params;
  const seen = new Set<string>();
  rows.forEach((data, dataIndex) => {
    if (data == null) return;
    const item = target === 'markLine' && Array.isArray(data) ? data[0] : data;
    if (item == null || (!component && (item.label?.show ?? model.label?.show) === false)) return;
    const value = component ? (record(item) ? (axis ? item.value : item.name) : item)
      : item.value ?? item.yAxis ?? item.xAxis ?? item.coord;
    const name = String(component ? value ?? '' : item.name ?? item.type ?? value ?? '');
    if (component && (!name || seen.has(name))) return;
    seen.add(name);
    params.push({target,componentIndex:index,seriesIndex:component ? -1 : index,dataIndex,data,
      value,name,state:'normal',dimensionNames:[],encoded:{}});
  });
  return params;
}

function collect(option: Dict, rules: LabelRule[], fail: (p:LabelParams,e:unknown)=>void, rank: boolean, ticks?: AxisTicks[]) {
  const series = sources(option).slice();
  const used = new Set<string>();
  const targets: Target[] = [];
  const materialized = new Set<number>();
  for (const rule of rules) {
    const target = rule.target ?? 'series';
    const si = isComponent(target) ? positive(rule.componentIndex ?? 0,'componentIndex',true)
      : positive(rule.seriesIndex ?? 0,'seriesIndex',true);
    const key = target + '/' + si;
    if (used.has(key)) throw new TypeError('Duplicate rule for ' + key);
    used.add(key);
    if (typeof rule.layout === 'object') {
      for (const [name,value] of Object.entries(rule.layout)) {
        if (!Number.isFinite(value) || value<0) throw new RangeError('layout.'+name);
      }
    }
    if (rule.width !== undefined) positive(rule.width, 'width');
    if (rule.height !== undefined) positive(rule.height, 'height');
    if (target !== 'series') {
      const axis = ticks?.find(t=>t.key===key);
      if (ticks && !axis) continue;
      for (const params of componentParams(option,target,si,axis)) {
        try {
          if (rule.visible?.(params) === false || rule.filter?.(params) === false) continue;
          const priority = rule.priority?.(params) ?? 0;
          if (!Number.isFinite(priority)) throw new TypeError('Invalid priority');
          targets.push({params,rule,priority});
        } catch (error) { fail(params,error); }
      }
      continue;
    }
    const resolved = resolveSeries(option,si);
    if (!resolved) continue;
    const {series:s, names, rows} = resolved;
    if (s !== series[si]) materialized.add(si);
    series[si] = s;
    for (let di=0;di<rows.length;di++) {
      const item = s.data[di];
      if (item == null || item === '-') continue;
      const params = parameters(s,names,rows[di],si,di);
      const show = item.label?.show ?? s.label?.show;
      try {
        if (!inViewport(option,s,params) || rule.visible?.(params) === false || rule.filter?.(params) === false)
          continue;
        const value = params.encoded.value?.[0] ?? params.encoded.y?.[0] ?? params.value;
        const priority = rule.priority?.(params) ?? (rank && typeof value === 'number' && Number.isFinite(value) ? value : 0);
        if (!Number.isFinite(priority)) throw new TypeError('Invalid priority');
        if (show !== false) targets.push({params,rule,priority});
        for (const state of ['emphasis','select','blur'] as const) {
          if (rule.states?.[state] && (item[state]?.label?.show ?? s[state]?.label?.show ?? show) !== false)
            targets.push({params:{...params,state},rule,priority});
        }
      } catch (error) { fail(params,error); }
    }
  }
  if (rank || rules.some(r => r.priority)) targets.sort((a,b) => b.priority-a.priority);
  return {series,targets,materialized};
}

function tileFor(target: Target) {
  if (target.slot) return {...target.slot.tile,image:target.slot.anchor};
  const source = target.source;
  return source && ('image' in source ? source : source.tile);
}

function tokenStyle({width,height,image}: Tile) {
  return {width,height,lineHeight:height,padding:0,backgroundColor:{image}};
}

interface ComponentPatch {
  target: ComponentTarget;
  index: number;
  keys: string[];
  original: unknown;
}

// Keep the real category and legend names intact for zoom, selection and events.
// ECharts deep-merges rich styles. Release stale canvases even on partial fallback.
function applyComponents(option: Dict, targets: Target[], previous: ComponentPatch[], ticks?: AxisTicks[]) {
  if (!previous.length && !targets.some(t => isComponent(t.params.target))) {
    return {next:option,patches:[]};
  }
  const groups = new Map<string,Target[]>();
  const patches: ComponentPatch[] = [];
  let next = option;
  for (const entry of targets) {
    const {target,componentIndex} = entry.params;
    if (!isComponent(target) || !tileFor(entry)) continue;
    const key = target + '/' + componentIndex;
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key)!.push(entry);
  }
  const prior = new Map(previous.map(p => [p.target + '/' + p.index,p]));
  for (const key of new Set([...groups.keys(),...prior.keys()])) {
    const entries = groups.get(key) ?? [];
    const old = prior.get(key);
    const target = (entries[0]?.params.target ?? old!.target) as ComponentTarget;
    const index = entries[0]?.params.componentIndex ?? old!.index;
    const component = target === 'subtext' ? 'title' : target;
    const models = array<Dict>(next[component]).slice();
    const model = models[index];
    if (!model) {
      if (old) patches.push(old);
      continue;
    }
    const axis = target === 'xAxis' || target === 'yAxis';
    const styleKey = axis ? 'axisLabel' : target === 'subtext' ? 'subtextStyle' : 'textStyle';
    const field = target === 'title' ? 'text' : target === 'subtext' ? 'subtext' : 'formatter';
    const style = model[styleKey] ?? {};
    const original = (axis ? style : model)[field];
    const rich = {...style.rich};
    const tokens = new Map<string,string>();
    const keys: string[] = [];
    for (const entry of entries) {
      let token = 'ehl_' + target + '_' + entry.params.dataIndex;
      while (Object.prototype.hasOwnProperty.call(rich,token)) token += '_';
      keys.push(token);
      rich[token] = tokenStyle(tileFor(entry)!);
      tokens.set(entry.params.name,'{' + token + '| }');
    }
    for (const token of old?.keys ?? []) {
      if (!(token in rich)) rich[token] = {backgroundColor:null};
    }
    let value = original ?? (field === 'formatter' ? null : old?.original ?? '');
    if (entries.length) {
      patches.push({target,index,keys,original});
      const numeric = ticks?.find(t=>t.key===key);
      value = field === 'formatter' ? function(this: unknown, name: unknown, ...args: unknown[]) {
        const text = String(name);
        const token = tokens.get(text);
        if (token) return token;
        if (typeof original === 'function') return original.call(this,name,...args);
        const fallback = numeric ? numeric.format(Number(name)) : text;
        return typeof original === 'string' ? original.replace(axis ? '{value}' : '{name}',fallback) : fallback;
      } : tokens.get(String(original));
    }
    const updated = {...style,rich};
    models[index] = axis ? {...model,axisLabel:{...updated,formatter:value}}
      : {...model,[field]:value,[styleKey]:updated};
    next = {...next,[component]:Array.isArray(next[component]) ? models : models[0]};
  }
  return {next,patches};
}

function applyTiles(option: Dict, series: Dict[], targets: Target[], materialized: Set<number>) {
  const copied = new Set<number>();
  const markers = new Set<string>();
  for (const target of targets) {
    const tile = tileFor(target);
    if (!tile || isComponent(target.params.target)) continue;
    const {seriesIndex:si,dataIndex:di,state,target:kind} = target.params;
    if (kind === 'markPoint' || kind === 'markLine') {
      const id = kind + '/' + si;
      const mark = series[si][kind];
      if (!markers.has(id)) {
        series[si] = {...series[si],[kind]:{...mark,data:mark.data.slice()}};
        markers.add(id);
      }
      const data = series[si][kind].data;
      const pair = Array.isArray(data[di]);
      const item = pair ? data[di][0] : data[di];
      const label = {...item.label,formatter:'{htmlTile| }',show:true,
        rich:{...item.label?.rich,htmlTile:tokenStyle(tile)}};
      const updated = {...item,label};
      data[di] = pair ? [updated,...data[di].slice(1)] : updated;
      continue;
    }
    if (!copied.has(si)) {
      series[si] = {...series[si], data:series[si].data.slice()};
      copied.add(si);
    }
    const data = series[si].data;
    const item = record(data[di]) ? data[di] : {value:data[di]};
    const base = state === 'normal' ? item : item[state] || {};
    const {width,height} = tile;
    const label = {...base.label,show:true,formatter:'{htmlTile| }',
      padding:0,borderWidth:0,backgroundColor:'transparent',width,height,lineHeight:height,
      rich:{...base.label?.rich,htmlTile:tokenStyle(tile)}};
    data[di] = state === 'normal' ? {...item,label} : {...item,[state]:{...base,label}};
  }
  if (!copied.size && !markers.size) return {datasets:new Set<number>(),option};
  const original = sources(option);
  // A materialized series stops consuming an auto-encode slot. Pin sibling
  // mappings explicitly so they do not silently shift to the preceding column.
  const datasets = new Set([...materialized].filter(i => copied.has(i)));
  const shared = new Set([...datasets].map(i => datasetIndex(option,original[i])));
  const next = original.map((s,i) => {
    if (copied.has(i)) return series[i];
    // A marker-only rule must not materialize its host dataset.
    if (markers.has('markPoint/' + i)) s = {...s,markPoint:series[i].markPoint};
    if (markers.has('markLine/' + i)) s = {...s,markLine:series[i].markLine};
    if (s.data != null || s.encode || !cartesian.includes(s.type)) return s;
    const index = datasetIndex(option,s);
    if (!shared.has(index)) return s;
    datasets.add(i);
    return {...s,encode:defaultEncode(option,i,index,array<Dict>(option.dataset)[index],[])};
  });
  return {datasets, option:{...option,series:Array.isArray(option.series) ? next : next[0]}};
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
    else {
      try { (canvas as HTMLCanvasElement & {requestPaint?():void}).requestPaint?.(); }
      catch (error) { cleanup(); reject(error); }
    }
  });
}


function asError(error: unknown) {
  return error instanceof Error ? error : new Error(String(error));
}
function reason(error: unknown): LabelIssue['reason'] {
  return error instanceof Limit ? 'limit' : error instanceof Timeout ? 'timeout' : 'error';
}

// One abort listener and timer per batch, even when there are hundreds of images.
async function waitForAssets(doc: Document, tasks: Task[], signal: AbortSignal, ms: number) {
  const waiting = new Set<Task>();
  const promises: Promise<void>[] = [];
  for (const task of tasks) {
    const images = Array.from(task.box.querySelectorAll?.('img') ?? []);
    if (!images.length) continue;
    waiting.add(task);
    promises.push(Promise.all(images.map(async img => {
      img.loading = 'eager';
      await img.decode();
    })).then(() => { waiting.delete(task); }, error => {
      if (waiting.delete(task)) task.failure = asError(error);
    }));
  }
  if (doc.fonts) {
    // Start font requests before reading FontFaceSet.ready, even for fixed boxes.
    void tasks[0].box.offsetWidth;
    if (doc.fonts.status === 'loading') {
      promises.push(doc.fonts.ready.then(() => {}));
    }
  }
  if (!promises.length) return;
  let timer: ReturnType<typeof setTimeout>;
  let stop: () => void;
  try {
    await Promise.race([Promise.all(promises), new Promise<void>((resolve,reject) => {
      stop = () => reject(new Error('Cancelled'));
      signal.addEventListener('abort',stop,{once:true});
      timer = setTimeout(() => {
        const error = new Timeout('Asset timeout');
        for (const task of waiting) task.failure = error;
        waiting.clear();
        if (doc.fonts?.status === 'loading') reject(error);
        else resolve();
      },ms);
      if (signal.aborted) stop();
    })]);
  } finally {
    clearTimeout(timer!);
    signal.removeEventListener('abort',stop!);
  }
}

function createTask(doc: Document, rule: LabelRule, content: HTMLElement|string, key?: string): Task {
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
  return {box,key,width:rule.width ?? 0,height:rule.height ?? 0};
}

async function rasterize(doc: Document, support: NonNullable<ReturnType<typeof context>>, tasks: Task[],
  order: Set<Task|Tile>, rejected: Set<Tile>,
  ratio: number, budget: number, timeout: number, wait: boolean, signal: AbortSignal) {
  const {canvas,ctx} = support;
  canvas.setAttribute('aria-hidden','true');
  canvas.setAttribute('data-echarts-html-label','');
  canvas.setAttribute('inert','');
  canvas.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;opacity:0;'
    + 'width:1px;height:1px;display:block;margin:0;padding:0;border:0';
  for (const task of tasks) canvas.append(task.box);
  doc.body.append(canvas);
  try {
    if (wait && (doc.fonts || tasks.some(t => t.box.querySelector?.('img')))) {
      await waitForAssets(doc,tasks,signal,timeout);
    }
    if (signal.aborted) return;
    const scratchBudget = budget;
    let maxW = 0, maxH = 0;
    const sizes: {task:Task; w:number; h:number}[] = [];
    // Respect priority across both cached and freshly measured bitmaps.
    for (const task of order) {
      if ('image' in task) {
        if (task.bytes > budget) rejected.add(task);
        else budget -= task.bytes;
        continue;
      }
      if (task.failure) continue;
      try {
        if (!task.width || !task.height) {
          const rect = task.box.getBoundingClientRect();
          task.width ||= Math.ceil(rect.width);
          task.height ||= Math.ceil(rect.height);
        }
        const w = Math.ceil(task.width*ratio), h = Math.ceil(task.height*ratio);
        if (!(w>0 && h>0)) throw new Error('Empty HTML label');
        const nextW = Math.max(w,maxW), nextH = Math.max(h,maxH);
        if (w*h*4 > budget || nextW*nextH*4 > scratchBudget
            || Math.max(w,h) > 8192) throw new Limit('Bitmap budget');
        maxW = nextW;
        maxH = nextH;
        budget -= w*h*4;
        sizes.push({task,w,h});
      } catch (error) { task.failure = asError(error); }
    }
    if (!sizes.length) return;
    canvas.width = maxW;
    canvas.height = maxH;
    canvas.style.width = Math.ceil(maxW/ratio)+'px';
    canvas.style.height = Math.ceil(maxH/ratio)+'px';
    await paint(canvas,signal,timeout,() => {
      for (const {task,w,h} of sizes) {
        try {
          ctx.clearRect(0,0,w,h);
          ctx.drawElementImage(task.box,0,0,w,h);
          const image = doc.createElement('canvas');
          image.width = w;
          image.height = h;
          const copy = image.getContext('2d');
          if (!copy) throw new Error('Cannot create label bitmap');
          copy.drawImage(canvas,0,0,w,h,0,0,w,h);
          task.tile = {image,width:task.width,height:task.height,bytes:w*h*4};
        } catch (error) { task.failure = asError(error); }
      }
    });
  } catch (error) {
    for (const task of tasks) task.failure ??= asError(error);
  } finally {
    canvas.remove();
    canvas.width = canvas.height = 0;
  }
}

// Copy just the modified arrays. Patches use row indices excluding the header.
function patchRows(base: Dict, patches: readonly DataPatch[]) {
  const option = {...base};
  const writers = new Map<string,(row:number,data:unknown)=>void>();
  for (const patch of patches) {
    const dataset = 'datasetIndex' in patch;
    const field = dataset ? 'dataset' : 'series';
    const index = positive(dataset ? patch.datasetIndex : patch.seriesIndex,field,true);
    const id = field + index;
    let write = writers.get(id);
    if (!write) {
      const group = array<Dict>(option[field]).slice();
      const model = group[index];
      if (!model || (dataset && model.transform)) throw new TypeError('Unknown or derived data source');
      group[index] = {...model};
      option[field] = Array.isArray(base[field]) ? group : group[0];
      write = createWriter(base,group[index],dataset,index);
      writers.set(id,write);
    }
    write(positive(patch.dataIndex,'dataIndex',true),patch.data);
  }
  return option;
}

function createWriter(base: Dict, model: Dict, dataset: boolean, index: number) {
  const key = dataset ? 'source' : 'data';
  const source = model[key];
  const consumers = dataset ? sources(base).filter(s=>s.data==null && datasetIndex(base,s)===index) : [];
  if (!consumers.length) consumers.push({});
  const layouts = consumers.map(s=>s.seriesLayoutBy ?? model.seriesLayoutBy ?? 'column');
  if (layouts.some(layout=>layout!==layouts[0])) throw new TypeError('Ambiguous seriesLayoutBy');
  const byRow = dataset && layouts[0] === 'row';
  if (dataset && record(source)) {
    const fields = Object.keys(source);
    if (!fields.length || !fields.every(k => Array.isArray(source[k]))) throw new TypeError('Invalid columns');
    const columns = model.source = Object.fromEntries(fields.map(k=>[k,source[k].slice()]));
    return (row:number,data:unknown) => {
      if (!record(data) || !fields.every(k=>Object.prototype.hasOwnProperty.call(data,k)))
        throw new TypeError('Provide a complete object row');
      if (fields.some(k=>row>=columns[k].length)) throw new RangeError('dataIndex');
      for (const k of fields) columns[k][row] = data[k];
    };
  }
  if (!Array.isArray(source)) throw new TypeError('Expected array data');
  let offset = 0;
  if (dataset && Array.isArray(source[0])) {
    const first = byRow ? source.map(col=>col[0]) : source[0];
    const offsets = consumers.map(s=>headerRows([first],s.sourceHeader ?? model.sourceHeader));
    offset = offsets[0];
    if (offsets.some(v=>v!==offset)) throw new TypeError('Ambiguous sourceHeader');
  }
  if (byRow) {
    const columns = model.source = source.map(col=>col.slice());
    return (row:number,data:unknown) => {
      if (!Array.isArray(data) || data.length!==columns.length) throw new TypeError('Provide a complete array row');
      if (columns.some(col=>row+offset>=col.length)) throw new RangeError('dataIndex');
      columns.forEach((col,i)=>{col[row+offset]=data[i];});
    };
  }
  const rows = model[key] = source.slice();
  return (row:number,data:unknown) => {
    if (row+offset>=rows.length) throw new RangeError('dataIndex');
    rows[row+offset] = data;
  };
}

// Automatic reuse is conservative. Non-JSON values are rendered afresh.
function fingerprint(value: unknown): string | undefined {
  try {
    return JSON.stringify(value,(_key,v) => {
      if (typeof v === 'function' || typeof v === 'symbol' || (typeof v === 'number' && !Number.isFinite(v))
          || (record(v) && Object.getPrototypeOf(v) !== Object.prototype && Object.getPrototypeOf(v) !== null))
        throw new Error('Not plain data');
      return v;
    });
  } catch { return undefined; }
}

export function createHtmlLabels(chart: Chart, options: Options = {}) {
  const overlay = createOverlay(chart);
  let generation = 0;
  const max = positive(options.maxLabels ?? 5000, 'maxLabels', true);
  const entries = positive(options.maxCacheEntries ?? 512, 'maxCacheEntries', true);
  const budget = positive(options.maxBytes ?? 32 * 1024 * 1024, 'maxBytes');
  const timeout = positive(options.timeoutMs ?? 2500, 'timeoutMs');
  let ratio = options.pixelRatio ?? Math.min(3, globalThis.devicePixelRatio || 1);
  if (!Number.isFinite(ratio) || ratio <= 0 || ratio > 8) throw new RangeError('pixelRatio');
  let active: AbortController | undefined;
  let latest: Promise<Result> | undefined;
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
    watcher?.cancel();
    staged = undefined;
    invalidate();
  }

  const unique = positive(options.maxUniqueLabels ?? 512,'maxUniqueLabels',true);
  const atomic = options.overflowStrategy === 'fallback';
  const renderIds = new WeakMap<LabelRenderer,number>();
  let nextId = 0;
  let last: {option:Dict; rules:LabelRule[]} | undefined;
  let staged: Dict | undefined;
  let previousComponents: ComponentPatch[] = [];
  let watcher: ReturnType<typeof watchTicks> | undefined;
  let previousDatasets = new Set<number>();
  let environment = '';
  let fontSet: FontFaceSet | undefined;
  function invalidate() {
    generation++;
    lru.clear();
    bytes = 0;
  }
  function checkEnvironment(doc: Document) {
    if (doc.fonts !== fontSet) {
      fontSet?.removeEventListener('loadingdone',invalidate);
      fontSet?.removeEventListener('loadingerror',invalidate);
      fontSet = doc.fonts;
      fontSet?.addEventListener('loadingdone',invalidate);
      fontSet?.addEventListener('loadingerror',invalidate);
      invalidate();
    }
    const win = doc.defaultView;
    ratio = options.pixelRatio ?? Math.min(3,win?.devicePixelRatio || 1);
    const signature = JSON.stringify([ratio,win?.innerWidth,win?.innerHeight,
      win?.matchMedia?.('(prefers-color-scheme: dark)').matches,
      ...[doc.documentElement,doc.body,chart.getDom?.()].map(el =>
        [el?.className,el?.lang,el?.dir,el?.getAttribute?.('style'),el?.getAttribute?.('data-theme')])]);
    if (signature !== environment) {
      invalidate();
      environment = signature;
    }
  }

  function cacheKey(rule: LabelRule, params: LabelParams, render: LabelRenderer) {
    if (rule.cache === false) return;
    const prefix = [params.target,params.componentIndex,params.state,rule.width,rule.height,rule.version];
    if (rule.key) {
      const id = rule.key(params);
      if (typeof id !== 'string' && !Number.isFinite(id)) throw new TypeError('Invalid cache key');
      return JSON.stringify([...prefix,'key',id]);
    }
    if (rule.cache !== 'auto') return;
    if (!renderIds.has(render)) renderIds.set(render,++nextId);
    return fingerprint([...prefix,'auto',renderIds.get(render),params]);
  }

  async function prepare(option: Dict, rules: LabelRule[], signal: AbortSignal, ticks?: AxisTicks[],
    reserved = {rows:0,bytes:0,rendered:0}) {
    const issues: LabelIssue[] = [];
    function fail(p:LabelParams,error:unknown) {
      const {target,componentIndex,seriesIndex,dataIndex,state} = p;
      issues.push({target,componentIndex,seriesIndex,dataIndex,state,reason:reason(error),error});
    }
    const native = (why: Result['reason']) => ({
      option, targets:[] as Target[], datasets:new Set<number>(), result:{mode:'native',rendered:0,reused:0,reason:why,
        ...(issues.length ? {issues,error:issues[0].error} : {})} as Result
    });
    if (!rules.length) return native('disabled');
    const doc = chart.getDom?.()?.ownerDocument ?? globalThis.document;
    const type = chart.getZr?.().painter?.getType?.();
    if (!doc?.body || (type && type !== 'canvas')) return native('unsupported');
    const support = context(doc);
    if (!support) return native('unsupported');
    checkEnvironment(doc);
    const {series,targets,materialized} = collect(option,rules,fail,options.overflowStrategy === 'priority',ticks);
    const live = new Set<Task>();
    const canMount = rules.some(r=>r.interactive || r.layout) && overlay.available();
    const queued = new Map<string,Task>();
    const pending: Task[] = [];
    const order = new Set<Task|Tile>();
    const rejected = new Set<Tile>();
    const admitted = new Set<string>();

    for (const target of targets) {
      const {rule,params} = target;
      if (signal.aborted) break;
      if (atomic && issues.length) return native(issues[0].reason);
      try {
        const row = params.target + '/' + params.componentIndex + '/' + params.dataIndex;
        if (admitted.size + reserved.rows >= max && !admitted.has(row)) throw new Limit('maxLabels');
        const render = params.state === 'normal' ? rule.render : rule.states![params.state]!;
        const mount = !!(rule.interactive || rule.layout);
        if (mount && !canMount) throw new Error('Live labels require a chart in a Canvas viewport');
        let key = cacheKey(rule,params,render);
        if (key !== undefined && mount) {
          // DOM listeners and focus are local to one label, even if explicit bitmap keys match.
          key = JSON.stringify([generation,row,key]);
          const slot = overlay.lookup(key);
          if (slot) {
            target.slot = slot;
            target.source = slot.tile;
            order.add(slot.tile);
            admitted.add(row);
            continue;
          }
        }
        if (key !== undefined && !mount) {
          const hit = lru.get(key);
          if (hit) {
            order.add(hit);
            cache(key,hit);
            admitted.add(row);
            target.source = hit;
            continue;
          }
          const existing = queued.get(key);
          if (existing) {
            admitted.add(row);
            target.source = existing;
            continue;
          }
        }
        if (pending.length + reserved.rendered >= unique) throw new Limit('maxUniqueLabels');
        const content = render(params);
        if (content === null) continue;
        const task = createTask(doc,rule,content,key);
        pending.push(task);
        order.add(task);
        if (mount) live.add(task);
        else if (key !== undefined) queued.set(key,task);
        admitted.add(row);
        target.source = task;
      } catch (error) { fail(params,error); }
    }
    if (atomic && issues.length) return native(issues[0].reason);
    if (!signal.aborted && pending.length) {
      await rasterize(doc,support,pending,order,rejected,ratio,budget-reserved.bytes,timeout,options.waitForAssets !== false,signal);
    }
    if (!pending.length) {
      let remaining = budget-reserved.bytes;
      for (const tile of order) if ('image' in tile) {
        if (tile.bytes > remaining) rejected.add(tile);
        else remaining -= tile.bytes;
      }
    }
    let count = 0;
    for (const target of targets) {
      const task = target.source;
      if (task && 'tile' in task && task.tile && live.has(task)) {
        target.slot = makeSlot(task.box,task.tile,task.key);
      }
      if (task && 'image' in task && rejected.has(task)) {
        target.slot = undefined;
        target.source = undefined;
        fail(target.params,new Limit('Bitmap budget'));
      }
      if (task && 'failure' in task && task.failure) fail(target.params,task.failure);
      if (tileFor(target)) count++;
    }
    if (!count || (atomic && issues.length)) return native(issues[0]?.reason ?? 'empty');
    let rendered = 0;
    if (!signal.aborted) for (const task of pending) {
      if (!task.tile) continue;
      rendered++;
      if (!live.has(task) && task.key !== undefined) cache(task.key,task.tile);
    }
    const {option:applied,datasets} = applyTiles(option,series,targets,materialized);
    const result: Result = {mode:'html',rendered,reused:count-rendered};
    if (issues.length) result.issues = issues;
    return {option:applied,targets,datasets,result};
  }

  function submit(option: object, rules: LabelRule | LabelRule[], opts?: UpdateOptions) {
    const task = runSubmit(option,rules,opts);
    latest = task;
    const release = () => { if (latest === task) latest = undefined; };
    task.then(release,release);
    return task;
  }

  async function runSubmit(option: object, rules: LabelRule | LabelRule[], opts?: UpdateOptions): Promise<Result> {
    if (disposed || chart.isDisposed?.()) throw new Error('Disposed');
    active?.abort();
    watcher?.stop();
    watcher = undefined;
    const job = new AbortController();
    active = job;
    try {
      const list = Array.isArray(rules) ? rules : [rules];
      let prepared: {option:Dict; targets:Target[]; datasets:Set<number>; result:Result};
      try {
        prepared = await prepare(option,list,job.signal);
      } catch (error) {
        prepared = {option,targets:[],datasets:new Set(),result:{mode:'native',rendered:0,reused:0,error,reason:reason(error)}};
      }
      if (job.signal.aborted || disposed || chart.isDisposed?.())
        return {mode:'cancelled',rendered:0,reused:0};
      let {next,patches} = applyComponents(prepared.option,prepared.targets,opts?.notMerge ? [] : previousComponents);
      if (!opts?.notMerge && previousDatasets.size && next.series) {
        // Clear the generated series.data on merge when switching back to dataset.
        const series = sources(next).map((s,i) => previousDatasets.has(i)
          ? {data:null,dimensions:null,encode:null,...s} : s);
        next = {...next,series:Array.isArray(next.series) ? series : series[0]};
      }
      // A failed chart commit must not become the base of later patches.
      const axes = numericRules(option,list);
      const watch = axes.length && (prepared.result.mode==='html' || prepared.result.reason==='empty');
      const needsGeometry = watch || prepared.targets.some(t => !!t.slot);
      chart.setOption(next,needsGeometry && opts?.lazyUpdate ? {...opts,lazyUpdate:false} : opts);
      const liveItems = (targets:Target[]) => targets.filter(t=>t.slot).map(t=>
        ({...t.slot!,rule:t.rule,priority:t.priority,params:t.params}));
      const slots = liveItems(prepared.targets);
      overlay.commit(slots);
      last = {option,rules:list};
      previousDatasets = prepared.datasets;
      previousComponents = patches;
      if (watch) {
        const tiles = new Set<Tile>();
        const rows = new Set<string>();
        for (const t of prepared.targets) {
          const tile = tileFor(t);
          if (!tile) continue;
          tiles.add(t.slot?.tile ?? tile);
          rows.add([t.params.target,t.params.componentIndex,t.params.dataIndex].join('/'));
        }
        const reserved = {rows:rows.size,rendered:prepared.result.rendered,
          bytes:[...tiles].reduce((sum,t)=>sum+t.bytes,0)};
        let tickPatches:ComponentPatch[] = [];
        watcher = watchTicks(chart,axes,async (ticks,signal) => {
          const batch = await prepare(option,axes,signal,ticks,reserved);
          if (signal.aborted || chart.isDisposed?.() || disposed) {
            return {mode:'cancelled',rendered:0,reused:0};
          }
          const update = applyComponents(option,batch.targets,tickPatches,ticks);
          if (tickPatches.length || update.patches.length) {
            chart.setOption(axisPatch(update.next,axes),{silent:true});
            overlay.commit([...slots,...liveItems(batch.targets)]);
          }
          tickPatches = update.patches;
          previousComponents = [...patches,...tickPatches];
          return batch.result;
        });
        const axis = await watcher.refresh();
        if (job.signal.aborted || disposed || chart.isDisposed?.()) return {mode:'cancelled',rendered:0,reused:0};
        if (axis) {
          const base = prepared.result;
          if (base.mode==='native') return axis;
          base.rendered += axis.rendered;
          base.reused += axis.reused;
          if (axis.issues) base.issues = [...base.issues ?? [],...axis.issues];
        }
      }
      return prepared.result;
    } finally {
      if (active === job) active = undefined;
    }
  }

  function setOption(option: object, rules: LabelRule | LabelRule[] = [], opts?: UpdateOptions) {
    staged = undefined;
    return submit(option,rules,opts);
  }

  async function updateData(patches: readonly DataPatch[], opts?: UpdateOptions) {
    if (disposed) throw new Error('Disposed');
    if (!last) throw new Error('Call setOption before updateData');
    // Coalesce consecutive patches, including updates delivered before the first paint.
    const next = patchRows(staged ?? last.option,patches);
    staged = next;
    try { return await submit(next,last.rules,opts); }
    finally { if (staged === next) staged = undefined; }
  }

  return {
    setOption, updateData, clearCache,
    async whenReady(): Promise<void> {
      if (disposed || chart.isDisposed?.()) throw new Error('Disposed');
      // A superseding update or zoom can replace the promise while we await it.
      for (;;) {
        if (latest) {
          await latest;
          continue;
        }
        const current = watcher;
        const pending = current?.refresh();
        await pending;
        if (!latest && current === watcher && pending === current?.refresh()) return;
      }
    },
    getDataURL(opts?: ImageOptions): string {
      if (disposed) throw new Error('Disposed');
      return overlay.getDataURL(opts);
    },
    getCacheStats: () => ({entries:lru.size, bytes}),
    dispose() {
      disposed = true;
      watcher?.stop();
      watcher = undefined;
      overlay.dispose();
      last = undefined;
      previousComponents = [];
      fontSet?.removeEventListener('loadingdone',invalidate);
      fontSet?.removeEventListener('loadingerror',invalidate);
      clearCache();
    }
  };
}
