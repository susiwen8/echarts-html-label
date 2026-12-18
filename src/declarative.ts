import { LiveLabels } from './live.js';
import type { EChartsOption } from 'echarts';
import { layoutSnapshots, type LayoutEntry } from './layout.js';
import { hosts, edgeHosts, type Host, componentHosts, paramsFor, type Api, type Global, type Model, type Style, type Text } from './hosts.js';
import type { Chart, Options, UpdateOptions, LabelParams, LabelRenderer, LabelRule, LabelState, Result } from './index.js';
import type { Tile } from './bitmap.js';
import { createEngine, tileFor, tokenStyle, type Target } from './engine.js';

export interface HtmlLabelFields {
  htmlMode?: LabelRule['htmlMode'];
  renderMode?: 'html' | 'native';
  htmlFormatter?: LabelRenderer;
  htmlFilter?: LabelRule['filter'];
  htmlVisible?: LabelRule['visible'];
  htmlLayout?: LabelRule['htmlLayout'];
  htmlPriority?: LabelRule['priority'];
  htmlCache?: 'auto' | false;
  htmlKey?: LabelRule['key'];
  htmlVersion?: string | number;
  htmlWidth?: number;
  htmlHeight?: number;
  htmlPlaceholder?: 'native' | 'hidden' | 'previous';
}

const labelTypes = ['bar','line','scatter','pie','graph','tree','sankey','heatmap',
  'funnel','sunburst','chord','lines','treemap','map','effectScatter','pictorialBar','radar'] as const;
type NativeSeries = Exclude<NonNullable<EChartsOption['series']>,unknown[]>;
type Supported = Extract<NativeSeries,{type?:typeof labelTypes[number]}>;
type Gauge = Extract<NativeSeries,{type?:'gauge'}>;
type State = Exclude<LabelState,'normal'>;
type EdgeLabels<S> = S extends {type?:'graph'|'sankey'} ? {edgeLabel?:HtmlLabelFields} : {};
type WithLabels<S> = S extends Gauge ? S & {title?:HtmlLabelFields;detail?:HtmlLabelFields}
  : S extends Supported ? S & EdgeLabels<S> & {label?:HtmlLabelFields}
    & (S extends {type?:'treemap'} ? {upperLabel?:HtmlLabelFields} : {})
    & { [K in State]?: EdgeLabels<S> & {label?:HtmlLabelFields}
      & (S extends {type?:'treemap'} ? {upperLabel?:HtmlLabelFields} : {}) }
  : S;
type Series = WithLabels<NativeSeries>;
export type HtmlEChartsOption = Omit<EChartsOption,'series'> & {
  series?:Series | Series[];
  htmlLabels?: Omit<Options,'afterLayout'> & {rules?:LabelRule[]};
};

/** A typed label usable inside a standard EChartsOption. */
export function htmlLabel<T extends NonNullable<Supported['label'] | Extract<Supported,{type?:'graph'|'sankey'}>['edgeLabel'] | Gauge['title'] | Gauge['detail']> & HtmlLabelFields>(
  config:T & {htmlFormatter:LabelRenderer;renderMode?:'html'}
) {
  return {show:true,...config,renderMode:'html' as const};
}

type Label = HtmlLabelFields & {show?:boolean;formatter?:unknown};
// Full and modular ECharts builds expose distinct nominal model types in 6.0.
interface Registers {
  registerPostUpdate(cb:(model:unknown,api:unknown)=>void):void;
  registerUpdateLifecycle(name:'series:beforeupdate',cb:(model:unknown,api:{getZr():object})=>void):void;
}
const states:State[] = ['emphasis','select','blur'];
const supported = new Set<string>(labelTypes);
type Tiles = Partial<Record<LabelState,Tile>>;
interface Item {
  text:Text;
  host?:Host;
  current:()=>boolean;
  targets:Partial<Record<LabelState,Target>>;
  nativeStates:Set<State>;
  placeholder:Label['htmlPlaceholder'];
}
function enabled(label?:Label):label is Label & {htmlFormatter:LabelRenderer} {
  return label?.renderMode==='html' && typeof label.htmlFormatter==='function';
}
function optedIn(series:Model) {
  const o = series.option;
  if (series.subType==='gauge') return enabled(o.title) || enabled(o.detail);
  return supported.has(series.subType) && (enabled(o.label)
    || ((series.subType==='graph' || series.subType==='sankey') && enabled(o.edgeLabel))
    || (series.subType==='treemap' && enabled(o.upperLabel)));
}

