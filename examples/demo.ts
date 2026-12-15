// index.html loads both libraries as browser globals.
declare const echarts: typeof import('echarts');
declare const EChartsHtmlLabel: typeof import('echarts-html-label');
type EChartsOption = import('echarts').EChartsOption;
type LabelRenderer = import('echarts-html-label').LabelRenderer;
type LabelRule = import('echarts-html-label').LabelRule;

const $ = (id: string) => document.getElementById(id)!;
const button = (id: string) => document.querySelector<HTMLButtonElement>('#' + id)!;
const chart = echarts.init($('chart'), null, { renderer: 'canvas', devicePixelRatio: 2 });
const { createHtmlLabels, supportsHtmlLabels } = EChartsHtmlLabel;
const labels = createHtmlLabels(chart, { pixelRatio: 3 });
const supported = supportsHtmlLabels();
const examples = {
  bar: ['各渠道新增用户', '单位为人', '悬停或点击柱子查看标签状态。更新首项时，只重绘该项的四种状态。'],
  pie: ['新增用户来源', '占比', '每个标签显示渠道和用户占比，连接线与避让由 ECharts 计算。'],
  scatter: ['渠道转化表现', '访问量 × 转化率', '横轴为访问人数，纵轴为转化率。气泡大小表示新增人数。']
};
type ChartType = keyof typeof examples;

interface Channel {
  name: string;
  users: number;
  visits: number;
  rate: number;
  color: string;
  change: string;
  down: boolean;
  percent: string;
}

const channels = ['自然搜索', '内容推荐', '好友邀请', '社交平台', '直接访问'];
const colors = ['#5955ed', '#08a797', '#9360e8', '#ee9240', '#4286ec'];
const visits = [16500, 9500, 13000, 6000, 20000];
const batches: [users: number, delta: number][][] = [
  [[834, 12], [658, -6], [920, 18], [474, 7], [552, -4]],
  [[654, -8], [844, 21], [777, -3], [592, 15], [935, 22]]
];
let batch = 0;
let changeFirst = false;
let html = supported;
let revision = 0;
let compact = chart.getWidth() < 720;

function tile(type: ChartType, item: Omit<Channel, 'rate' | 'visits' | 'percent'> & { percent?: string }): HTMLElement {
  const root = document.createElement('div');
  root.className = 'tile ' + type;
  root.style.setProperty('--color', item.color);
  function append(parent: HTMLElement, tag: string, text: string | number) {
    const el = document.createElement(tag);
    el.textContent = String(text);
    parent.append(el);
    return el;
  }
  if (type === 'bar') {
    const row = append(root, 'div', '');
    row.className = 'row';
    append(row, 'b', item.users);
    const chip = append(row, 'em', item.change);
    if (item.down) chip.className = 'negative';
    append(root, 'i', '').style.setProperty('--progress', item.users / 10 + '%');
  } else {
    append(root, 'span', item.name);
    append(root, 'b', item.percent ?? '');
  }
  return root;
}

function nativeLabel(type: ChartType, item: Channel, index: number) {
  const bar = type === 'bar';
  let position: 'right' | 'top' | 'bottom' | undefined;
  if (type !== 'pie') position = bar && compact ? 'right' : 'top';
  // Stagger nearby bubbles on narrow charts.
  if (compact && type === 'scatter' && (index === 4 || index === (batch ? 3 : 1))) {
    position = 'bottom';
  }
  return {
    show: true, position,
    distance: 9, backgroundColor: '#f2f4fa', borderRadius: 7, padding: [5, 8],
    formatter: bar
      ? '{value|' + item.users + '}  {change|' + item.change + '}'
      : item.name + '\n{value|' + item.percent + '}',
    color: '#42506c', lineHeight: 18,
    rich: {
      value: { fontSize: bar ? 17 : 14, color: bar ? '#17213e' : item.color, fontWeight: 700 },
      change: { fontSize: 12, color: item.down ? '#be4050' : '#007858' }
    }
  };
}

function makeChannels(type: ChartType): Channel[] {
  const rows = batches[batch].slice();
  if (type === 'bar' && changeFirst) rows[0] = [712, 6];
  const total = rows.reduce((sum, [users]) => sum + users, 0);
  return rows.map(([users, delta], i) => {
    const color = colors[i];
    const rate = 100 * users / visits[i];
    return {
      name: channels[i], color, users, down: delta < 0,
      change: (delta > 0 ? '+' : '') + delta + '%',
      visits: visits[i], rate,
      percent: (type === 'pie' ? 100 * users / total : rate).toFixed(1) + '%',
    };
  });
}

