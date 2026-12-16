import type { EChartsOption, BarSeriesOption, LineSeriesOption, PieSeriesOption, ScatterSeriesOption } from 'echarts';
import type { Chart, LabelParams, LabelRenderer, LabelRule, LabelState, Result } from './index.js';
import type { Tile } from './bitmap.js';
import { createEngine, tileFor, tokenStyle, type Target } from './engine.js';

export interface HtmlLabelFields {
  renderMode?: 'html' | 'native';
  htmlFormatter?: LabelRenderer;
  htmlCache?: 'auto' | false;
  htmlKey?: LabelRule['key'];
  htmlVersion?: string | number;
  htmlWidth?: number;
  htmlHeight?: number;
  htmlPlaceholder?: 'native' | 'hidden' | 'previous';
}

type Supported = BarSeriesOption | LineSeriesOption | PieSeriesOption | ScatterSeriesOption;
type State = Exclude<LabelState,'normal'>;
type WithLabels<S> = S extends Supported ? S & {
  label?: S['label'] & HtmlLabelFields;
} & { [K in State]?: S[K] & {label?: HtmlLabelFields} } : S;
type Series = WithLabels<Exclude<NonNullable<EChartsOption['series']>,unknown[]>>;
export type HtmlEChartsOption = Omit<EChartsOption,'series'> & {series?:Series | Series[]};

/** A typed label usable inside a standard EChartsOption. */
export function htmlLabel<T extends NonNullable<Supported['label']> & HtmlLabelFields>(
  config:T & {htmlFormatter:LabelRenderer;renderMode?:'html'}
) {
  return {show:true,...config,renderMode:'html' as const};
}

// Narrow structural adapter for both full ECharts and echarts/core builds.
type Style = Record<string,any>;
interface Text {
  currentStates?:string[];
  clearStates(noAnimation:boolean):void;
  useStates(states:string[],noAnimation:boolean):void;
  style:Style;
  useStyle(style:Style):void;
  ensureState(name:string):{style?:Style};
}
interface Host {
  getTextContent?():Text|null;
  getSymbolPath?():Host;
}
interface Data {
  count():number;
  getItemGraphicEl(i:number):Host|undefined;
  getItemModel(i:number):{get(path:string[]):unknown};
  getDimension(dim:number):string;
  get(dim:string,i:number):unknown;
}
type Label = HtmlLabelFields & {show?:boolean;formatter?:unknown};
interface Model {
  subType:string;
  pipelineContext?:{large?:boolean;progressiveRender?:boolean};
  option:{label?:Label} & Partial<Record<State,{label?:Label}>>;
  getData():Data;
  getDataParams(i:number):Record<string,any>;
}
interface Api {
  getDom():HTMLElement;
  getZr():{painter:{getType():string};refreshImmediately():void};
  isDisposed():boolean;
  isSSR?():boolean;
  updateLabelLayout?():void;
}
interface Global { eachSeries(cb:(s:Model)=>void):void }
interface Registers {
  registerPostUpdate(cb:(model:Global,api:Api)=>void):void;
  registerUpdateLifecycle(name:'series:beforeupdate',cb:(model:Global,api:Api)=>void):void;
}
const states:State[] = ['emphasis','select','blur'];
const supported = new Set(['bar','line','scatter','pie']);
type Tiles = Partial<Record<LabelState,Tile>>;
interface Item {
  text:Text;
  data:Data;
  index:number;
  targets:Partial<Record<LabelState,Target>>;
  nativeStates:Set<State>;
  placeholder:Label['htmlPlaceholder'];
}
function textAt(data:Data,index:number) {
  const el = data.getItemGraphicEl(index);
  return el?.getTextContent?.() ?? el?.getSymbolPath?.()?.getTextContent?.();
}

function paramsFor(series:Model,data:Data,index:number):LabelParams {
  const p = series.getDataParams(index);
  const encoded:Record<string,unknown[]> = Object.create(null);
  for (const [key,dims] of Object.entries(p.encode ?? {})) {
    if (!Array.isArray(dims)) continue;
    encoded[key] = dims.map(dim=>{
      if (Array.isArray(p.value)) return p.value[dim];
      const name = data.getDimension(dim);
      if (p.value && typeof p.value==='object') return p.value[name];
      return data.get(name,index);
    });
  }
  return {...p,target:'series',seriesIndex:p.seriesIndex,componentIndex:p.seriesIndex,
    name:String(p.name ?? ''),dataIndex:p.dataIndex,data:p.data,value:p.value,
    state:'normal',dimensionNames:p.dimensionNames ?? [],encoded};
}

