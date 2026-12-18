# echarts-html-label

[简体中文](README.md) · **English** · [Examples](https://susiwen8.github.io/echarts-html-label/en/) · [Frameworks](https://susiwen8.github.io/echarts-html-label/en/frameworks.html) · [Templates and benchmarks](https://susiwen8.github.io/echarts-html-label/en/benchmark.html)

Use CSS to lay out series and component labels on Apache ECharts 6 canvas charts. The extension paints HTML snapshots into the chart and keeps the native labels when HTML-in-Canvas is unavailable. Snapshots are the default. Choose live or auto for interactive controls.

This standalone TypeScript package ships ESM, CommonJS, browser globals and type declarations. The core needs only ECharts at runtime. Version 0.1.0 is a preview available from GitHub. It has not been published to npm.

## Explore the gallery

[All 24 examples](https://susiwen8.github.io/echarts-html-label/en/) share one gallery. Copy the URL to share a chart or switch languages in the header to keep the same example. **View source** opens the TypeScript at the selected chart configuration. You can also inspect and copy the compiled JavaScript or CSS. The collision example uses `avoidance.ts`, the other featured examples use `scenes.ts` and the remaining charts use `demo.ts`.

- [Character network](https://susiwen8.github.io/echarts-html-label/en/#people) uses inline SVG portraits, team cards and relationship badges. Select a character to highlight direct connections and select again to reset.
- [Stock treemap](https://susiwen8.github.io/echarts-html-label/en/#stocks) uses simulated prices and market caps for 16 stocks across four sectors. Red indicates gains and green indicates losses. Tile details adapt to the space available.
- [KPI dashboard](https://susiwen8.github.io/echarts-html-label/en/#kpi) combines four metrics, a sales trend and orders by channel. **Update data** switches between two sample weeks.
- [Collision avoidance](https://susiwen8.github.io/echarts-html-label/en/#avoidance) lets you inspect overlapping labels, their new positions and layout time.
- [Bar](https://susiwen8.github.io/echarts-html-label/en/#bar) uses a dataset with named dimensions. Hover or click to change state. **Update first item** redraws only that row’s four states. Compare with the [donut](https://susiwen8.github.io/echarts-html-label/en/#pie), [scatter](https://susiwen8.github.io/echarts-html-label/en/#scatter), [interactive](https://susiwen8.github.io/echarts-html-label/en/#interactive) and [combined](https://susiwen8.github.io/echarts-html-label/en/#components) examples.

Switch between HTML snapshots and native rich text, render again to inspect cache hits, or export a 3× PNG.

## Live demos

Try [editable bars](https://susiwen8.github.io/echarts-html-label/en/lab.html#edit), a [simulated stock feed](https://susiwen8.github.io/echarts-html-label/en/lab.html#market), an [expandable team](https://susiwen8.github.io/echarts-html-label/en/lab.html#org) and [chart morphs](https://susiwen8.github.io/echarts-html-label/en/lab.html#morph). Edit a quarterly target with Enter, or use Escape to cancel. The stock feed runs locally and pauses while the page is hidden.

The morph example uses ECharts Universal Transition for paths and a persistent scatter series for the HTML controls. Focus a label and press Left or Right to keep the same button while changing chart types. The example computes the label positions for these three layouts. Browsers without live drawing get ordinary chart text and controls below the chart.

## Installation

Install from GitHub. Omit `echarts@6` if it is already installed.

```sh
npm install echarts@6 github:susiwen8/echarts-html-label
```

Alternatively, run `npm install` and `npm pack` in the checkout. Copy the tarball into your application directory and run the following command.

```sh
npm install echarts@6 ./echarts-html-label-0.1.0.tgz
```

## Snapshot, live and automatic labels

[Compare modes](https://susiwen8.github.io/echarts-html-label/en/modes.html#auto) with the same four labels. Set `htmlMode` on a label, an imperative rule, top-level `htmlLabels` or the options passed to `createHtmlLabels`. A label or rule takes precedence.

- `snapshot` (default) keeps the existing bitmap pipeline. No label DOM survives capture.
- `live` retains a drawable child canvas and its DOM in the chart layer. The same surface supplies the ZRender image, including PNG exports. Browser paint events update it. Use stable renderers and return the optional previous element to preserve focus on the same text host and row. Framework adapters mount until replacement or disposal. A new component render can reset its state.
- `auto` retains form controls, links, focusable or editable elements, button roles, framework adapters and nodes marked `data-ehl-live`. Other labels use snapshots. Detection runs the formatter to inspect its output. This policy is specific to this extension.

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

Register `echarts.use(install)` before initialization. Live and auto use post-layout text hosts and need native label visibility. `maxLiveLabels` defaults to 64 per chart. Auto uses snapshots above this cap or without geometry support. Explicit live overflow or unavailable geometry keeps native text. Without HTML-in-Canvas the usual native fallback applies. Live surfaces use the batch byte budget, stay out of the bitmap LRU and count toward `result.live`. Reserve enough space for dynamic content. Submit again when intrinsic size changes. State-specific overrides and the large-scatter viewport atlas remain snapshots. Await label readiness before export.

## Declarative labels

Register `echarts.use(install)` once before initialization. For modular builds, use `use` from `echarts/core` and register the chart types, components and `CanvasRenderer` you need. Call the synchronous `chart.setOption` as usual. The extension reads the data and text elements during the ECharts update cycle. It leaves instance methods intact, uses the existing canvas and makes no second option submission.

```ts
import * as echarts from 'echarts';
import { install, htmlLabel, whenHtmlLabelsReady, type HtmlEChartsOption } from 'echarts-html-label';

echarts.use(install);
const chart = echarts.init(document.getElementById('chart')!);
const option: HtmlEChartsOption = {
  animation: false,
  xAxis: { type: 'category', data: ['Hangzhou', 'Shanghai'] },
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

`htmlLabel({...})` sets `show: true` and `renderMode: 'html'` and works with `echarts.EChartsOption`. With `HtmlEChartsOption` you can also write `label: { show: true, renderMode: 'html', htmlFormatter: p => p.name }` directly. Merge `label: { renderMode: 'native' }` to turn it off.

| Series label option | Behavior |
| --- | --- |
| `formatter` | Native text for unsupported browsers, SVG, failed snapshots or a null result. |
| `htmlFormatter` | Synchronously return a fresh, detached HTMLElement, a plain string, a component snapshot or null. Strings use `textContent`. Parameters include the current item, original `dataIndex`, `encoded` and `state`. |
| `htmlCache` | Automatic caching is off by default. Use `'auto'` for identity and parameter based reuse. Keep the function reference stable. Explicit `false` also disables manual keys. |
| `htmlKey`, `htmlVersion` | A key function returns a string or number. Include every component and content dependency. Change the key or version when the theme or language changes. |
| `htmlWidth`, `htmlHeight` | Positive integer CSS pixels. Omit to measure content. |
| `htmlVisible`, `htmlFilter`, `htmlPriority` | Equivalent to rule fields `visible`, `filter` and `priority`. Evaluated once per item before rendering its states. |
| `htmlLayout` | Set `{avoidOverlap: true}` to use measured bounds for collision avoidance. |
| `htmlPlaceholder` | Native text while rendering by default. Choose `'hidden'` or `'previous'`. The latter requires the same series, renderer and text element. |

Only existing visible text elements are eligible. Large and progressive rendering are skipped. ECharts owns layout, so geometry such as pie leader lines is not fully recomputed for asynchronous measurements.

`emphasis.label`, `select.label` and `blur.label` can each supply an `htmlFormatter`. Otherwise they use the normal snapshot. Override a state with its native formatter or `renderMode: 'native'`. DOM events and framework subscriptions do not survive capture.

Merge, resize, dataZoom and lazyUpdate keep their native semantics. Before export, await `whenHtmlLabelsReady(chart)`. It follows the latest update, reports the mode, rendered and reused counts and optional item errors, and waits only for labels. Wait separately for chart animations. Unsupported browsers skip HTML factories and component mounting.

The default budget is 5,000 rows, 512 new snapshots and 32 MiB per batch. Excess items keep their native labels. Customize the limits in top-level `htmlLabels`. Avoid managing the same label with both APIs.

### Reuse rules across APIs

The [combined chart](https://susiwen8.github.io/echarts-html-label/en/#components) uses top-level `htmlLabels.rules` for the title, subtitle, legend, axes, mark points and mark lines. It accepts the same `LabelRule[]` as the imperative controller. A matching series and label role rule takes precedence over an inline `htmlFormatter`. Avoid duplicate rules. Pass an empty array to remove top-level rules.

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
  title: { text: 'Sales' }, xAxis: { type: 'category', data: ['A', 'B'] }, yAxis: {},
  series: [{ type: 'bar', label: { show: true }, data: [10, 35] }]
};
const budget = { maxLabels: 80, maxCacheEntries: 128 };

// Declarative
chart.setOption({ ...option, htmlLabels: { ...budget, rules } });
await whenHtmlLabelsReady(chart);

// Use the same rules on a separate chart for the imperative example.
const labels = createHtmlLabels(otherChart, { ...budget, afterLayout: true });
await labels.setOption(option, rules);
// Call labels.dispose() before disposing otherChart.
```

Both the declarative API and imperative `afterLayout: true` use data and text elements after layout, including transformed datasets, numeric ticks, child nodes and specialized label roles. Enable native labels explicitly, for example `label.show: true`, to provide a fallback. Imperative post-layout updates disable lazyUpdate for that call to access geometry immediately. Register `install` before initialization for automatic zoom, legend and resize updates. Without registration the imperative post-layout path runs only on explicit submissions.

Simple imperative series normally generate rich text snapshots before submission and support incremental updates. A specialized series, derived dataset, explicit `labelRole` or `placeholder` switches the entire batch to post-layout rendering. Edit the original dataset and let ECharts recompute derived data.

### Supported series and label roles

| Series | Options | Details |
| --- | --- | --- |
| bar, pie, scatter, line | label | Lines require visible symbols. |
| [graph](https://susiwen8.github.io/echarts-html-label/en/#graph), [sankey](https://susiwen8.github.io/echarts-html-label/en/#sankey) | label, edgeLabel | Separate node and edge snapshots with measured collision bounds. |
| tree, chord | label | Node labels. |
| heatmap, [calendar heatmap](https://susiwen8.github.io/echarts-html-label/en/#calendar) | label | One item per Cartesian or calendar cell. Geographic heatmaps without individual labels are excluded. |
| funnel, sunburst, lines | label | Labels on blocks, sectors and paths. |
| treemap | label, upperLabel | Configure leaves and parent regions separately. The virtual root is skipped. Use `availableWidth` and `availableHeight` to simplify a tile or return null. |
| map, effectScatter, pictorialBar | label | Native labels inside regions or groups. The map uses fictitious GeoJSON. |
| radar | label | One call per visible indicator. `value` retains the full item. `dimensionIndex`, `indicatorName` and `dimensionValue` identify the indicator. |
| gauge | title, detail | Name and reading. Animated detail values stay native when chart animation and `detail.valueAnimation` are on. |

`labelRole` identifies the option in callbacks. Manual keys are isolated by role and radar indicator. Include dimensions, content and theme dependencies or use automatic caching. Radar matching follows indicator order. Gauges use data rows and visible titles and readings. Missing or inconsistent elements keep native labels. ECharts 6 model, component view, annotation and group details are isolated in `src/hosts.ts`, with separate adapters for ticks and scatter viewports.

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

### Edge labels and collision avoidance

The [network](https://susiwen8.github.io/echarts-html-label/en/#people) labels relationships, the [Sankey](https://susiwen8.github.io/echarts-html-label/en/#sankey) shows each flow’s share of income and the [scatter plot](https://susiwen8.github.io/echarts-html-label/en/#scatter) prioritizes larger audiences. The gallery reports moved and hidden labels.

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

- Graph and Sankey support series-level `edgeLabel` with or without node labels. For imperative usage pass `{ seriesIndex: 0, labelRole: 'edgeLabel', render: relation, htmlLayout: {avoidOverlap: true} }` and enable `edgeLabel.show`. To hide a single link label use `links[i].label.show` for graph and `links[i].edgeLabel.show` for Sankey.
- Edges have `dataType: 'edge'` and `labelRole: 'edgeLabel'`. The index refers to the link dataset. `data` is the original link. `edge.source` and `edge.target` retain the original names or indices. Nodes and links have separate bitmap keys and counts within the shared budget.
- The [interactive example](https://susiwen8.github.io/echarts-html-label/en/#avoidance) uses 50 to 1,000 reproducible stations. Adjust spacing, directions and priority at the same zoom level. Inspect bounds and movement paths.
- Enable `htmlLayout.diagnostics` only for debugging. Read `result.layout?.diagnostics.elapsedMs` for layout time excluding snapshots and drawing. Each opted-in entry in `placements` has `componentIndex`, `dataIndex`, `original` and `placed` in canvas CSS pixels. Hidden entries have `placed: null`. These records are omitted by default.
- Both APIs opt in via `htmlLayout`, which selects post-layout rendering. Measured axis-aligned bounds include rotated labels. Fixed HTML cards occupy space first. Other labels are placed by descending priority with stable ties. `htmlPriority` or rule `priority` overrides `htmlLayout.priority` and also controls budget allocation.
- Placement tries current, top, bottom, right and left in order. Override `candidates` or use `['current']`. The default `gap` is 4 CSS pixels. `maxShift` allows extra outward movement in each direction and defaults to 0. If nothing fits, the label hides unless `overflow: 'keep'` preserves its original position.
- `whenHtmlLabelsReady(chart)` and controller results report `layout.moved` and `layout.hidden`. Animation completion and graph roaming reuse bitmaps for placement. Existing leader lines move or hide with their labels. Changing settings restores original offsets and visibility.
- Collision checks cover HTML labels in the same batch and canvas bounds. Native text, lines and arbitrary shapes are excluded. No new leader lines are created. Crossings and intermediate-frame overlaps can still occur. Unsupported browsers keep native layout.

## Imperative API

An auxiliary canvas produces bitmaps on paint. Pass the full option to the asynchronous controller and wait before export. Use the original chart for events, resize and dispatchAction.

```ts
import * as echarts from 'echarts';
import { createHtmlLabels, type LabelRule } from 'echarts-html-label';

const chart = echarts.init(document.getElementById('chart')!, undefined, {
  renderer: 'canvas'
});
const labels = createHtmlLabels(chart, { pixelRatio: 3 });
const option: echarts.EChartsOption = {
  animation: false,
  xAxis: { type: 'category', data: ['Hangzhou', 'Shanghai'] },
  yAxis: { type: 'value', max: 150 },
  series: [{
    type: 'bar',
    data: [{ name: 'Hangzhou', value: 90 }, { name: 'Shanghai', value: 110 }],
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
// On unmount call labels.dispose() and then chart.dispose().
```

Give the chart container a width and height. For a script-tag setup, load `echarts.min.js` followed by `dist/echarts-html-label.global.js`. Use `createHtmlLabels` and `supportsHtmlLabels` from `window.EChartsHtmlLabel`.

## Datasets and incremental updates

Reuse `chart` and `labels` from the previous example. Send a complete row per change. The controller manages rich text image fragments.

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
  dataset: { source: [['city', 'users'], ['Hangzhou', 90], ['Shanghai', 110]] },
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
  { datasetIndex: 0, dataIndex: 1, data: ['Shanghai', 125] }
]);
console.log(changed.rendered, changed.reused, changed.issues);
```

- Static datasets support array rows, object rows, column-oriented objects, `seriesLayoutBy: 'row'`, `sourceHeader`, `dimensions`, `datasetId` and `datasetIndex`. Use names or indices in `encode`. Supported series include bar, line, scatter, effectScatter and pie. Specify mappings explicitly for shared datasets, horizontal axes or complex dimensions.
- For HTML-enabled series the extension converts static rows to items with `value` and preserves the dataset. Extension callbacks receive the original object row in `params.data`. ECharts events and formatters receive the converted item. Use the controller to keep both in sync.
- `updateData` starts from the last successfully submitted original option. Use `{seriesIndex, dataIndex, data}` or `{datasetIndex, dataIndex, data}`. Indices are zero-based and exclude headers. Pass complete objects for column-oriented data and complete arrays for transposed data. If several series interpret the same dataset with conflicting headers or orientations, use a full `setOption`.
- Pending patches merge, with the latest edit winning at each position. A full submission replaces pending patches. Incremental updates reuse bitmaps but still scan candidates and call ECharts. Submit the full option for inserts, deletes, reordering or template changes.

## Vue, React and Svelte component snapshots

[Compare frameworks and APIs](https://susiwen8.github.io/echarts-html-label/en/frameworks.html) or build the site and open `_site/en/frameworks.html`. The demo compiles real Vue SFC, React TSX and Svelte components. Open **View source** and select `main.ts` for the active integration.

Each adapter is an optional subpath. The core loads no framework. Install only what you use, including the matching major version of `react-dom` for React. The following examples assume `labels = createHtmlLabels(chart)` and an option with numeric data and native fallback labels.

### Vue 3.3+

```ts
import { vueLabel } from 'echarts-html-label/vue';
import Sales from './Sales.vue';

const render = vueLabel(Sales, p => ({ amount: Number(p.value) }));
await labels.setOption(option, { render, cache: 'auto' });
```

[Sales.vue](examples/frameworks/Sales.vue) uses `defineProps`, computed values and scoped CSS. Uncached labels in a batch share one temporary app. Teleport renders into drawable canvas children.

### React 18 and 19

```tsx
import { reactLabel } from 'echarts-html-label/react';
import Sales from './Sales';

const render = reactLabel(p => <Sales amount={Number(p.value)} />);
await labels.setOption(option, { render, cache: 'auto' });
```

[Sales.tsx](examples/frameworks/Sales.tsx) uses a Hook inside the component. Return JSX from the callback and keep Hooks inside components. Each batch uses a shared root and portals. Measurement waits for commit. Error boundaries isolate individual labels.

### Svelte 5

```ts
import { svelteLabel } from 'echarts-html-label/svelte';
import Sales from './Sales.svelte';

const render = svelteLabel(Sales, p => ({ amount: Number(p.value) }));
await labels.setOption(option, { render, cache: 'auto' });
```

[Sales.svelte](examples/frameworks/Sales.svelte) uses `$props` and `$derived`. Each cache miss calls `mount` on its container. The batch shares a single `tick` and unmounts each component after capture.

### Lifecycle and limits

- Callbacks are synchronous. Return null to keep native text. Standard labels and `createViewportLabels` share the snapshot pipeline. Use `Point` for viewport callbacks.
- Capability detection, visibility checks and cache lookups precede mounting. Without `drawElementImage` the factory is skipped and native options remain intact. Temporary components leave no live controls over the chart.
- By default the extension waits for fonts and image decoding after DOM commit, then draws the snapshot. Cleanup also runs on cancellation, timeout and budget exhaustion. Prepare data before submission. Internal requests, asynchronous components or animations may still be pending at capture.
- Temporary roots do not inherit React Context, Vue injection, Svelte context or chart ancestor styles. Pass theme and language as props. Event handlers and subscriptions end at teardown.
- Define stable renderers outside the update loop and use `cache: 'auto'`. Submit changes with `updateData` or `setOption`. Update `version` or a key for external dependencies. Include the framework, component and inputs in manual keys. Wait for readiness before `chart.getDataURL()`.
- The [adapter definitions](examples/frameworks/labels.tsx) and [chart integration](examples/frameworks/main.ts) are bundled only for this page.

## Built-in label templates

[Templates and benchmarks](https://susiwen8.github.io/echarts-html-label/en/benchmark.html) includes ten previews and copyable TypeScript. Import templates and the viewport controller independently. With script tags, load ECharts first, then `dist/templates.global.js` and `dist/viewport.global.js`. Their globals are `EChartsLabelTemplates` and `EChartsViewportLabels`.

```ts
import { trend, kpi } from 'echarts-html-label/templates';

await labels.setOption(option, {
  render: p => trend(Number(p.value)),
  states: { emphasis: p => kpi(p.name, String(p.value)) }
});
```

Each call creates a fresh element. Pass `color`, `background` or `document` in the final style object. For an iframe use the document that owns the chart. Input strings are plain text.

| Factory | Usage |
| --- | --- |
| badge | `badge('Done')` |
| trend | `trend(-2.5)` shows a 2.5% decline. Override with `{unit: 'pt'}`. |
| progress | `progress(85)` clamps the value to 0–100. |
| avatar | `avatar('Lee')` uses the first character. For an image pass `{src}`. Cross-origin images need anonymous CORS. |
| sparkline | `sparkline([12, 17, 15, 23])` creates an SVG trend line. |
| ranking | `ranking(2, 'Search')` highlights the top three. |
| table | `table([['Visits', 280], ['Conversions', 32]])` |
| kpi | `kpi('Orders', 136, {delta: 8})` |
| markdown | Supports bold, italic, inline code and newlines. Links and HTML stay literal. |
| math | `math('x_{12} + y^2')` uses MathML for simple subscripts and superscripts. Full LaTeX is unsupported. |

## Large scatter plots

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
// Call view.dispose() before disposing the chart.
```

- Each controller follows one canvas scatter series with two Cartesian value axes. It handles dataZoom, reversed axes, hidden legends and resize. It reads ECharts 6 series and coordinate models. Unsupported environments keep the original chart. Turn off native series labels to avoid double text.
- Data or viewport changes trigger a scan of processed data. Offscreen points are excluded. A screen grid selects candidates, favoring points near cell centers by default. Priority and spacing resolve collisions. Only uncached winners create templates. Silent ZRender Image elements reference regions of an offscreen atlas without modifying series options.
- Fixed `width` and `height` are CSS pixels and clip overflow. Default `gap` is 6 and `maxLabels` is 120, subject to atlas capacity. If visible points exceed the effective limit, an optional `compact` renderer uses a separate cache.
- Measurement containers and allocated atlas slots are reused. Atlas limits default to 512 entries and 16 MiB via `maxCacheEntries` and `maxBytes`. Temporary canvases count separately. Default keys include the original index and x/y values. Set `key` to share images. For external changes call `view.clearCache()` then `await view.refresh()`.
- `whenReady()` resolves to statistics. `refresh()` repeats selection while preserving the cache. Zoom cancels stale work. `getStats()` reports visible, selected, rendered, reused and failed counts, elapsed time and estimated RGBA atlas bytes.
- Viewport images use final coordinates. They do not track individual transitions, interaction states or custom offsets. Use `createHtmlLabels` for per-element behavior.
- The benchmark uses seeded sets of 100, 500, 1,000, 5,000 and 10,000 points. Warm hits use a repeated viewport. Zoom FPS covers 24 updates including chart and label waits. Compare selected label counts as well as point counts, viewport, hardware and `large` mode.

## Migrating from DOM Overlay

Legacy overlay options have been removed. Choose live for in-canvas controls. Remove `interactive`, `observeSize`, `layout` and `anchor` from rules and drop imports of `LayoutOptions` and `ImageOptions`. Legacy JavaScript fields are ignored. Resubmit the option when content or size changes.

- The [interactive example](https://susiwen8.github.io/echarts-html-label/en/#interactive) uses `chart.on('click', 'series.scatter', handler)` for point selection and `series.labelLayout.hideOverlap` for overlaps. Drag the slider to see ticks and labels change.
- Both controller-level `getDataURL()` methods were removed. Await `labels.whenReady()` or `view.whenReady()`, then call `chart.getDataURL({pixelRatio: 3})`. Declarative charts use `await whenHtmlLabelsReady(chart)`.
- The viewport controller no longer allocates an overlay canvas. Use `atlasBytes` for atlas memory. The `layerBytes` statistic has been removed.

## Numeric axis ticks

Set `ticks: 'auto'` on a value xAxis or yAxis. The extension submits native ticks first, reads computed values, then asynchronously paints and silently merges axis labels. Zoom and resize refresh changed ticks without resetting the slider. Callback `value` is numeric and `dataIndex` is the current tick index. Use the value as a key if it fully determines the label.

The pre-layout path uses ECharts 6 axis and scale APIs tested on 6.0.0 and 6.1.0. Missing APIs retain native ticks. Time and log axes are unsupported. The second batch uses the remaining row, bitmap and byte budgets with batch-level fallback. The initial submission disables lazyUpdate to read geometry. After programmatic zoom use `await labels.whenReady()`. ECharts signals animation completion through `finished`.

## Component labels

The [combined chart](https://susiwen8.github.io/echarts-html-label/en/#components) demonstrates a category axis, legend, title, subtitle, mark point and target line. Select the legend to toggle the series. Modular builds need the chart types, components and CanvasRenderer.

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
  title: { text: 'New users by channel' },
  legend: { data: ['Users'], right: 12 },
  xAxis: { type: 'category', data: ['Search', 'Feed', 'Referrals'] },
  yAxis: { type: 'value' },
  series: [{
    type: 'line', name: 'Users', data: [830, 620, 910],
    markLine: { data: [{ name: 'Target', yAxis: 700 }], label: { formatter: 'Target 700' } }
  }]
}, rules, { notMerge: true });
```

| Target | Data and behavior |
| --- | --- |
| series (default) | Standard series labels with emphasis, select and blur states. |
| xAxis / yAxis | Explicit category data as strings, numbers or objects with value. Duplicate names use the first matching template. ECharts controls tick intervals and zoom. |
| legend | Reads legend.data first, then series names or pie and funnel item names. Original names and selection behavior are preserved. |
| title / subtext | Configure title.text and title.subtext separately on the same component. |
| markPoint / markLine | Reads annotation data from the series. Lines support single entries or endpoint pairs. The first endpoint configures the label and callbacks receive the full pair. |

Series and components share batches, budgets, priority and error handling. Cache entries are isolated by target and index. Components generate only normal-state images. ECharts handles legend selection without recoloring snapshot pixels. Omitted rules preserve native components. Resubmit complete options with an empty rule list to restore native text.

Pre-layout snapshots cannot predict derived categories or computed statistics such as maximum and average. Annotation callbacks take the first non-null value among `value`, `yAxis`, `xAxis` and `coord`. Supply explicit values or return null to let ECharts handle them.

## API

| Call | Effect |
| --- | --- |
| `supportsHtmlLabels(document?)` | Checks for drawable canvas content and `drawElementImage`. Actual drawing can still fail and fall back. |
| `createHtmlLabels(chart, options?)` | Create and reuse one controller per chart. |
| `await labels.setOption(option, ruleOrRules?, setOptionOptions?)` | Accepts a rule, a list or an empty list for native rendering. The third argument goes to ECharts. Use one rule per target, index and role. Series labels and annotations can coexist. |
| `await labels.updateData(patches, setOptionOptions?)` | Replace existing rows and return the same result type as setOption. |
| `await labels.whenReady()` | Wait for pending submissions and numeric tick painting. |
| `labels.clearCache()` | Clear bitmaps and cancel pending updates. |
| `labels.getCacheStats()` | Return LRU `entries` and estimated RGBA `bytes`. |
| `labels.dispose()` | Cancel updates and clear caches. The chart stays alive. Disposed controllers cannot be reused. |

### Rules

| Field | Behavior |
| --- | --- |
| target | Defaults to series. |
| ticks | Use `'auto'` to follow numeric axis ticks. |
| componentIndex | Zero-based axis, legend or title component index. Defaults to 0. |
| seriesIndex | Series index for series labels, mark points or mark lines. Defaults to 0. A single series object is supported. |
| render(params) | Synchronously return a fresh detached element, plain string, component snapshot or null for native text. |
| width / height | Positive integers in CSS pixels. Omit for batched measurement. Fixed dimensions clip overflow. |
| states | Pre-render separate emphasis, select and blur images. ECharts settings such as focus and selectedMode control transitions. |
| key(params) | String or finite number. The same series, state, version, dimensions and key can share a bitmap. Manual keys override automatic keys. |
| cache | `'auto'` reuses the renderer, index and serializable arguments. `false` disables caching and deduplication. Without a key or automatic caching labels redraw every time. |
| version | String or number. Change for external variables, themes or custom CSS. |
| labelRole | label, edgeLabel, upperLabel, title or detail. Gauges default to detail, other series to label. |
| htmlLayout | Same as declarative usage. Collision avoidance selects post-layout rendering. |
| placeholder | Corresponds to htmlPlaceholder. Choose native, hidden or previous. |
| filter / visible | False keeps native text without using budget. Use visible for custom viewport checks. |
| priority | Finite number. Larger values win and ties preserve input order. |

Non-series components have `seriesIndex: -1`. For series and annotations, `componentIndex` equals the owning series index. Callback fields include `target`, `componentIndex`, `seriesIndex`, `dataIndex`, `name`, `data`, `value`, `dimensionNames`, `encoded` and `state`. For example, `encoded.y[0]` is the first value mapped to the y-axis. Filtering and priority run per row. Rendering and key generation run per state. Use `textContent` for external data in trusted templates.

Automatic caching works best with stable pure functions. Manual keys must include all visual inputs. Font success or failure clears caches. The next submission also checks viewport size, effective DPR, color scheme and the class, style, lang, dir and data-theme attributes on the root, body and chart container. Change `version` or call `clearCache()` for stylesheet changes, closed-over values and replaced images at the same URL.

### Controller options

| Option | Default | Behavior |
| --- | --- | --- |
| afterLayout | Automatic | Set true to process the entire batch after layout. Imperative controller only. |
| pixelRatio | Device ratio capped at 3 | Positive number up to 8 inclusive. Aim for at least the export ratio. |
| maxLabels | 5000 | Maximum HTML rows per batch. Previously 200. |
| maxUniqueLabels | 512 | New bitmaps per batch. States count separately. Cache hits and duplicates do not consume this allowance. |
| maxCacheEntries | 512 | LRU capacity. Zero disables cross-batch caching while retaining within-batch reuse. |
| maxBytes | 33554432 | Estimated limit applied separately to batch bitmaps, temporary canvas and LRU. |
| waitForAssets | true | Wait for document fonts and img decoding before measurement. Preload backgrounds and custom asynchronous content. |
| timeoutMs | 2500 | Separate timeouts in milliseconds for assets and paint. |
| overflowStrategy | partial | Fall back only for failed or over-budget items. With priority and no scorer, prefer numeric value mapping, y mapping or scalar value. Use fallback for whole-batch fallback. |

### Updates and errors

`rendered` counts new bitmaps and `reused` counts reuse. Five rows with four states initially need 20 bitmaps. With caching a one-row change typically draws four and reuses 16. Any successful HTML label sets `mode` to `html`. For failures or exhausted budgets, `issues` records target, component and series indices, data index, state, reason and exception. Hidden, filtered and intentionally skipped items are excluded. Unspecified states follow ECharts inheritance.

Full fallback sets `mode` to `native`. Possible reasons include `disabled`, `unsupported`, `empty`, `limit`, `timeout` and `error`. A shared paint timeout affects all unfinished images in that batch. Errors from the original `chart.setOption` propagate.

Superseded uncommitted updates return `cancelled`. Keep original data, avoid mutating controller options and never use transformed `chart.getOption()` as a template. Normal ECharts merge rules apply. Consider `notMerge: true` when changing chart types or series order. With animation or lazyUpdate, wait for `finished` before export as well.

## Compatibility and limitations

- The compatibility suite targets ECharts 6.0.0 and 6.1.0. SVG, DOM-free environments and unsupported browsers retain native options. Specify `label.show` and `formatter` for fallback.
- Rules only affect their targets. Series accept scalar values, arrays and objects with `value`. Hidden labels, null and `'-'` remain unchanged. Pre-layout rendering does not expand transforms, typed arrays or tree descendants. It skips explicitly deselected legend items and ordinary scatter or line points outside explicit numeric axis bounds. For pre-layout filtering after zoom, update `visible` and resubmit.
- ECharts rich text image fragments carry bitmaps and preserve chart-level layout and events. Reserve the `htmlTile` rich text style name. Inner DOM events are unavailable.
- The auxiliary canvas temporarily mounts under document.body. Use global classes or inline styles without chart ancestor selectors. Browser painting and origin restrictions apply. Reserve internal padding for shadows.
- Natural layout and children with explicit widths support automatic sizing. Absolutely positioned children need explicit dimensions. Either bitmap side above 8,192 pixels triggers fallback. Filter high-frequency datasets to key items.
- Pixel estimates exclude browser overhead and images still referenced by the chart. Reduce pixelRatio when needed and avoid constantly rasterizing many distinct cards.

## Local development

The repository includes prebuilt dist files. Use Node.js 20 or later. Development versions include TypeScript 6.0.3, ECharts 6.1.0 and esbuild 0.28.2.

```sh
npm install
npm test
npm pack
```

- `npm test` builds the package, checks both example locales against public types and runs Node tests for lifecycle, caching, fallback and errors.
- Open `examples/en/index.html` after `npm run build`. Edit the shared sources in `examples/` and update `examples/en.json` when adding copy. Rebuild to refresh the compiled examples and embedded source. Generated files under `examples/en/` are disposable.
- `npm run build:pages` prepares `_site/index.html` and `_site/en/index.html`. Pushes to main deploy both locales after the GitHub Actions checks pass.
- Open `test/browser.html` for label sizing, PNG pixels, mode switches, racing updates, pie, scatter, SVG and cleanup. Unsupported browsers exercise fallback.
- Install `npm install --no-save --package-lock=false playwright@1.62.0` and run `node test/run-browser.cjs chrome` with Chrome installed. Chrome must pass native drawing and forced fallback. Other browser engines follow capability detection.
- `src/index.ts` is the public entry point. `viewport.ts` passes atlas images to ZRender. `ticks.ts` adapts axis models. TypeScript emits ESM and declarations. esbuild bundles CommonJS and browser scripts.

### Compatibility and memory regression tests

- Chrome tests both ECharts versions for host version, types, Node behavior, browser behavior and 60 seconds of animation stress. ECharts 6.1.0 also runs on Chromium, Firefox and WebKit.
- `test/parity.html` covers components, transformed datasets and native restoration. `test/series.html` compares parameters, snapshot pixels and resize caching between APIs.
- Run `npm run test:stress -- 180` with Playwright. After warm-up, the test alternates animated updates, cancellations, resize, atlas rendering and disposal. Chrome DevTools Protocol forces garbage collection every 15 seconds and at the end. Manual Pages runs accept `stress_seconds` and default to 600 seconds.
- Disposed charts, controllers and sampled templates must be collectible. Growth of 12 MiB in JS heap, 150 DOM nodes or 40 listeners relative to the warm baseline fails the check. These limits cannot rule out GPU retention or slower growth.
- Open `test/stress.html?seconds=180` to exercise animation and lifecycle without forced collection.

MIT · Independent extension with no official affiliation with the Apache Software Foundation.
