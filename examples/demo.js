const $ = id => document.getElementById(id);
const chart = echarts.init($('chart'), null, { renderer: 'canvas', devicePixelRatio: 2 });
const { createHtmlLabels, supportsHtmlLabels } = EChartsHtmlLabel;
const labels = createHtmlLabels(chart, { pixelRatio: 3 });
const supported = supportsHtmlLabels();
const examples = {
  bar: ['各渠道新增用户', '单位为人', '标签显示新增人数和环比，进度条表示每个渠道完成 1,000 人目标的比例。'],
  pie: ['新增用户来源', '占比', '每个标签显示渠道和用户占比，连接线与避让由 ECharts 计算。'],
  scatter: ['渠道转化表现', '访问量 × 转化率', '横轴为访问人数，纵轴为转化率。气泡大小表示新增人数。']
};
const channels = ['自然搜索', '内容推荐', '好友邀请', '社交平台', '直接访问'];
const colors = ['#5955ed', '#08a797', '#9360e8', '#ee9240', '#4286ec'];
const visits = [16500, 9500, 13000, 6000, 20000];
const batches = [
  [[834, 12], [658, -6], [920, 18], [474, 7], [552, -4]],
  [[654, -8], [844, 21], [777, -3], [592, 15], [935, 22]]
];
let batch = 0;
let html = supported;
let revision = 0;
let compact = chart.getWidth() < 720;

function tile(type, item) {
  const root = document.createElement('div');
  root.className = 'tile ' + type;
  root.style.setProperty('--color', item.color);
  function append(parent, tag, text) {
    const el = document.createElement(tag);
    el.textContent = text;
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
    append(root, 'b', item.percent);
  }
  return root;
}