function collect(series:Model,items:Item[],targets:Target[]) {
  const option = series.option;
  const label = option.label!;
  const data = series.getData();
  for (let i=0;i<data.count();i++) {
    const text = textAt(data,i);
    if (!text || !data.getItemModel(i).get(['label','show'])) continue;
    const params = paramsFor(series,data,i);
    const item:Item = {text,data,index:i,targets:{},nativeStates:new Set(),placeholder:label.htmlPlaceholder};
    const add = (state:LabelState, config:Label, render:LabelRenderer) => {
      const rule:LabelRule = {
        render,states:state==='normal' ? undefined : {[state]:render},
        width:config.htmlWidth,height:config.htmlHeight,
        cache:config.htmlCache,key:config.htmlKey,version:config.htmlVersion
      };
      const target:Target = {params:state==='normal' ? params : {...params,state},rule,priority:0};
      item.targets[state] = target;
      targets.push(target);
    };
    add('normal',label,label.htmlFormatter!);
    for (const state of states) {
      const override = option[state]?.label;
      if (!override) continue;
      if (override.renderMode==='native' || override.show===false) item.nativeStates.add(state);
      else if (typeof override.htmlFormatter==='function') {
        add(state,{...label,...override},override.htmlFormatter);
      } else if (override.formatter!=null) item.nativeStates.add(state);
    }
    items.push(item);
  }
}

function decorated(style:Style, tile?:Tile):Style {
  if (!tile) return {...style,text:'',opacity:0};
  const {width,height} = tile;
  return {...style,text:'{ehlSnapshot| }',padding:0,borderWidth:0,backgroundColor:'transparent',
    width,height,lineHeight:height,rich:{ehlSnapshot:tokenStyle(tile)}};
}

// Work on the normal style even when the chart is currently selected/highlighted.
// Reapply active states without transitions so a later downplay restores the bitmap.
function edit(text:Text, update:()=>void) {
  const active = text.currentStates?.slice() ?? [];
  if (active.length) text.clearStates(true);
  try { update(); }
  finally { if (active.length) text.useStates(active,true); }
}

function patch(item:Item,tiles:Tiles,hidden=false) {
  const {text} = item;
  let original:Style;
  const old:Partial<Record<State,Style|undefined>> = {};
  edit(text,()=>{
    original = text.style;
    if (tiles.normal || hidden) text.useStyle(decorated(original,tiles.normal));
    for (const state of states) {
      const st = text.ensureState(state);
      old[state] = st.style;
      if (item.nativeStates.has(state) || (item.targets[state] && !tiles[state] && !hidden)) {
        // Explicit native state text must not inherit the bitmap dimensions.
        if (tiles.normal) st.style = {
          width:undefined,height:undefined,lineHeight:undefined,rich:undefined,
          ...original,...st.style
        };
        continue;
      }
      const tile = tiles[state] ?? tiles.normal;
      if (tile || hidden) st.style = decorated(st.style ?? {},tile);
    }
  });
  return () => edit(text,()=>{
    text.useStyle(original);
    for (const state of states) text.ensureState(state).style = old[state];
  });
}

interface Session {
  engine:ReturnType<typeof createEngine>;
  previous:WeakMap<Text,{tile:Tile;render:LabelRenderer;seriesId?:string}>;
  undo:Array<()=>void>;
  controller?:AbortController;
  ready?:Promise<Result>;
}
const sessions = new WeakMap<object,Session>();
function stop(session:Session) {
  session.controller?.abort();
  session.controller = undefined;
  for (const undo of session.undo.splice(0)) undo();
}
const native = (reason:Result['reason'],error?:unknown):Result =>
  ({mode:'native',rendered:0,reused:0,reason,...(error ? {error} : {})});
const cancelled = ():Result => ({mode:'cancelled',rendered:0,reused:0});