function row(item: Channel) {
  return [item.name, item.users, item.change, item.color];
}

const barTile: LabelRenderer = ({ data, state }) => {
  const [name, users, change, color] = data as [string, number, string, string];
  const el = tile('bar', { name, users, change, color, down: change.startsWith('-') });
  el.classList.add(state);
  return el;
};

function makeOption(type: ChartType, items: Channel[]): EChartsOption {
  const data = items.map((item, index) => ({
    name: item.name,
    value: item.users,
    label: nativeLabel(type, item, index),
    itemStyle: { color: item.color }
  }));
  const option: EChartsOption = { animation: false, backgroundColor: '#fff' };
  const valueAxis = {
    type: 'value' as const, axisLabel: { color: '#6c7690', margin: 12 },
    splitLine: { lineStyle: { color: '#e4e8f2', type: 'dashed' as const } }
  };
  if (type === 'bar') {
    // 柱状图配置
    const categories = {
      type: 'category' as const, data: channels, inverse: compact,
      axisTick: { show: false }, axisLine: { show: false },
      axisLabel: { margin: 12, color: '#45516b', fontSize: 13 }
    };
    const amounts = { ...valueAxis, max: 1000, interval: compact ? 500 : 250 };
    option.grid = {
      outerBoundsMode: 'none', left: compact ? 82 : 76, right: compact ? 130 : 22,
      top: compact ? 12 : 64, bottom: 46
    };
    option.xAxis = compact ? amounts : categories;
    option.yAxis = compact ? categories : amounts;
    option.dataset = {
      dimensions: ['channel', 'users', 'change', 'color'], sourceHeader: false, source: items.map(row)
    };
    option.series = [{
      type: 'bar', barWidth: '42%', barMaxWidth: compact ? 26 : 76,
      encode: { itemName: 'channel', x: compact ? 'users' : 'channel', y: compact ? 'channel' : 'users' },
      selectedMode: 'single', emphasis: { focus: 'self' },
      label: {
        ...nativeLabel(type, items[0], 0),
        formatter: params => {
          const [, users, change] = params.value as [string, number, string];
          return '{value|' + users + '}  {' + (change.startsWith('-') ? 'down' : 'up') + '|' + change + '}';
        },
        rich: {
          value: { fontSize: 17, color: '#17213e', fontWeight: 700 },
          up: { fontSize: 12, color: '#007858' }, down: { fontSize: 12, color: '#be4050' }
        }
      },
      itemStyle: {
        borderRadius: compact ? [0, 7, 7, 0] : [9, 9, 0, 0],
        color: params => {
          const color = colors[params.dataIndex];
          return new echarts.graphic.LinearGradient(0, 0, compact ? 1 : 0, compact ? 0 : 1, [
            { offset: 0, color: compact ? color + '99' : color },
            { offset: 1, color: compact ? color : color + '99' }
          ]);
        }
      }
    }];
  } else if (type === 'pie') {
    // 环形图配置
    const radius = Math.max(42, Math.min(chart.getHeight() * .39, chart.getWidth() / 2 - 100));
    const total = items.reduce((sum, item) => sum + item.users, 0);
    option.series = [{
      type: 'pie', data, radius: [radius * .66, radius],
      label: { position: 'outside' },
      itemStyle: { borderWidth: 3, borderColor: '#fff', borderRadius: 6 },
      labelLine: { length: compact ? 9 : 22, length2: compact ? 6 : 24 }
    }];
    option.title = {
      left: 'center', top: 'middle', text: total.toLocaleString('en-US'),
      textStyle: { fontSize: radius < 92 ? 16 : 28, color: '#181f39' }
    };
  } else {
    // 散点图配置
    option.grid = { outerBoundsMode: 'none', left: 48, right: 32, top: compact ? 68 : 88, bottom: 46 };
    option.xAxis = { ...valueAxis, min: 5000, max: 21000, interval: compact ? 4000 : 2000,
      axisLabel: { ...valueAxis.axisLabel, formatter: (v: number) => v / 1000 + 'k' } };
    option.yAxis = { ...valueAxis, max: 10, interval: 2,
      axisLabel: { ...valueAxis.axisLabel, formatter: '{value}%' } };
    option.series = [{
      type: 'scatter',
      data: data.map((point, i) => ({ ...point, value: [items[i].visits, items[i].rate] })),
      symbolSize: (_, { dataIndex }) => Math.sqrt(items[dataIndex].users) * (compact ? .95 : 1.65),
      itemStyle: { opacity: .87 }
    }];
  }
  return option;
}

