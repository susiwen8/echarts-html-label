import type { EChartsOption } from 'echarts';
import { createHtmlLabels, htmlLabel, install, supportsHtmlLabels, whenHtmlLabelsReady } from 'echarts-html-label';
import { renderers } from './labels';

declare const echarts: typeof import('echarts');
const el = (id: string) => document.getElementById(id)!;
echarts.use(install);
const chart = echarts.init(el('chart'), null, {renderer:'canvas',devicePixelRatio:3});
const labels = createHtmlLabels(chart, {pixelRatio: 3});
const supported = supportsHtmlLabels();
const colors = {vue:'#12a178', react:'#168ac7', svelte:'#ee692e'};
const data = [721, 582, 933, 667, 815];
const cities = ['杭州','上海','广州','成都','深圳'];
let revision = 0;
let declarative = true;

function active() {
  const name = location.hash.slice(1);
  return name === 'svelte' || name === 'react' ? name : 'vue';
}

const mode = el('htmlMode') as HTMLSelectElement;
mode.onchange=()=>void update();
async function update(edit = false) {
  const save = el('save') as HTMLButtonElement;
  save.disabled = true;
  const htmlMode = mode.value as import('echarts-html-label').HtmlMode;
  const job = ++revision;
  const framework = active();
  const color = colors[framework];
  const narrow = chart.getWidth() < 610;
  const city = {type:'category', data:cities} as const;
  const value = {type:'value', min:0, max:1000} as const;
  const native = {show:true, position:narrow ? 'right' as const : 'top' as const, formatter:'{c}'};
  const option: EChartsOption = {
    animation: edit && !matchMedia('(prefers-reduced-motion: reduce)').matches,
    animationDuration: 0, animationDurationUpdate: 520, animationEasingUpdate: 'cubicInOut' as const,
    grid: {left:52, top:48, bottom:44, right:narrow ? 86 : 30},
    xAxis: narrow ? value : city,
    yAxis: narrow ? city : value,
    series: [{
      id:'cities', type:'bar', data:data.slice(), barMaxWidth:46,
      itemStyle:{color, borderRadius:5},
      label: declarative ? htmlLabel({
        ...native,
        htmlMode, htmlFormatter: renderers[framework],
        htmlCache: 'auto',
        htmlPlaceholder: edit ? 'previous' : 'hidden'
      }) : native
    }]
  };
  for (const link of document.querySelectorAll<HTMLAnchorElement>('#frameworks a')) {
    if (link.hash === '#'+framework) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  el('stats').textContent = '';
  el('status').textContent = '正在绘制…';
  el('status').dataset.mode='pending';
  const start = performance.now();
  let result;
  if (declarative) {
    chart.setOption(option, {notMerge:!edit});
    result = await whenHtmlLabelsReady(chart);
  } else {
    result = await labels.setOption(option, {
      htmlMode, render: renderers[framework], cache:'auto'
    }, {notMerge:!edit});
  }
  while (edit && job === revision && !chart.getZr().animation.isFinished()) {
    await new Promise(requestAnimationFrame);
  }
  if (job !== revision) return;
  save.disabled = false;
  el('status').dataset.mode = result.mode;
  el('status').textContent = result.mode === 'html' ? 'HTML-in-Canvas' : '原生标签';
  el('stats').textContent = (result.live ? 'Live DOM '+result.live+' · ' : '')+'新绘制 '+result.rendered+' · 复用 '+result.reused
    +' · '+(performance.now()-start).toFixed(1)+' ms';
  el('notice').textContent = !supported ? '此浏览器不支持 HTML-in-Canvas，图表保留原生数值标签，组件未挂载。'
    : result.issues?.length ? '有 '+result.issues.length+' 个标签生成失败，已保留原生标签。' : '';
}

for (const id of ['declarative','imperative']) {
  el(id).onclick = () => {
    if (declarative === (id==='declarative')) return;
    labels.clearCache();
    declarative = id==='declarative';
    el('declarative').setAttribute('aria-pressed',String(declarative));
    el('imperative').setAttribute('aria-pressed',String(!declarative));
    el('method').textContent = declarative ? 'chart.setOption' : 'labels.setOption';
    void update();
  };
}
el('again').onclick = () => { void update(); };
el('change').onclick = () => { data[0] = data[0]===721 ? 854 : 721; void update(true); };
el('save').onclick = async () => {
  if (declarative) await whenHtmlLabelsReady(chart);
  else await labels.whenReady();
  const a = document.createElement('a');
  a.href = chart.getDataURL({pixelRatio:3,backgroundColor:'#fff'});
  a.download = active()+'-labels.png';
  a.click();
};
window.addEventListener('resize',()=>{ chart.resize(); void update(); });
window.addEventListener('hashchange',()=>{ void update(); });
void update();