function slot(rule:LabelRule):Label {
  return {renderMode:'html',htmlMode:rule.htmlMode,htmlFormatter:rule.render,htmlWidth:rule.width,htmlHeight:rule.height,
    htmlCache:rule.cache,htmlKey:rule.key,htmlVersion:rule.version,htmlPlaceholder:rule.placeholder,
    htmlVisible:rule.visible,htmlFilter:rule.filter,htmlPriority:rule.priority,htmlLayout:rule.htmlLayout};
}

function addItem(items:Item[],targets:Target[],text:Text,current:()=>boolean,params:LabelParams,
  label:Label & {htmlFormatter:LabelRenderer},override:(state:State)=>Label|undefined,host?:Host) {
  const item:Item = {text,host,current,targets:{},nativeStates:new Set(),placeholder:label.htmlPlaceholder};
  const add = (state:LabelState, config:Label, render:LabelRenderer) => {
    const rule:LabelRule = {
      render,htmlMode:config.htmlMode,states:state==='normal' ? undefined : {[state]:render},
      width:config.htmlWidth,height:config.htmlHeight,filter:config.htmlFilter,
      visible:config.htmlVisible,priority:config.htmlPriority ?? config.htmlLayout?.priority,htmlLayout:config.htmlLayout,
      cache:config.htmlCache,key:config.htmlKey,version:config.htmlVersion
    };
    const target:Target = {text,params:state==='normal' ? params : {...params,state},rule,base:item.targets.normal};
    item.targets[state] = target;
    targets.push(target);
  };
  add('normal',label,label.htmlFormatter);
  for (const state of states) {
    const next = override(state);
    if (!next) continue;
    if (next.renderMode==='native' || next.show===false) item.nativeStates.add(state);
    else if (typeof next.htmlFormatter==='function') add(state,{...label,...next},next.htmlFormatter);
    else if (next.formatter!=null) item.nativeStates.add(state);
  }
  items.push(item);
}

