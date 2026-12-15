import type { Chart, LabelRule, Result } from './index.js';

type Option = Record<string,any>;
type Tick = {value:number};
type Scale = {getTicks():Tick[];getLabel(tick:Tick):string};
type AxisChart = Chart & {
  getModel?(): {getComponent(type:string,index:number):{axis?:{type:string;scale:Scale}}|undefined};
};
type AxisEvents = {on(name:string,cb:()=>void):void; off(name:string,cb:()=>void):void};
export interface AxisTicks {
  key:string;
  values:number[];
  format:(value:number)=>string;
}

// Read the scale only after ECharts resolves dataZoom, boundaryGap and nice intervals.
// Keep the version-sensitive adapter here. Missing axis methods leave native ticks alone.
function read(chart:AxisChart,rules:LabelRule[]) {
  const ticks:AxisTicks[] = [];
  const model = chart.getModel?.();
  if (!model) return ticks;
  for (const rule of rules) {
    const index = rule.componentIndex ?? 0;
    const axis = model.getComponent(rule.target!,index)?.axis;
    if (axis?.type !== 'value' || !axis.scale?.getTicks || !axis.scale.getLabel) continue;
    const scale = axis.scale;
    const values = scale.getTicks().map(tick=>tick.value).filter(Number.isFinite);
    ticks.push({key:rule.target+'/'+index,values,format:n=>scale.getLabel({value:n})});
  }
  return ticks;
}

export function numericRules(option:Option,rules:LabelRule[]) {
  return rules.filter(rule=>{
    const target = rule.target;
    if ((target!=='xAxis' && target!=='yAxis') || rule.ticks!=='auto') return false;
    const value = option[target];
    const model = Array.isArray(value) ? value[rule.componentIndex ?? 0] : value;
    return model && model.show!==false && model.axisLabel?.show!==false
      && (model.type==='value' || (!model.type && !model.data));
  });
}

// Commit only the changed axis labels. Replaying the series or the full dataZoom
// option here would reset the user's zoom window and transient selection.
export function axisPatch(option:Option,rules:LabelRule[]) {
  const patch:Option = {};
  for (const rule of rules) {
    const name = rule.target!;
    const index = rule.componentIndex ?? 0;
    const models = Array.isArray(option[name]) ? option[name] : [option[name]];
    patch[name] ??= models.map(()=>({}));
    const {id,axisLabel} = models[index];
    patch[name][index] = id == null ? {axisLabel} : {id,axisLabel};
  }
  return patch;
}

export function watchTicks(chart:Chart,rules:LabelRule[],
  draw:(ticks:AxisTicks[],signal:AbortSignal)=>Promise<Result>) {
  const zr = chart.getZr?.() as AxisEvents | undefined;
  let signature = '';
  let controller:AbortController | undefined;
  let pending:Promise<Result>|undefined;
  let stopped = false;
  function refresh() {
    if (stopped || chart.isDisposed?.()) return;
    let ticks: AxisTicks[];
    try { ticks = read(chart,rules); }
    catch { return; } // Missing or unsupported ECharts model: leave native labels intact.
    if (!ticks.length) return;
    const next = JSON.stringify(ticks.map(t=>[t.key,t.values]));
    if (next === signature) return pending;
    signature = next;
    controller?.abort();
    const job = controller = new AbortController();
    pending = draw(ticks,job.signal).catch((error):Result=>({
      mode:'native',rendered:0,reused:0,reason:'error',error
    }));
    return pending;
  }
  // Never call setOption in an ECharts render callback.
  let scheduled = false;
  function rendered() {
    if (!scheduled) {
      scheduled = true;
      void Promise.resolve().then(()=>{scheduled = false;refresh();});
    }
  }
  zr?.on?.('rendered',rendered);
  return {
    refresh,
    cancel() {
      controller?.abort();
    },
    stop() {
      stopped = true;
      controller?.abort();
      if (!chart.isDisposed?.()) zr?.off?.('rendered',rendered);
    }
  };
}