function update(model:Global,api:Api) {
  const zr = api.getZr();
  let session = sessions.get(zr);
  if (session) stop(session);
  const series:Model[] = [];
  model.eachSeries(s=>{
    if (s.pipelineContext?.large || s.pipelineContext?.progressiveRender) return;
    const label = s.option.label;
    if (supported.has(s.subType) && label?.renderMode==='html' && typeof label.htmlFormatter==='function') {
      series.push(s);
    }
  });
  if (!series.length || api.isSSR?.()) {
    sessions.delete(zr);
    return;
  }
  if (!session) {
    session = {engine:createEngine(api,{}),previous:new WeakMap(),undo:[]};
    sessions.set(zr,session);
  }
  const owner = session;
  const job = owner.controller = new AbortController();
  const items:Item[] = [];
  const stale = () => job.signal.aborted || api.isDisposed() || owner.controller!==job;
  // ECharts has no extension disposal event. Bound the lifetime of a pending
  // component/image wait even if its chart is disposed before the next render.
  const watchdog = setInterval(()=>{ if (api.isDisposed()) job.abort(); },50);
  const placeholders: Array<()=>void> = [];
  function restore() {
    for (const undo of placeholders.splice(0)) undo();
  }
  job.signal.addEventListener('abort',restore,{once:true});
  owner.ready = (async()=>{
    // Only collect synchronously. User formatters must run outside setOption.
    if (zr.painter.getType()!=='canvas') return native('unsupported');
    const batch = await owner.engine.render(()=>{
      const targets:Target[] = [];
      for (const s of series) collect(s,items,targets);
      for (const item of items) {
        if (item.placeholder==='hidden') placeholders.push(patch(item,{},true));
        if (item.placeholder==='previous') {
          const last = owner.previous.get(item.text);
          const {rule,params} = item.targets.normal!;
          if (last && last.render===rule.render && last.seriesId===params.seriesId) {
            placeholders.push(patch(item,{normal:last.tile}));
          }
        }
      }
      return targets;
    },job.signal);
    if (stale()) return cancelled();
    const hadPlaceholder = placeholders.length>0;
    restore();
    if (batch.result.mode!=='html') {
      owner.previous = new WeakMap();
      if (hadPlaceholder) zr.refreshImmediately();
      return batch.result;
    }
    for (const item of items) {
      if (textAt(item.data,item.index)!==item.text) continue;
      const tiles:Tiles = {};
      for (const state of Object.keys(item.targets) as LabelState[]) {
        const tile = tileFor(item.targets[state]!);
        if (tile) tiles[state] = tile;
      }
      owner.previous.delete(item.text);
      if (!Object.keys(tiles).length) continue;
      owner.undo.push(patch(item,tiles));
      if (tiles.normal) {
        const {rule,params} = item.targets.normal!;
        owner.previous.set(item.text,{tile:tiles.normal,render:rule.render,seriesId:params.seriesId});
      }
    }
    api.updateLabelLayout?.();
    if (!stale()) zr.refreshImmediately();
    return stale() ? cancelled() : batch.result;
  })().catch((error):Result=>{
    if (stale()) return cancelled();
    for (const undo of owner.undo.splice(0)) undo();
    return native('error',error);
  }).finally(()=>{
    clearInterval(watchdog);
    job.signal.removeEventListener('abort',restore);
    restore();
  });
}

/** Register before echarts.init. Nothing is attached to the chart prototype. */
export function install(registers:Registers) {
  registers.registerUpdateLifecycle('series:beforeupdate',(_model,api)=>{
    const session = sessions.get(api.getZr());
    if (session) stop(session);
  });
  registers.registerPostUpdate(update);
}

/** Wait across the next ECharts frame (including lazyUpdate) and superseding jobs. */
export async function whenHtmlLabelsReady(chart:Pick<Chart,'getDom'|'getZr'|'isDisposed'>):Promise<Result> {
  if (chart.isDisposed?.()) return cancelled();
  const zr = chart.getZr?.();
  if (!zr) return native('unsupported');
  const win = chart.getDom?.()?.ownerDocument?.defaultView;
  if (win?.requestAnimationFrame) {
    await new Promise<void>(resolve=>{
      const id = win.requestAnimationFrame(()=>{ clearTimeout(timer); resolve(); });
      const timer = setTimeout(()=>{ win.cancelAnimationFrame(id); resolve(); },100);
    });
  }
  for (;;) {
    if (chart.isDisposed?.()) return cancelled();
    const pending = sessions.get(zr)?.ready;
    if (!pending) return native('disabled');
    const result = await pending;
    if (chart.isDisposed?.()) return cancelled();
    if (sessions.get(zr)?.ready===pending) return result;
  }
}