function collect(series:Model,api:Api,items:Item[],targets:Target[],rules:LabelRule[]) {
  const option = series.option;
  const data = series.getData();
  const find = hosts(series,api,data);
  const seen = new Set<Text>();
  const matches = rules.filter(r=>(r.target ?? 'series')==='series' && (r.seriesIndex ?? 0)===(series.seriesIndex ?? 0));
  const edgeRule = matches.find(r=>r.labelRole==='edgeLabel');
  const edge = edgeRule ? slot(edgeRule) : option.edgeLabel;
  if (enabled(edge)) edgeHosts(series,(text,p,current,host)=>{
    if (seen.has(text)) return;
    seen.add(text);
    addItem(items,targets,text,current,p,edge,state=>{
      const render=edgeRule?.states?.[state];
      return render ? {htmlFormatter:render} : option[state]?.edgeLabel;
    },host);
  });
  if (enabled(edge) && !enabled(option.label) && matches.every(r=>r.labelRole==='edgeLabel')
    && (series.subType==='graph' || series.subType==='sankey')) return;
  for (let i=0;i<data.count();i++) {
    let row:LabelParams|undefined;
    find(i,(text,role,current,extra,host)=>{
      const rule = matches.find(r=>(r.labelRole ?? (series.subType==='gauge'?'detail':'label'))===role);
      const label = rule ? slot(rule) : option[role];
      if (!enabled(label) || seen.has(text) || !data.getItemModel(i).get([role,'show'])) return;
      seen.add(text);
      row ??= paramsFor(series,data,i);
      addItem(items,targets,text,current,{...row,labelRole:role,...extra},label,state=>{
        const render = rule?.states?.[state];
        return render ? {htmlFormatter:render} : option[state]?.[role];
      },host);
    });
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

type Engine = ReturnType<typeof createEngine>;
interface Binding {rules:LabelRule[];engine:Engine}
const controllers = new WeakMap<object,Binding>();
interface Session {
  live?:LiveLabels;
  signature:string;
  engine:ReturnType<typeof createEngine>;
  previous:WeakMap<Text,{tile:Tile;render:LabelRenderer;seriesId?:string}>;
  undo:Array<()=>void>;
  controller?:AbortController;
  ready?:Promise<Result>;
}
const sessions = new WeakMap<object,Session>();
function stop(session:Session) {
  session.live?.pause();
  session.controller?.abort();
  session.controller = undefined;
  for (const undo of session.undo.splice(0).reverse()) undo();
}
const native = (reason:Result['reason'],error?:unknown):Result =>
  ({mode:'native',rendered:0,reused:0,reason,...(error ? {error} : {})});
const cancelled = ():Result => ({mode:'cancelled',rendered:0,reused:0});

function update(model:Global,api:Api) {
  const zr = api.getZr();
  let session = sessions.get(zr);
  if (session) stop(session);
  const binding = controllers.get(zr);
  const config = model.option?.htmlLabels as HtmlEChartsOption['htmlLabels'];
  const {rules:declared=[],...options} = config ?? {};
  const rules = binding?.rules ?? (Array.isArray(declared) ? declared.filter(r=>r && typeof r.render==='function') : []);
  const components = rules.filter(r=>r?.target && r.target!=='series');
  const series:Model[] = [];
  model.eachSeries(s=>{
    if (s.pipelineContext?.large || s.pipelineContext?.progressiveRender) return;
    if (optedIn(s) || ((supported.has(s.subType) || s.subType==='gauge') && rules.some(rule=>
      (rule.target ?? 'series')==='series' && (rule.seriesIndex ?? 0)===(s.seriesIndex ?? 0)))) series.push(s);
  });
  if ((!series.length && !components.length) || api.isSSR?.()) {
    session?.live?.clear();
    sessions.delete(zr);
    return;
  }
  const signature = binding ? 'controller' : JSON.stringify([options.pixelRatio,options.maxLabels,
    options.maxUniqueLabels,options.maxCacheEntries,options.maxBytes,options.timeoutMs,options.waitForAssets,
    options.overflowStrategy,options.htmlMode,options.maxLiveLabels]);
  if (!session || session.signature!==signature || (binding && binding.engine!==session.engine)) {
    session?.live?.clear();
    try {
      session = {signature,engine:binding?.engine ?? createEngine(api,options,'declarative'),previous:new WeakMap(),undo:[]};
    } catch (error) {
      // Configuration errors must not break ECharts' own update.
      session = {signature:'invalid',engine:createEngine(api,{},'declarative'),previous:new WeakMap(),
        undo:[],ready:Promise.resolve(native('error',error))};
      sessions.set(zr,session);
      return;
    }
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
      const keys = new Set<string>();
      for (const rule of rules) {
        const target = rule.target ?? 'series';
        const index = target==='series' || target==='markLine' || target==='markPoint'
          ? rule.seriesIndex ?? 0 : rule.componentIndex ?? 0;
        const key = [target,index,target==='series' ? rule.labelRole ?? 'label' : ''].join('/');
        if (keys.has(key)) throw new TypeError('Duplicate rule for '+key);
        keys.add(key);
      }
      const targets:Target[] = [];
      for (const s of series) collect(s,api,items,targets,rules);
      for (const rule of components) {
        const target = rule.target!;
        const index = (target==='markPoint' || target==='markLine' ? rule.seriesIndex : rule.componentIndex) ?? 0;
        const label = slot(rule);
        if (!enabled(label)) continue;
        componentHosts(model,api,target,index,(text,params,current)=>{
          addItem(items,targets,text,current,params,label,state=>({htmlFormatter:rule.states?.[state]}));
        });
      }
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
    },job.signal,undefined,true,()=>owner.live ??= new LiveLabels(api));
    if (stale()) return cancelled();
    const hadPlaceholder = placeholders.length>0;
    restore();
    if (batch.result.mode!=='html') {
      owner.live?.clear();
      owner.previous = new WeakMap();
      if (hadPlaceholder) zr.refreshImmediately();
      return batch.result;
    }
    const entries:LayoutEntry[] = [];
    for (const item of items) {
      if (!item.current()) continue;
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
        entries.push({ componentIndex: params.componentIndex, dataIndex: params.dataIndex, text: item.text,host:item.host,point:params.labelRole!=='edgeLabel',
          graph:params.seriesType==='graph',options:rule.htmlLayout,priority:item.targets.normal!.priority ?? 0});
        owner.previous.set(item.text,{tile:tiles.normal,render:rule.render,seriesId:params.seriesId});
      }
    }
    api.updateLabelLayout?.();
    if (entries.some(e=>e.options?.avoidOverlap || e.options?.diagnostics)) {
      batch.result.layout = layoutSnapshots(entries,api,owner.undo,stale);
    }
    if (!stale()) {
      zr.refreshImmediately();
      owner.live?.commit(job.signal);
    }
    return stale() ? cancelled() : batch.result;
  })().catch((error):Result=>{
    if (stale()) return cancelled();
    for (const undo of owner.undo.splice(0).reverse()) undo();
    owner.live?.clear();
    return native('error',error);
  }).finally(()=>{
    clearInterval(watchdog);
    job.signal.removeEventListener('abort',restore);
    restore();
  });
}

