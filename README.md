# echarts-html-label

**简体中文** · [English](README.en.md) · [English examples](https://susiwen8.github.io/echarts-html-label/en/) · [中文示例](https://susiwen8.github.io/echarts-html-label/zh/)

为 Apache ECharts 6 的 Canvas 图表添加 CSS 排版的系列与组件标签。独立 TypeScript 包，提供 ESM、CommonJS、浏览器全局变量及类型声明。除宿主 ECharts 外无运行时依赖。当前为 0.1.0 预览版，未发布到 npm。

[全部 24 个在线示例](https://susiwen8.github.io/echarts-html-label/) · [自动避让](https://susiwen8.github.io/echarts-html-label/#avoidance) · [交互图](https://susiwen8.github.io/echarts-html-label/#interactive) · [柱状图](https://susiwen8.github.io/echarts-html-label/#bar) · [环形图](https://susiwen8.github.io/echarts-html-label/#pie) · [散点图](https://susiwen8.github.io/echarts-html-label/#scatter) · [组合图](https://susiwen8.github.io/echarts-html-label/#components)

在同一页中切换 24 个示例，地址栏中的图表名可用于分享。点击「查看示例源码」默认显示 TypeScript 源码（自动避让使用 `avoidance.ts`，其余精选案例使用 `scenes.ts`，其他示例使用 `demo.ts`），也可以查看和复制编译后的 JavaScript 和样式 `demo.css`。切换图表时，TS 和 JS 面板会定位到相应的配置。

- [人物关系网络](https://susiwen8.github.io/echarts-html-label/#people) 用内联 SVG 小像和阵营名片展示三国人物。点击人物突出直接关系，再点一次还原。
- [股票行情 Treemap](https://susiwen8.github.io/echarts-html-label/#stocks) 展示四个板块的 16 只股票。市值、价格和分时走势均为模拟数据，红涨绿跌。标签根据可用面积增减信息。
- [综合 KPI 数据看板](https://susiwen8.github.io/echarts-html-label/#kpi) 在同一画布上组合四张指标卡、销售趋势和订单渠道占比。点击「更新数据」切换两周模拟数据。

柱状图使用 `dataset` 和命名维度。点击「更新首项」可观察四种状态的增量绘制，悬停和点击柱子可切换状态。示例支持更新模拟数据、对比 HTML-in-Canvas 与原生 rich 标签、重复渲染查看缓存复用，以及导出 3× PNG。浏览器不支持 HTML-in-Canvas 时自动使用原生 rich 标签。

## 交互实验

试试[编辑数值](https://susiwen8.github.io/echarts-html-label/lab.html#edit)、[模拟行情](https://susiwen8.github.io/echarts-html-label/lab.html#market)、[团队架构](https://susiwen8.github.io/echarts-html-label/lab.html#org)和[形态切换](https://susiwen8.github.io/echarts-html-label/lab.html#morph)。修改季度目标后按回车确认，按 Esc 取消。行情数据在本地模拟，页面隐藏后暂停。

形态切换使用 ECharts 的 Universal Transition 变换图形，另用一个持续存在的散点系列承载 HTML 控件。聚焦一个标签后按左右方向键，可在三种图形之间切换并保留同一个按钮。示例分别计算这三种布局中的标签位置。浏览器不支持实时绘制时，图表显示普通文字，操作控件移到图表下方。

## 安装

可直接从 GitHub 安装，已有 ECharts 6 时可省略 echarts@6。

```sh
npm install echarts@6 github:susiwen8/echarts-html-label
```

也可以在仓库中运行 `npm install` 和 `npm pack`，将生成的安装包复制到项目根目录后安装。

```sh
npm install echarts@6 ./echarts-html-label-0.1.0.tgz
```

## 快照、实时和自动模式

[三种模式对比](https://susiwen8.github.io/echarts-html-label/modes.html#auto) 使用相同的四个标签。可在单个标签、命令式规则、顶层 `htmlLabels` 或 `createHtmlLabels` 的选项中设置 `htmlMode`。局部配置优先。

- `snapshot` 为默认值，生成位图后移除临时 DOM。
- `live` 在图表 Canvas 内保留可绘制的子 Canvas 与真实 DOM。子 Canvas 同时作为 ZRender 图片参与绘制和 PNG 导出。浏览器 paint 事件驱动更新。保持渲染函数引用稳定，并返回可选的上一次元素，可在同一文字图元、同一行更新时保留焦点。框架组件会一直挂载到替换或销毁，重新渲染组件可能重置内部状态。
- `auto` 保留表单控件、链接、可聚焦或可编辑元素、按钮角色、框架组件及带 `data-ehl-live` 标记的元素。其他标签使用快照。判断时会调用渲染函数检查输出。这是扩展自己的选择策略。

```ts
const label = htmlLabel({
  position: 'top',
  htmlMode: 'auto',
  formatter: '{c}',
  htmlFormatter(p, previous) {
    const button = previous ?? document.createElement('button');
    button.textContent = String(p.value);
    button.onclick = () => console.log(p.dataIndex);
    return button;
  }
});
```

初始化前注册 `echarts.use(install)`。实时和自动模式依赖布局后可见的原生文字图元。每张图的 `maxLiveLabels` 默认为 64。超过上限或缺少几何同步能力时，自动模式使用快照，显式实时模式保留原生文字。浏览器不支持 HTML-in-Canvas 时仍回退到原生标签。实时标签占用本批字节预算，不进入位图 LRU，数量见 `result.live`。动态内容请预留尺寸，固有尺寸变化后需重新提交。单独设置的高亮等状态和大规模散点视口图集仍采用快照。导出前请等待标签就绪。

## 声明式标签

[在线切换 Vue、React、Svelte 和两种接入方式](https://susiwen8.github.io/echarts-html-label/frameworks.html)。页面默认使用声明式 API，展开「查看示例源码」后选择 `main.ts` 可直接定位到配置。

在初始化前注册一次 `echarts.use(install)`。按需引入时使用 `echarts/core` 的 `use`，同时注册所需系列、组件和 CanvasRenderer。之后照常调用同步的 `chart.setOption`，扩展通过 ECharts 更新钩子读取当前数据和标签图元，在原有 Canvas 中显示 HTML 快照。它不会替换实例方法、二次提交 option 或创建 DOM 覆盖层。

```ts
import * as echarts from 'echarts';
import { install, htmlLabel, whenHtmlLabelsReady, type HtmlEChartsOption } from 'echarts-html-label';

echarts.use(install);
const chart = echarts.init(document.getElementById('chart')!);
const option: HtmlEChartsOption = {
  animation: false,
  xAxis: { type: 'category', data: ['杭州', '上海'] },
  yAxis: { type: 'value', max: 150 },
  series: [{
    id: 'sales', type: 'bar', data: [90, 110],
    label: htmlLabel({
      position: 'top',
      formatter: '{b} {c}',
      htmlCache: 'auto',
      htmlFormatter({ name, value }) {
        const node = document.createElement('strong');
        node.style.cssText = 'padding:4px 8px;background:#1648ac;color:white;border-radius:6px';
        node.textContent = name + ' ' + value;
        return node;
      }
    })
  }]
};
chart.setOption(option);
const result = await whenHtmlLabelsReady(chart);
if (result.mode !== 'cancelled') {
  const png = chart.getDataURL({ type: 'png', pixelRatio: 2 });
  console.log(png.length, result.rendered, result.reused, result.issues);
}
```

`htmlLabel({...})` 自动设置 `show: true` 和 `renderMode: 'html'`，可放入标准 `echarts.EChartsOption`。使用 `HtmlEChartsOption` 时也可以直接写 `label: { show: true, renderMode: 'html', htmlFormatter: p => p.name }`。局部合并时用 `label: { renderMode: 'native' }` 关闭。

| 系列 label 字段 | 用法 |
| --- | --- |
| `formatter` | 原生显示内容。浏览器缺少 HTML-in-Canvas、使用 SVG、快照失败或返回 null 时保留。 |
| `htmlFormatter` | 同步返回新建且未挂载的 HTMLElement、纯文本字符串、框架组件快照或 null。字符串按 textContent 处理。参数含当前数据项、原始 dataIndex、encoded 和 state。 |
| `htmlCache` | 默认不自动缓存。设为 `'auto'` 后根据函数身份和参数复用，建议保持函数引用稳定。设为 false 同时禁用手动键。 |
| `htmlKey`、`htmlVersion` | 手动键函数返回字符串或数字，需覆盖组件和内容依赖。外部主题、语言等变化时更新版本号或键。 |
| `htmlWidth`、`htmlHeight` | 可选的正整数 CSS 像素尺寸，未设置时测量实际内容。 |
| `htmlVisible`、`htmlFilter`、`htmlPriority` | 与规则的 `visible`、`filter`、`priority` 相同。每个标签在渲染各状态前只判断一次。 |
| `htmlLayout` | 设置 `{avoidOverlap:true}` 开启按实测尺寸避让。 |
| `htmlPlaceholder` | 等待期间默认显示原生标签。可选 `'hidden'` 或 `'previous'`，后者在同系列、同渲染函数和同一标签图元复用时显示上一次快照。 |

- 支持下表所列的系列。只处理已有可见标签图元的数据项，跳过 large 和渐进式绘制。布局仍由 ECharts 控制，饼图引导线等几何布局不会按异步快照尺寸完整重算。
- `emphasis.label`、`select.label` 和 `blur.label` 可分别提供 `htmlFormatter`，未提供时默认沿用正常态快照。可用 `renderMode: 'native'` 或原生 formatter 覆盖某个状态。快照不保留 DOM 事件或框架订阅。
- 继续使用原生 merge、resize、dataZoom 和 lazyUpdate。导出前等待 `whenHtmlLabelsReady(chart)`，连续更新时跟随最新一轮。它只等待标签，图表动画另行处理。返回值包含模式、绘制数、复用数和可选的逐项错误。浏览器不支持时不会调用 HTML 工厂或挂载组件。
- 每轮默认最多处理 5,000 个数据项、512 个新快照，位图预算 32 MiB。超限部分保留原生标签。可通过顶层 `htmlLabels` 自定义预算。两种接口应避免同时管理同一标签。

### 在两套 API 中复用规则

[组合图](https://susiwen8.github.io/echarts-html-label/#components) 使用顶层 `htmlLabels.rules` 为标题、副标题、图例、坐标轴、标注点和标注线绘制快照。它接受与命令式控制器相同的 `LabelRule[]`。同一系列、同一标签位置的规则优先于内联 `htmlFormatter`，不要重复指定规则。用空数组移除顶层规则。

```ts
import type { LabelRule, HtmlEChartsOption } from 'echarts-html-label';
import { install, createHtmlLabels, whenHtmlLabelsReady } from 'echarts-html-label';

echarts.use(install);
const chart = echarts.init(container);
const rules: LabelRule[] = [
  { target: 'title', render: p => p.name },
  { target: 'xAxis', render: p => p.name },
  { target: 'series', cache: 'auto', filter: p => Number(p.value) > 20,
    priority: p => Number(p.value), render: p => String(p.value) }
];
const option: HtmlEChartsOption = {
  title: { text: '销售额' }, xAxis: { type: 'category', data: ['A', 'B'] }, yAxis: {},
  series: [{ type: 'bar', label: { show: true }, data: [10, 35] }]
};
const budget = { maxLabels: 80, maxCacheEntries: 128 };

// 声明式
chart.setOption({ ...option, htmlLabels: { ...budget, rules } });
await whenHtmlLabelsReady(chart);

// 命令式示例使用另一个实例，传入同一组规则
const labels = createHtmlLabels(otherChart, { ...budget, afterLayout: true });
await labels.setOption(option, rules);
// 销毁 otherChart 前调用 labels.dispose()
```

声明式 API 和命令式 `afterLayout: true` 都读取 ECharts 计算后的数据和文字图元，支持转换后的 dataset、数值刻度、树形子节点和各系列的专用标签位置。请显式开启原生标签（如 `label.show: true`）。不支持 HTML-in-Canvas 时会保留这些原生标签。命令式提交需要立即取得图元，因此会关闭该次 `lazyUpdate`。对两种方式都建议在初始化前注册 `install`，这样缩放、图例切换和 resize 后会自动更新。未注册时，命令式布局后绘制只在显式提交时执行。

简单系列默认仍在提交前生成富文本快照，支持原来的增量更新。命令式遇到专用系列、派生 dataset、显式 `labelRole` 或 `placeholder` 时，整批自动切到布局后绘制。请修改原始 dataset 的行，再让 ECharts 重新计算派生数据。

### 支持的系列与标签位置

[示例首页](https://susiwen8.github.io/echarts-html-label/#graph) 可切换原生文字、查看 TypeScript 和 CSS、重复绘制和导出 PNG。

| 系列或场景 | 配置入口 | 数据说明 |
| --- | --- | --- |
| bar、pie、scatter、line | label | 折线需要可见的 symbol。 |
| [graph](https://susiwen8.github.io/echarts-html-label/#people)、[sankey](https://susiwen8.github.io/echarts-html-label/#sankey) | label、edgeLabel | 节点与连线分别生成快照，可按实际大小避让。 |
| tree、chord | label | 节点标签。 |
| heatmap、[日历热力图](https://susiwen8.github.io/echarts-html-label/#calendar) | label | 直角坐标与 calendar 的每个单元格使用当前数据项。无独立标签的地理热力图不适用。 |
| funnel、sunburst、lines | label | 漏斗块、扇区、路径各自的标签。 |
| treemap | label、upperLabel | 分别配置叶节点和父区域，跳过虚拟根节点。可按 availableWidth 和 availableHeight 调整卡片内容，过小可返回 null。 |
| map、effectScatter、pictorialBar | label | 从区域或图形组中找到原生标签。地图示例使用虚构 GeoJSON 分区。 |
| radar | label | 每个可见指标独立调用。value 保留完整数据，dimensionIndex、indicatorName 和 dimensionValue 标识当前指标。 |
| gauge | title、detail | 分别控制名称和读数。开启图表动画并启用 detail.valueAnimation 时数值保持原生，避免与逐帧插值冲突。 |

回调中的 `labelRole` 表示具体入口。手动缓存键会按入口与雷达指标隔离。依赖尺寸、内容或外部主题时请把它们纳入手动键，或使用自动缓存。雷达图按完整的指标顺序匹配图元，仪表盘按数据行和可见的标题、读数匹配文字。图元缺失或数量不符时保留原生标签。模型、组件视图、标注模型访问器以及部分图元分组仍依赖 ECharts 6 的实现，已集中在 src/hosts.ts，轴刻度和散点视口另有独立适配。

```ts
const radar = {
  type: 'radar',
  label: htmlLabel({
    htmlFormatter: p => [p.indicatorName, p.dimensionValue].join(' '),
    htmlCache: 'auto'
  })
};
const gauge = {
  type: 'gauge',
  title: htmlLabel({ htmlFormatter: p => p.name }),
  detail: htmlLabel({ htmlFormatter: p => String(p.value) + '%' })
};
```

### 连线标签与自动避让

[三国人物网络](https://susiwen8.github.io/echarts-html-label/#people) 用 HTML 徽章标注人物关系，[桑基图](https://susiwen8.github.io/echarts-html-label/#sankey) 显示每笔资金的占比，[散点图](https://susiwen8.github.io/echarts-html-label/#scatter) 按新增人数决定避让顺序。示例页下方显示本轮移动和隐藏的数量。

```ts
import { htmlLabel, type HtmlEChartsOption, type LabelRenderer } from 'echarts-html-label'

const relation: LabelRenderer = p => {
  const badge = document.createElement('span')
  badge.style.cssText = 'display:block;padding:3px 8px;background:#edf2ff;color:#354d87;border-radius:12px'
  badge.textContent = p.edge?.source + ' → ' + p.edge?.target + ' · ' + p.value
  return badge
}
const option: HtmlEChartsOption = {
  series: [{
    type: 'graph', layout: 'none',
    data: [{name:'A', x:0, y:0}, {name:'B', x:100, y:50}],
    links: [{source:'A', target:'B', value:12}],
    label: htmlLabel({htmlFormatter:p => p.name}),
    edgeLabel: htmlLabel({
      formatter: '{c}', htmlFormatter: relation, htmlCache: 'auto',
      htmlLayout: {
        avoidOverlap: true, gap: 6, maxShift: 24,
        candidates: ['current', 'top', 'bottom', 'right', 'left'],
        overflow: 'hide', priority: p => Number(p.value)
      }
    })
  }]
}
chart.setOption(option)
```

- Graph、Sankey 的系列级 `edgeLabel` 可以单独使用，也能与节点 `label` 共存。命令式接口传入 `{ seriesIndex: 0, labelRole: 'edgeLabel', render: relation, htmlLayout: {avoidOverlap: true} }`，并在原生系列中设置 `edgeLabel.show: true`。隐藏单条边的文字时，Graph 使用 `links[i].label.show`，Sankey 使用 `links[i].edgeLabel.show`。
- 连线参数的 `dataType` 为 `'edge'`，`labelRole` 为 `'edgeLabel'`。`dataIndex` 属于连线数据集，`data` 保留原始连线，`edge.source` 和 `edge.target` 保留原始端点引用（名称或下标）。节点与连线的位图键和标签数量预算分别计数，共享总上限。
[自动避让交互示例](https://susiwen8.github.io/echarts-html-label/#avoidance)使用固定的模拟站点。可切换 50 到 1000 个站点，调整间距、方向和优先级，在同一缩放范围内开关避让。勾选碰撞框和移动轨迹可查看隐藏位置和实际位移。

- 仅调试时设置 `htmlLayout.diagnostics: true`。从 `result.layout?.diagnostics` 读取本轮布局耗时 `elapsedMs`（不含快照、绘制）及开启诊断的标签的 `placements`。每项含 `componentIndex`、`dataIndex`、原始框 `original` 和最终框 `placed`，以画布内 CSS 像素计，隐藏时 `placed` 为 `null`。关闭诊断不会生成这些记录。
- 两套接口都用 `htmlLayout`，默认关闭。开启后自动走布局后模式。程序根据实测快照在画布上的包围盒排布，旋转标签按外接矩形处理。未开启避让的同批 HTML 卡片占据固定位置。其余卡片按优先级从高到低尝试放置，同分保留采集顺序。已有 `htmlPriority` 或规则 `priority` 优先于 `htmlLayout.priority`，同一评分也用于预算分配。
- 默认依次尝试原位、上、下、右、左。可通过 `candidates` 改变顺序或只指定 `['current']`。最小间距 `gap` 默认为 4 CSS 像素。`maxShift` 指四个方向遇阻时可继续向外平移的最大 CSS 像素数，默认 0。画布内无空位时默认隐藏，`overflow: 'keep'` 可保留原位。
- `whenHtmlLabelsReady(chart)` 或控制器提交结果中的 `layout` 返回 `moved` 和 `hidden`。动画结束、关系图漫游时复用位图重新排布。已有引导线随标签移动或隐藏。切换配置时恢复原始偏移和可见性。
- 避让范围为同批已绘制的 HTML 标签和画布边界，不包含原生文字、线条或其他任意图形。不会创建新引导线，也不保证消除引导线交叉或动画中间帧的重叠。缺少 HTML-in-Canvas 能力时保留原生标签与布局。

## 命令式接入

HTML 标签使用辅助 Canvas 的 paint 事件生成位图。用下方的异步 setOption 提交完整配置，等待它完成后再导出。图表的 resize、事件和 dispatchAction 仍通过原始 chart 实例使用。

```ts
import * as echarts from 'echarts';
import { createHtmlLabels, type LabelRule } from 'echarts-html-label';

const chart = echarts.init(document.getElementById('chart')!, undefined, {
  renderer: 'canvas'
});
const labels = createHtmlLabels(chart, { pixelRatio: 3 });
const option: echarts.EChartsOption = {
  animation: false,
  xAxis: { type: 'category', data: ['杭州', '上海'] },
  yAxis: { type: 'value', max: 150 },
  series: [{
    type: 'bar',
    data: [{ name: '杭州', value: 90 }, { name: '上海', value: 110 }],
    label: { show: true, position: 'top', distance: 8, formatter: '{b} {c}' }
  }]
};
const rule: LabelRule = {
  seriesIndex: 0,
  key: p => JSON.stringify(['blue-v1', p.name, p.value]),
  render({ name, value }) {
    const node = document.createElement('div');
    node.style.cssText = 'display:flex;gap:8px;padding:6px 10px;' +
      'border-radius:8px;background:#edf3ff;color:#153674;font:14px system-ui';
    const strong = document.createElement('strong');
    strong.textContent = String(value);
    node.append(name, strong);
    return node;
  }
};
const result = await labels.setOption(option, rule, { notMerge: true });
if (result.mode === 'native') console.log(result.reason, result.error);
if (result.mode !== 'cancelled') {
  const png = chart.getDataURL({ type: 'png', pixelRatio: 3 });
  console.log(png.length);
}
// 在组件卸载时依次调用 labels.dispose() 和 chart.dispose()。
```

容器需要有实际宽高。在无需打包的页面中，依次加载 echarts.min.js 和 dist/echarts-html-label.global.js，即可从 window.EChartsHtmlLabel 取得 createHtmlLabels 和 supportsHtmlLabels。

## 数据集与增量更新

下面的示例沿用上方的 `chart` 和 `labels`。每次更新提交完整的一行，不需要自己拼接富文本图片。

```ts
import type { LabelRenderer } from 'echarts-html-label';

const card: LabelRenderer = ({ name, encoded, state }) => {
  const node = document.createElement('span');
  node.style.cssText = 'display:block;padding:6px 10px;border-radius:8px;font:14px system-ui';
  node.style.background = state === 'select' ? '#91e5cc' : state === 'emphasis' ? '#b8ceff' : '#edf3ff';
  node.style.opacity = state === 'blur' ? '0.5' : '1';
  node.textContent = name + ' ' + String(encoded.y[0]);
  return node;
};

await labels.setOption({
  animation: false,
  dataset: { source: [['city', 'users'], ['杭州', 90], ['上海', 110]] },
  xAxis: { type: 'category' },
  yAxis: { type: 'value', max: 150 },
  series: [{
    type: 'bar',
    encode: { x: 'city', itemName: 'city', y: 'users' },
    label: { show: true, position: 'top', formatter: '{@city} {@users}' },
    selectedMode: 'single',
    emphasis: { focus: 'self' }
  }]
}, {
  cache: 'auto',
  render: card,
  states: { emphasis: card, select: card, blur: card },
  priority: p => Number(p.encoded.y[0])
}, { notMerge: true });

const changed = await labels.updateData([
  { datasetIndex: 0, dataIndex: 1, data: ['上海', 125] }
]);
console.log(changed.rendered, changed.reused, changed.issues);
```

- 支持静态数组行、对象行、按列组织的对象、`seriesLayoutBy: 'row'`、`sourceHeader`、`dimensions`、`datasetId` 和 `datasetIndex`。可按名称或下标设置 `encode`。静态数据集适配柱状、折线、散点、涟漪散点和饼图。共享数据集、横向坐标轴和复杂维度建议显式写出 `encode`。
- 对带 HTML 标签的系列，扩展把静态数据转换为带 `value` 的数据项，同时保留 `dataset`。原始对象行可从扩展回调的 `params.data` 读取。ECharts 自身的事件和 formatter 会收到转换后的数据项。使用扩展的更新接口可保持两者同步。
- `updateData` 从最近成功提交的原配置生成新配置，支持 `{ seriesIndex, dataIndex, data }` 或 `{ datasetIndex, dataIndex, data }`。下标从 0 起，不含表头。按列组织的对象用完整对象行，转置数据集用完整数组行。同一个数据集按不同方向或不同表头解释时，请改用完整的 `setOption`。
- 连续提交补丁时会合并尚在绘制的行变更，同一位置以后一次为准。完整的 `setOption` 会替换待处理的补丁。增量复用的是标签位图，仍需扫描候选数据并调用 ECharts 的 `setOption`。插入、删除、排序或更改模板时请提交完整配置。

## Vue、React 和 Svelte 组件快照

运行 `npm run build:pages` 后打开 `_site/frameworks.html`，或在示例首页点击「框架组件」。示例使用实际编译的 Vue 单文件组件、React TSX 和 Svelte 组件，页面内可查看和复制源码。

核心入口不加载框架。业务项目只需安装所用的框架，React 项目同时安装同主版本的 `react-dom`。各适配器均为可选子路径。下面的例子假定 `labels` 来自 `createHtmlLabels(chart)`，`option` 使用数值系列，并已配置不支持 HTML-in-Canvas 时显示的原生标签。

### Vue 3.3+

```ts
import { vueLabel } from 'echarts-html-label/vue';
import Sales from './Sales.vue';

const render = vueLabel(Sales, p => ({ amount: Number(p.value) }));
await labels.setOption(option, { render, cache: 'auto' });
```

[Sales.vue](examples/frameworks/Sales.vue) 演示 `defineProps`、计算属性和 scoped CSS。同一批未命中缓存的 Vue 标签共享一个临时应用，通过 Teleport 直接渲染到 Canvas 的 drawable 子元素。

### React 18 和 19

```tsx
import { reactLabel } from 'echarts-html-label/react';
import Sales from './Sales';

const render = reactLabel(p => <Sales amount={Number(p.value)} />);
await labels.setOption(option, { render, cache: 'auto' });
```

[Sales.tsx](examples/frameworks/Sales.tsx) 在组件内使用 Hook。回调只返回 JSX，不要在回调里直接调用 Hook。每批共用一个 React 根，通过 Portal 写入 drawable 子元素，等待提交后再测量。错误边界按标签隔离渲染异常。

### Svelte 5

```ts
import { svelteLabel } from 'echarts-html-label/svelte';
import Sales from './Sales.svelte';

const render = svelteLabel(Sales, p => ({ amount: Number(p.value) }));
await labels.setOption(option, { render, cache: 'auto' });
```

[Sales.svelte](examples/frameworks/Sales.svelte) 使用 `$props` 和 `$derived`。每个未命中的模板使用 Svelte 的 `mount` 挂载到对应容器，全批共享一次 `tick`，快照完成后逐个卸载。

### 生命周期与限制

- 适配器接受同步回调，返回 `null` 可保留原生标签。常规标签和 `createViewportLabels` 共用组件快照流程。视口模式可显式将回调参数标注为 `Point`。
- 先检测原生绘制能力、筛选可见标签、检查缓存，再挂载组件。缺少 `drawElementImage` 时不调用组件工厂，保留 ECharts 原配置。快照只在临时 Canvas 内绘制，图表上没有对应的 DOM 控件。
- 在框架提交 DOM 后，默认等待字体与图片解码，再调用 `drawElementImage`。成功、超时、取消和超出预算时均执行卸载。异步数据请先在业务侧准备好，再提交标签。组件内部发起的网络请求、异步组件和动画没有完成保证。
- 组件使用独立的临时渲染环境，不继承宿主应用的 React Context、Vue 注入、Svelte context 或图表容器的祖先样式。将主题和语言等依赖作为 props 传入。快照不保留事件处理能力或响应式订阅。
- 建议将渲染函数定义在更新流程外，配合 `cache: 'auto'` 复用位图。数据变化后使用 `updateData` 或再次 `setOption`。外部依赖变化时更新 `version` 或显式缓存键。手动键需包含框架、组件和渲染输入。等待绘制完成后使用 `chart.getDataURL()` 导出。
- [接入示例](examples/frameworks/labels.tsx) 和 [完整的图表逻辑](examples/frameworks/main.ts) 由构建脚本打包。演示页面单独加载三个框架，其他示例不会引入这些运行时。

## 内置标签模板

[模板与性能](https://susiwen8.github.io/echarts-html-label/benchmark.html) 提供十种模板预览和可直接复制的 TypeScript 示例。模板和大规模散点图控制器都能单独导入。使用浏览器脚本时先加载 ECharts，再分别加载 `dist/templates.global.js` 和 `dist/viewport.global.js`，全局变量为 `EChartsLabelTemplates` 和 `EChartsViewportLabels`。

```ts
import { trend, kpi } from 'echarts-html-label/templates';

await labels.setOption(option, {
  render: p => trend(Number(p.value)),
  states: { emphasis: p => kpi(p.name, String(p.value)) }
});
```

每次调用创建一个新的 DOM 元素。所有工厂均可在最后的样式对象里传入 `color`、`background` 和 `document`，跨 iframe 时使用图表所属文档。输入文本不会作为 HTML 解析。

| 工厂 | 用法 |
| --- | --- |
| badge | `badge('已完成')` |
| trend | `trend(-2.5)` 展示下降 2.5%，可传 `{ unit: 'pt' }` |
| progress | `progress(85)` 范围限制在 0 到 100 |
| avatar | `avatar('林晓')` 默认取首字，可传 `{ src }` 使用图片。跨域资源需支持匿名 CORS |
| sparkline | `sparkline([12, 17, 15, 23])` 绘制 SVG 趋势线 |
| ranking | `ranking(2, '搜索')` 突出前三名 |
| table | `table([['访问', 280], ['转化', 32]])` |
| kpi | `kpi('订单', 136, { delta: 8 })` |
| markdown | 仅支持双星号粗体、单星号斜体、行内代码和换行。链接与 HTML 保留为文字 |
| math | `math('x_{12} + y^2')` 用 MathML 显示上下标。仅支持简单公式，不解析完整 LaTeX |

## 大规模散点图

```ts
import { createViewportLabels } from 'echarts-html-label/viewport';
import { badge, trend } from 'echarts-html-label/templates';

chart.setOption({
  animation: false, xAxis: { type: 'value' }, yAxis: { type: 'value' },
  dataZoom: [{ type: 'slider', xAxisIndex: 0 }],
  series: [{ type: 'scatter', data: points, large: true, largeThreshold: 2000 }]
});
const view = createViewportLabels(chart, {
  seriesIndex: 0, width: 92, height: 24, maxLabels: 60,
  priority: p => Math.abs(p.y),
  render: p => trend(p.y),
  compact: p => badge(Math.round(p.y))
});
const stats = await view.whenReady();
const png = chart.getDataURL({ pixelRatio: 2 });
// 在销毁图表前调用 view.dispose()
```

- 单个控制器跟踪一个 Canvas 散点系列，要求笛卡尔双 value 轴。支持 dataZoom、反向轴、图例隐藏和 resize。读取 ECharts 6 的系列模型及坐标系，环境不支持时保留原图。关闭该系列原生标签可避免两层文字重叠。
- 每次视口或数据变化扫描 ECharts 处理后的数据，跳过视口外的点。按屏幕网格选出候选项，按优先级和间距二次避让。默认优先选择靠近格子中心的点。只为胜出且未命中缓存的项创建模板。复杂度仍包括数据扫描。入选的快照以静默的 ZRender Image 图元加入图表，直接引用离屏图集的对应区域，不写回系列配置。
- 固定尺寸 `width`、`height` 采用 CSS 像素，超出部分裁切。间距 `gap` 默认 6，显示上限 `maxLabels` 默认 120，同时受图集容量约束。可见点数超过有效上限且提供了 `compact` 时改用简化模板。两档缓存隔离。
- 复用测量容器和分配过的图集单元。图集默认最多 512 项、16 MiB，分别通过 `maxCacheEntries` 和 `maxBytes` 控制。临时画布另计。默认键含原始行号 `dataIndex` 和 x、y 值，可用 `key` 共享相同图像。外部样式或数据依赖改变时调用 `view.clearCache()` 后再 `await view.refresh()`。
- `whenReady()` 等待当前标签任务，返回统计。重复调用 `refresh()` 强制重新筛选，保留缓存。缩放会取消过期任务。`getStats()` 提供最近的可见数、入选数、新绘制数、复用数、失败数、标签耗时及图集 RGBA 字节估算。
- 视口标签只提供静态位图，按最终坐标定位，不跟踪单个散点的过渡动画、交互状态或自定义偏移。需要跟随每个图元时使用常规 `createHtmlLabels`。
- 基准页使用固定随机种子测试 100、500、1000、5000 和 10000 个点。热缓存命中率来自同一视口的重复绘制。缩放帧率包含 ECharts 更新和标签等待，每组执行 24 步。请同时比较入选标签数、浏览器窗口、设备和 `large` 开关。数据点数与标签数分别展示。

## 从旧版 DOM Overlay 迁移

旧版覆盖层选项已移除。需要画布内原生控件时使用 live 模式。请删除规则中的 `interactive`、`observeSize`、`layout` 和 `anchor`，以及对 `LayoutOptions` 和 `ImageOptions` 的类型导入。旧 JavaScript 配置中的这些字段会被忽略。标签内的按钮和链接不接收事件，内容或尺寸发生变化时请重新提交配置。

- [交互图](https://susiwen8.github.io/echarts-html-label/#interactive) 使用 `chart.on('click', 'series.scatter', handler)` 处理散点点击，使用 `series.labelLayout.hideOverlap` 隐藏重叠标签。拖动滑块可观察刻度和标签变化。
- 两个控制器的 `getDataURL()` 已移除。先等待 `labels.whenReady()` 或 `view.whenReady()`，然后调用 `chart.getDataURL({ pixelRatio: 3 })`。声明式 API 仍使用 `await whenHtmlLabelsReady(chart)`。
- 视口控制器不再分配覆盖画布，统计中移除了 `layerBytes`。图集内存仍可通过 `atlasBytes` 查看。

## 数值轴刻度

为 value 类型的 xAxis 或 yAxis 设置 `ticks: 'auto'`，扩展会先提交原生刻度，再读取 ECharts 已计算的数值，异步绘制并静默合并轴标签。缩放或 resize 导致刻度集合变化时自动更新，不重置滑块位置。回调的 value 是数字，dataIndex 是本轮刻度下标。若内容只依赖刻度值，建议用该值作为 key。

提交前绘制模式依赖 ECharts 6 的轴模型和 scale 接口，已在 6.0.0、6.1.0 验证。接口缺失时保留原生刻度。暂不处理 time 和 log 类型。数值轴在第二批使用剩余的标签、位图和字节预算，失败回退以批次为单位。开启数值刻度时，首次提交需要同步获取几何信息，会关闭该次 lazyUpdate。程序触发缩放后可用 `await labels.whenReady()` 等待标签更新，动画结束仍由 ECharts 的 finished 事件判断。

## 组件标签

[组合图在线示例](https://susiwen8.github.io/echarts-html-label/#components) 同时使用类目轴、图例、标题、副标题、标注点和目标线。点击图例切换曲线，点击「查看示例源码」可直接查看 TypeScript 配置。只需要正式版 ECharts 6 和本扩展。按需引入 ECharts 时，仍需注册用到的图表、组件和 CanvasRenderer。

```ts
import type { LabelRule, LabelRenderer } from 'echarts-html-label';

const render: LabelRenderer = ({ target, name, value }) => {
  const el = document.createElement('span');
  el.style.cssText = 'display:block;padding:3px 8px;border-radius:6px;font:13px system-ui';
  el.style.background = target === 'markLine' ? '#def8ed' : '#eef0ff';
  el.textContent = target === 'markLine' ? name + ' ' + String(value) : name;
  return el;
};

const rules: LabelRule[] = [
  { target: 'xAxis', componentIndex: 0, render, cache: 'auto' },
  { target: 'legend', render, cache: 'auto' },
  { target: 'title', render, cache: 'auto' },
  { target: 'markLine', seriesIndex: 0, render, cache: 'auto' }
];

await labels.setOption({
  animation: false,
  title: { text: '渠道新增' },
  legend: { data: ['用户数'], right: 12 },
  xAxis: { type: 'category', data: ['搜索', '推荐', '邀请'] },
  yAxis: { type: 'value' },
  series: [{
    type: 'line', name: '用户数', data: [830, 620, 910],
    markLine: { data: [{ name: '目标', yAxis: 700 }], label: { formatter: '目标 700' } }
  }]
}, rules, { notMerge: true });
```

| target | 数据来源与行为 |
| --- | --- |
| series（默认） | 普通系列标签。可配置 emphasis、select、blur |
| xAxis / yAxis | 读取显式的类目轴 data，支持字符串、数字和带 value 的对象。按类目文本匹配，重名项使用首个模板。刻度间隔和缩放交给 ECharts |
| legend | 优先读取 legend.data，缺省时推导系列名或饼图、漏斗图数据项名。保留原始名称和图例选择行为 |
| title / subtext | 分别读取 title.text 和 title.subtext，可对同一个标题分开设置 |
| markPoint / markLine | 读取对应系列下的标注 data。标注线支持单项和端点对，端点对以起点配置标签，回调 data 保留完整端点对 |

组件和系列共享绘制批次、缓存、预算、优先级及错误处理。缓存按目标和下标隔离。组件只生成 normal 状态，图例的选中行为由 ECharts 处理，位图内的颜色不会自动随选中状态改变。组件规则省略时沿用原生显示。使用完整选项和空规则数组可恢复原始文字。

常规标签在 ECharts 布局前生成位图，不能预知 dataset 推导出的类目或 ECharts 计算出的最大值、平均值等统计结果。标注回调的 value 按 value、yAxis、xAxis、coord 顺序取首个非空值。依赖计算结果时请自行传入明确数值或返回 null 交由 ECharts 绘制。

## API

- `supportsHtmlLabels(document?)` 检查浏览器是否支持 content="drawable" 和 drawElementImage。实际绘制失败仍会回退。
- `createHtmlLabels(chart, options?)` 每个图表创建一个控制器，复用它来更新数据。
- `await labels.setOption(option, ruleOrRules?, setOptionOptions?)` 接受一条规则、规则数组或空数组。第三个参数传给原始 setOption。空数组走原生渲染。每个目标与下标的组合只允许一条规则。同一系列可同时设置系列标签、标注点和标注线。
- `await labels.updateData(patches, setOptionOptions?)` 批量替换已有数据行，返回与 `setOption` 一致的结果。
- `await labels.whenReady()` 等待正在提交的更新和当前数值刻度绘制。
- `labels.clearCache()` 清空位图缓存并取消待提交更新。
- `labels.getCacheStats()` 返回位图 LRU 条目数 entries 及 RGBA 估算字节数 bytes。
- `labels.dispose()` 取消更新、清理缓存，不销毁 chart。销毁后不可复用。

### 规则

| 字段 | 含义 |
| --- | --- |
| target | 目标类型，默认 series |
| ticks | 数值轴设置 auto 后跟踪实际刻度 |
| componentIndex | 坐标轴、图例、主副标题对应的组件下标，默认 0 |
| seriesIndex | 系列、标注点和标注线对应的 series 数组下标，默认 0。支持单对象 series |
| render(params) | 同步返回新建且未挂载的 HTMLElement、纯文本字符串，或 null 保留原标签 |
| width / height | 正整数 CSS 像素。省略时批量测量包裹元素的尺寸。固定尺寸时超出部分裁切 |
| states | 可分别指定 emphasis、select、blur 的渲染函数。状态位图预先绘制，触发条件由 ECharts 的 focus 和 selectedMode 等配置控制 |
| key(params) | 字符串或有限数字，相同系列、状态、版本、尺寸和键可共享位图。手动键优先于自动键 |
| cache | `'auto'` 复用相同渲染函数、索引和可序列化参数对应的结果。`false` 关闭缓存和去重。未指定 key 或自动缓存时始终重新绘制 |
| version | 模板版本号或字符串。依赖外部变量、主题或自定义 CSS 时可主动更新版本 |
| labelRole | 指定 label、upperLabel、title 或 detail。仪表盘默认 detail，其余系列默认 label |
| htmlLayout | 与声明式同名，开启避让时自动选择布局后模式 |
| placeholder | 对应 htmlPlaceholder，支持 native、hidden 和 previous |
| filter / visible | 返回 false 时保留原生标签，不占用预算。visible 可传入业务视口判断 |
| priority | 返回有限数字，值越大越优先。同分按原顺序处理 |

非系列组件的 `seriesIndex` 为 -1，系列与标注的 `componentIndex` 等于所属系列下标。回调参数包含 `target`、`componentIndex`、`seriesIndex`、`dataIndex`、`name`、`data`、`value`、`dimensionNames`、`encoded` 和 `state`。例如 `encoded.y[0]` 是 y 轴映射到的第一个值。过滤和优先级按数据行计算，渲染和键按状态计算。返回字符串时按纯文本处理，外部数据请用 `textContent` 填入可信模板。

自动缓存建议使用稳定的纯函数。每次新建回调会失去复用机会。手动键需覆盖所有影响模板的输入。字体加载结束或失败会清空缓存，下一次提交也会检查视口尺寸、有效 DPR、系统明暗偏好，以及根节点、body 和图表容器的 class、style、lang、dir、data-theme。外部样式表变化、闭包变量变化和同 URL 图片更新请使用 `version` 或 `clearCache()`。

### 控制器配置

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| afterLayout | 自动选择 | 设为 true 时整批使用布局后的图元，只用于命令式控制器 |
| pixelRatio | 设备像素比，最高 3 | 可指定 0 到 8 之间的正数，包括 8。建议不小于导出倍率 |
| maxLabels | 5000 | 每批允许使用 HTML 的数据行数。原默认值为 200 |
| maxUniqueLabels | 512 | 每批新绘制位图的上限，状态分别计数，命中缓存和批内去重不占用此额度 |
| maxCacheEntries | 512 | LRU 条目上限，0 关闭跨批缓存，批内仍可去重 |
| maxBytes | 33554432 | 单批位图、临时画布和 LRU 分别应用的估算上限 |
| waitForAssets | true | 测量前等待文档字体就绪和标签内 img 解码。背景图和自定义异步内容需预加载 |
| timeoutMs | 2500 | 资源等待和 paint 各自的超时时间，单位毫秒 |
| overflowStrategy | partial | 仅失败或超预算的项回退。priority 在未指定评分函数时优先取数值型 value 映射、y 映射或标量值。fallback 恢复原整批降级行为 |

### 更新语义和错误

`rendered` 统计新绘制的位图，`reused` 统计复用次数。五行数据各有四种状态时，首次绘制 20 张，只更新其中一行通常绘制 4 张、复用 16 张。只要有一项使用 HTML，`mode` 就是 `html`。若有失败或超预算的项，`issues` 记录目标、组件下标、系列、数据下标、状态、原因和异常。过滤、隐藏和主动返回 null 不计为失败。未指定的状态沿用 ECharts 自身的继承逻辑。

全部回退时 `mode` 为 `native`，`reason` 可为 disabled、unsupported、empty、limit、timeout 或 error。共享的 paint 超时会影响该批所有尚未生成的位图。原始 `chart.setOption` 的错误直接向外传播。

未提交的旧请求返回 `cancelled`。请保留原始数据，不要修改控制器持有的配置，也不要把转换后的 `chart.getOption()` 作为模板。默认沿用 ECharts 合并行为，切换图表或系列顺序时建议传 `notMerge: true`。若打开动画或 lazyUpdate，导出前还应等到 ECharts 的 finished 事件。

## 已验证范围和限制

- 兼容性测试覆盖 ECharts 6.0.0 和 6.1.0。SVG、无 DOM 环境及不支持 API 的浏览器保留原生配置。请为需要回退的系列显式设置 label.show 和 formatter。
- 只处理提供了规则的目标。系列数据支持标量、数组和带 value 的对象。显式隐藏的标签、null 数据和 '-' 保持不变。提交前绘制不自动展开 transform 结果、typed array、树形子节点。显式关闭的图例和超出明确数值坐标轴范围的普通散点、折线点会跳过。提交前绘制如需在缩放后重新筛选，请更新 visible 并重新提交。
- 以 ECharts 的富文本图片片段承载位图，保留 ECharts 的布局和事件机制。快照不响应内部 DOM 事件。启用标签时预留 htmlTile 富文本样式名。
- 辅助 Canvas 临时挂载到当前文档 body。使用全局类名或内联样式，避免依赖图表容器祖先选择器。外部资源受浏览器绘制和跨域策略限制。需要外阴影时给卡片内部留白。
- 自动尺寸适合自然布局和明确设置宽度的子元素。绝对定位元素无法撑开父容器，需指定宽高。位图宽高任一边超过 8192 像素将回退。大量高频标签宜用 filter 筛选重点项。
- 像素缓存估算不包含浏览器内部开销或仍被图表引用的位图。请按需降低 pixelRatio，避免频繁栅格化大量不同的卡片。

## 本地开发

源码包包含预编译 dist。推荐 Node.js 20 或更高版本。开发依赖固定为 TypeScript 6.0.3、ECharts 6.1.0 和 esbuild 0.28.2。

```sh
npm install
npm test
npm pack
```

- npm test 会先构建，再运行 Node 测试，使用模拟 DOM 验证生命周期、缓存、降级和异常处理。
- 安装依赖并构建后，在浏览器打开 `examples/index.html` 运行交互示例。修改 `examples/demo.ts`、`examples/scenes.ts`、`examples/avoidance.ts` 或样式后，运行 `npm run build` 刷新脚本和源码面板。构建会使用 ECharts 和本扩展的公开类型做严格检查。
- 运行 `npm run build:pages` 后可打开 `_site/index.html` 和 `_site/en/index.html` 预览中英文版本。英文示例从共享源码和 `examples/en.json` 生成，修改文案后请同步更新翻译并重新构建。推送到 main 时，GitHub Actions 会运行测试，并把示例、扩展和 ECharts 一起部署到 GitHub Pages。
- 打开 test/browser.html 运行真实浏览器检查。支持的浏览器会验证标签尺寸、PNG 像素、切换、竞争更新、饼图、散点图、SVG 和资源释放。不支持时仅检查原生回退。
- GitHub Actions 在 Chrome、Chromium、Firefox、WebKit 运行浏览器用例。Chrome 必须通过原生绘制和强制回退，其余引擎按能力检查。发布 Pages 前必须通过全部检查。可用 `npm install --no-save --package-lock=false playwright@1.62.0` 和 `node test/run-browser.cjs chrome` 在安装了 Chrome 的本机复测。
- src/index.ts 是公开入口，viewport.ts 将图集快照交给 ZRender 绘制，ticks.ts 隔离轴模型适配。TypeScript 输出 ESM 和声明，esbuild 打包 CommonJS 与全局脚本。

### 兼容性与内存回归

- 每次提交在 Chrome 上分别安装 ECharts 6.0.0、6.1.0，检查宿主版本，执行严格类型检查、Node 测试、浏览器测试与 60 秒压力测试。6.1.0 另跑 Chromium、Firefox 和 WebKit。各版本按实际能力验证原生快照或回退。
- `test/parity.html` 检查组件、转换后的 dataset 和恢复原生配置。`test/series.html` 对照两种 API 的图元参数、快照像素和 resize 缓存。
- 安装上述 Playwright 后运行 `npm run test:stress -- 180`。预热后，交替执行两种 API 的动画更新、取消、resize、图集渲染及销毁。每 15 秒和结束时通过 Chrome DevTools Protocol 强制 GC，检查弱引用、堆内存、节点及监听器。手动运行 Pages 工作流可设置 `stress_seconds`，默认 600 秒。
- 采样时，已销毁的图表、控制器和抽样模板必须全部回收。相对预热基线，JS 堆增长达到 12 MiB、DOM 节点增加 150 或监听器增加 40 即失败。这些阈值用于发现回归，无法排除 GPU 资源或更慢的内存增长。
- 也可以直接打开 `test/stress.html?seconds=180`，该模式验证动画和生命周期，不主动触发 GC。

MIT · 独立扩展，与 Apache 软件基金会无官方隶属关系。