function nativeLabel(type, item) {
  const bar = type === 'bar';
  return {
    show: true,
    position: type === 'pie' ? 'outside' : bar && compact ? 'right' : 'top',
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

function makeOption(type) {
  const rows = batches[batch];
  const total = rows.reduce((sum, [users]) => sum + users, 0);
  const data = rows.map(([users, delta], i) => {
    const color = colors[i];
    const rate = 100 * users / visits[i];
    const item = {
      name: channels[i], color, users, down: delta < 0,
      change: (delta > 0 ? '+' : '') + delta + '%',
      value: type === 'scatter' ? [visits[i], rate] : users,
      percent: (type === 'pie' ? 100 * users / total : rate).toFixed(1) + '%',
      itemStyle: { color }
    };
    item.label = nativeLabel(type, item);
    // Stagger nearby bubbles on narrow charts, keeping the same anchors in both modes.
    if (compact && type === 'scatter' && (i === 4 || i === (batch ? 3 : 1))) {
      item.label.position = 'bottom';
    }
    return item;
  });
  const series = { type, data };
  const option = { animation: false, backgroundColor: '#fff', series: [series] };
  const valueAxis = {
    type: 'value', axisLabel: { color: '#6c7690', margin: 12 },
    splitLine: { lineStyle: { color: '#e4e8f2', type: 'dashed' } }
  };
  if (type === 'bar') {
    // 柱状图配置
    const categories = {
      type: 'category', data: channels, inverse: compact,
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
    series.barWidth = '42%';
    series.barMaxWidth = compact ? 26 : 76;
    for (const { color, itemStyle } of data) {
      itemStyle.borderRadius = compact ? [0, 7, 7, 0] : [9, 9, 0, 0];
      itemStyle.color = new echarts.graphic.LinearGradient(0, 0, compact ? 1 : 0, compact ? 0 : 1, [
        { offset: 0, color: compact ? color + '99' : color },
        { offset: 1, color: compact ? color : color + '99' }
      ]);
    }
  } else if (type === 'pie') {
    // 环形图配置
    const radius = Math.max(42, Math.min(chart.getHeight() * .39, chart.getWidth() / 2 - 100));
    series.radius = [radius * .66, radius];
    series.itemStyle = { borderWidth: 3, borderColor: '#fff', borderRadius: 6 };
    series.labelLine = { length: compact ? 9 : 22, length2: compact ? 6 : 24 };
    option.title = {
      left: 'center', top: 'middle', text: total.toLocaleString('en-US'),
      textStyle: { fontSize: radius < 92 ? 16 : 28, color: '#181f39' }
    };
  } else {
    // 散点图配置
    option.grid = { outerBoundsMode: 'none', left: 48, right: 32, top: compact ? 68 : 88, bottom: 46 };
    option.xAxis = { ...valueAxis, min: 5000, max: 21000, interval: compact ? 4000 : 2000,
      axisLabel: { ...valueAxis.axisLabel, formatter: v => v / 1000 + 'k' } };
    option.yAxis = { ...valueAxis, max: 10, interval: 2,
      axisLabel: { ...valueAxis.axisLabel, formatter: '{value}%' } };
    series.symbolSize = (_, { data }) => Math.sqrt(data.users) * (compact ? .95 : 1.65);
    series.itemStyle = { opacity: .87 };
  }
  return option;
}

async function update() {
  const job = ++revision;
  const hash = location.hash.slice(1);
  const type = Object.keys(examples).includes(hash) ? hash : 'bar';
  const [title, unit, note] = examples[type];
  $('title').textContent = title;
  $('unit').textContent = unit + ' · 模拟数据';
  $('note').textContent = note;
  for (const link of $('examples').children) {
    if (link.hash === '#' + type) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  $('save').disabled = true;
  $('status').textContent = '正在绘制…';
  $('stats').textContent = '';
  try {
    const option = makeOption(type);
    const rule = {
      key: ({ dataIndex }) => [type, batch, dataIndex, compact, innerWidth <= 420].join('/'),
      render: ({ data }) => tile(type, data)
    };
    const result = await labels.setOption(option, html ? rule : [], { notMerge: true });
    if (job !== revision || result.mode === 'cancelled') return;
    const fallback = html && result.mode !== 'html';
    html = result.mode === 'html';
    $('cssMode').setAttribute('aria-pressed', String(html));
    $('richMode').setAttribute('aria-pressed', String(!html));
    $('status').dataset.mode = result.mode;
    $('status').textContent = html ? 'HTML-in-Canvas' : '原生 rich';
    $('stats').textContent = html
      ? '新绘制 ' + result.rendered + '　复用 ' + result.reused + '　缓存 ' + labels.getCacheStats().entries + ' 张'
      : 'ECharts 富文本';
    $('notice').textContent = !supported
      ? '当前浏览器不支持 HTML-in-Canvas，已使用原生富文本。可在支持 drawElementImage 的浏览器中对比两种效果。'
      : fallback ? 'HTML 标签绘制失败（' + result.reason + '），已回退到原生富文本。' : '';
    $('chart').setAttribute('aria-label', title + '。' + option.series[0].data.map(
      d => d.name + ' ' + d.users + ' 人，' + (type === 'bar' ? '环比 ' + d.change
        : type === 'pie' ? '占比 ' + d.percent : '访问 ' + d.value[0] + ' 人，转化率 ' + d.percent)
    ).join('。'));
    $('save').disabled = false;
  } catch (error) {
    if (job !== revision) return;
    $('status').textContent = '绘制失败';
    $('notice').textContent = error.message;
    console.error(error);
  }
}

$('cssMode').disabled = !supported;
$('cssMode').onclick = () => { html = true; update(); };
$('richMode').onclick = () => { html = false; update(); };
$('again').onclick = update;
$('change').onclick = () => { batch = 1 - batch; update(); };
$('save').onclick = () => {
  const link = document.createElement('a');
  link.download = 'echarts-' + chart.getOption().series[0].type + '-' + (html ? 'html' : 'rich') + '-3x.png';
  link.href = chart.getDataURL({ type: 'png', pixelRatio: 3, backgroundColor: '#fff' });
  link.click();
};
window.addEventListener('hashchange', update);
new ResizeObserver(() => {
  const width = $('chart').clientWidth;
  if (width === chart.getWidth() && $('chart').clientHeight === chart.getHeight()) return;
  chart.resize();
  compact = width < 720;
  update();
}).observe($('chart'));
window.initialRender = update();