// The controller supplies rules out of band, so callbacks never enter the chart option.
// When install is absent, a single explicit submission can still use resolved geometry.
export function layoutController(chart:Chart,engine:Engine) {
  const host = chart as Chart & Api & {getModel?():Global};
  let bound:object|undefined;
  const available = ()=>typeof host.getModel==='function' && !!chart.getZr?.();
  function cancel() {
    const session = bound && sessions.get(bound);
    if (session?.engine===engine) {
      session.controller?.abort();
      session.previous = new WeakMap();
    }
  }
  function release() {
    if (!bound) return;
    if (controllers.get(bound)?.engine!==engine) { bound=undefined; return; }
    const session = sessions.get(bound);
    if (session) stop(session);
    session?.live?.clear();
    sessions.delete(bound);
    controllers.delete(bound);
    bound = undefined;
  }
  async function ready() {
    while (bound) {
      const pending = sessions.get(bound)?.ready;
      if (!pending) return;
      const result = await pending;
      if (bound && sessions.get(bound)?.ready===pending) return result;
    }
  }
  async function submit(option:Style,rules:LabelRule[],opts?:UpdateOptions):Promise<Result> {
    const zr = bound = host.getZr();
    const previous = sessions.get(zr);
    if (previous) stop(previous);
    const last = previous?.ready;
    controllers.set(zr,{rules,engine});
    try {
      chart.setOption(option,opts?.lazyUpdate ? {...opts,lazyUpdate:false} : opts);
      if (sessions.get(zr)?.ready===last) update(host.getModel!(),host);
      return await ready() ?? native('disabled');
    } catch (error) {
      release();
      throw error;
    }
  }
  return {available,submit,ready,cancel,release};
}

/** Register before echarts.init. Nothing is attached to the chart prototype. */
export function install(registers:Registers) {
  registers.registerUpdateLifecycle('series:beforeupdate',(_model,api)=>{
    const session = sessions.get(api.getZr());
    if (session) stop(session);
  });
  registers.registerPostUpdate((model,api)=>update(model as Global,api as Api));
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
