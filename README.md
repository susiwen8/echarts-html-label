# echarts-html-label

为 Apache ECharts 6 的 Canvas 图表添加 CSS 排版的系列数据标签。独立 TypeScript 包，提供 ESM、CommonJS、浏览器全局变量及类型声明。除宿主 ECharts 外无运行时依赖。当前为 0.1.0 预览版，未发布到 npm。

[在线示例](https://susiwen8.github.io/echarts-html-label/) · [柱状图](https://susiwen8.github.io/echarts-html-label/#bar) · [环形图](https://susiwen8.github.io/echarts-html-label/#pie) · [散点图](https://susiwen8.github.io/echarts-html-label/#scatter)

点击「查看示例源码」默认显示 TypeScript 源码 `demo.ts`，也可以查看和复制编译后的 `demo.js` 和样式 `demo.css`。切换图表时，TS 和 JS 面板会定位到相应的配置。

示例支持更新模拟数据、对比 HTML-in-Canvas 与原生 rich 标签、重复渲染查看缓存复用，以及导出 3× PNG。浏览器不支持 HTML-in-Canvas 时自动使用原生 rich 标签。

## 安装

可直接从 GitHub 安装，已有 ECharts 6 时可省略 echarts@6。

```sh
npm install echarts@6 github:susiwen8/echarts-html-label
```

也可以在仓库中运行 `npm install` 和 `npm pack`，将生成的安装包复制到项目根目录后安装。

```sh
npm install echarts@6 ./echarts-html-label-0.1.0.tgz
```

## 直接接入

HTML 标签使用辅助 Canvas 的 paint 事件生成位图。用下方的异步 setOption 提交完整配置，等待它完成后再导出。图表的 resize、事件、dispatchAction 和 getDataURL 仍通过原始 chart 实例使用。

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

## API

- `supportsHtmlLabels(document?)` 检查浏览器是否支持 content="drawable" 和 drawElementImage。实际绘制失败仍会回退。
- `createHtmlLabels(chart, options?)` 每个图表创建一个控制器，复用它来更新数据。
- `await labels.setOption(option, ruleOrRules?, setOptionOptions?)` 接受一条规则、规则数组或空数组。第三个参数传给原始 setOption。空数组走原生渲染。一次更新中每个系列只允许一条规则。
- `labels.clearCache()` 清空位图缓存并取消待提交更新。主题、字体、语言变化后应清缓存或更换 key，再提交原始配置。
- `labels.getCacheStats()` 返回缓存条目数 entries 及 RGBA 估算字节数 bytes。
- `labels.dispose()` 取消更新、清理缓存，不销毁 chart。销毁后不可复用。

### 规则

| 字段 | 含义 |
| --- | --- |
| seriesIndex | 本次传入的 series 数组下标，默认 0。支持单对象 series |
| render(params) | 同步返回新建且未挂载的 HTMLElement、纯文本字符串，或 null 保留原标签 |
| width / height | 正整数 CSS 像素。省略时批量测量包裹元素的尺寸。固定尺寸时超出部分裁切 |
| key(params) | 可选的字符串或有限数字，同一系列中相同键和尺寸共享位图。不提供时每次重新绘制 |
| filter(params) | 可选，返回 false 的项保留原生标签，且不占用 maxLabels |

params 提供 seriesIndex、dataIndex、name、data、value。data 是原始数据项，value 是对象的 value 或原始标量、数组。name 取自数据项显式提供的 name，缺省为空串。它不会自动查找分类轴名称。回调参数中的 data 和 value 类型为 unknown，使用前请缩窄类型。

缓存键需覆盖所有影响输出的因素，包括模板版本、样式、索引、主题和相关数据。缓存命中时不会调用 render。函数返回的字符串会作为 textContent，不解析 HTML。只使用可信模板创建节点，数据使用 textContent 填入。

### 控制器配置

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| pixelRatio | 设备像素比，最高 3 | 可指定 0 到 8 之间的正数，包括 8。建议不小于导出倍率 |
| maxLabels | 200 | 每批过滤后的候选标签上限 |
| maxCacheEntries | 128 | LRU 条目上限，0 关闭跨批缓存，批内仍可去重 |
| maxBytes | 33554432 | 单批位图、临时画布和 LRU 分别应用的估算上限，不是整个进程的内存限制 |
| timeoutMs | 2500 | 等待 paint 的超时时间，单位毫秒 |

### 更新语义和错误

返回值包含 mode、rendered（新绘制的位图数量）和 reused（复用的标签数量）。当 mode 为 native 时，reason 可为 disabled、unsupported、empty、limit、timeout 或 error。详细异常在 error 字段中。单批绘制失败会提交本次原始配置，原始 chart.setOption 抛出的异常向外传播。

同一控制器有新调用时，尚未提交的旧请求返回 cancelled。请每次提供完整的目标系列数据，不要让连续的增量更新依赖尚未完成的前一次调用。不要在异步绘制期间修改输入对象。请保留原配置，避免把已转换的 chart.getOption() 用作模板。默认沿用 ECharts 合并行为。需要切换整张图时可传 notMerge。若打开动画或 lazyUpdate，返回 Promise 仅表示已提交，导出前还应等到 ECharts 的 finished 事件。

## 已验证范围和限制

- Chrome 158、ECharts 6.1.0 的柱状图、饼图和散点图，含显式 series.data。SVG、无 DOM 环境及不支持 API 的浏览器保留原生配置。请为需要回退的系列显式设置 label.show 和 formatter。
- 只处理提供了规则的系列。支持标量、数组和带 value 的对象。显式隐藏的标签、null 数据和 '-' 保持不变。不自动展开 dataset、encode、transform、typed array、树形子节点、坐标轴及标注组件。
- 以 ECharts 的富文本图片片段承载位图，保留 ECharts 的布局和事件机制。展示的是一次性快照，不支持卡片内部按钮、文字选择、CSS 动画或自动响应 CSS 变化。启用标签时预留 htmlTile 富文本样式名。
- 辅助 Canvas 临时挂载到当前文档 body。使用全局类名或内联样式，避免依赖图表容器祖先选择器。图片和自定义字体请预加载后再渲染。外部资源受浏览器绘制和跨域策略限制。需要外阴影时给卡片内部留白。
- 自动尺寸适合自然布局和明确设置宽度的子元素。绝对定位元素无法撑开父容器，需指定宽高。位图宽高任一边超过 8192 像素将回退。大量高频标签宜用 filter 筛选重点项。
- 像素缓存估算不包含浏览器内部开销或仍被图表引用的位图。请按需降低 pixelRatio，避免频繁栅格化大量不同的卡片。

## 本地开发

源码包包含预编译 dist。推荐 Node.js 20 或更高版本。开发依赖固定为 TypeScript 6.0.3 和 ECharts 6.1.0。

```sh
npm install
npm test
npm pack
```

- npm test 会先构建，再运行 Node 测试，使用模拟 DOM 验证生命周期、缓存、降级和异常处理。
- 安装依赖并构建后，在浏览器打开 `examples/index.html` 运行交互示例。修改 `examples/demo.ts` 或样式后，运行 `npm run build` 刷新脚本和源码面板。构建会使用 ECharts 和本扩展的公开类型做严格检查。
- 运行 `npm run build:pages` 后可打开 `_site/index.html` 预览发布版本。推送到 main 时，GitHub Actions 会运行测试，并把示例、扩展和 ECharts 一起部署到 GitHub Pages。
- 打开 test/browser.html 运行真实浏览器检查。支持的浏览器会验证标签尺寸、PNG 像素、切换、竞争更新、饼图、散点图、SVG 和资源释放。不支持时仅检查原生回退。
- src/index.ts 为单入口实现，build.mjs 使用 TypeScript 输出 ESM、CommonJS、全局脚本和声明文件。

MIT · 独立扩展，与 Apache 软件基金会无官方隶属关系。