function currentChart(): ChartType {
  const hash = location.hash.slice(1);
  return hash === 'pie' || hash === 'scatter' ? hash : 'bar';
}

async function update(patch = false) {
  const job = ++revision;
  const type = currentChart();
  const [title, unit, note] = examples[type];
  $('title').textContent = title;
  $('unit').textContent = unit + ' · 模拟数据';
  $('note').textContent = note;
  for (const link of $('examples').querySelectorAll('a')) {
    if (link.hash === '#' + type) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  button('patch').hidden = type !== 'bar';
  button('patch').disabled = true;
  button('save').disabled = true;
  $('status').textContent = '正在绘制…';
  $('stats').textContent = '';
  try {
    const items = makeChannels(type);
    const option = makeOption(type, items);
    const rule: LabelRule = type === 'bar' ? {
      cache: 'auto',
      render: barTile,
      states: { emphasis: barTile, select: barTile, blur: barTile }
    } : {
      key: ({ dataIndex }) => [type, batch, dataIndex, compact, innerWidth <= 420].join('/'),
      render: ({ dataIndex }) => tile(type, items[dataIndex])
    };
    const result = patch && type === 'bar'
      ? await labels.updateData([{ datasetIndex: 0, dataIndex: 0, data: row(items[0]) }])
      : await labels.setOption(option, html ? rule : [], { notMerge: true });
    if (job !== revision || result.mode === 'cancelled') return;
    const fallback = html && result.mode !== 'html';
    html = result.mode === 'html';
    button('cssMode').setAttribute('aria-pressed', String(html));
    button('richMode').setAttribute('aria-pressed', String(!html));
    $('status').dataset.mode = result.mode;
    $('status').textContent = html ? 'HTML-in-Canvas' : '原生 rich';
    $('stats').textContent = html
      ? '新绘制 ' + result.rendered + '　复用 ' + result.reused + '　缓存 ' + labels.getCacheStats().entries + ' 张'
      : 'ECharts 富文本';
    $('notice').textContent = !supported
      ? '当前浏览器不支持 HTML-in-Canvas，已使用原生富文本。可在支持 drawElementImage 的浏览器中对比两种效果。'
      : fallback ? 'HTML 标签绘制失败（' + result.reason + '），已回退到原生富文本。' : '';
    $('chart').setAttribute('aria-label', title + '。' + items.map(
      d => d.name + ' ' + d.users + ' 人，' + (type === 'bar' ? '环比 ' + d.change
        : type === 'pie' ? '占比 ' + d.percent : '访问 ' + d.visits + ' 人，转化率 ' + d.percent)
    ).join('。'));
    button('patch').disabled = false;
    button('save').disabled = false;
  } catch (error) {
    if (job !== revision) return;
    $('status').textContent = '绘制失败';
    $('notice').textContent = error instanceof Error ? error.message : String(error);
    console.error(error);
  }
}

button('cssMode').disabled = !supported;
button('cssMode').onclick = () => { html = true; update(); };
button('richMode').onclick = () => { html = false; update(); };
button('again').onclick = () => update();
button('patch').onclick = () => { changeFirst = !changeFirst; update(true); };
button('change').onclick = () => { batch = 1 - batch; changeFirst = false; update(); };
button('save').onclick = () => {
  const link = document.createElement('a');
  link.download = 'echarts-' + currentChart() + '-' + (html ? 'html' : 'rich') + '-3x.png';
  link.href = chart.getDataURL({ type: 'png', pixelRatio: 3, backgroundColor: '#fff' });
  link.click();
};
window.addEventListener('hashchange', () => update());
new ResizeObserver(() => {
  const width = $('chart').clientWidth;
  if (width === chart.getWidth() && $('chart').clientHeight === chart.getHeight()) return;
  chart.resize();
  compact = width < 720;
  update();
}).observe($('chart'));
Object.assign(window, { initialRender: update() });
