import type { EChartsOption } from 'echarts';
import { type Style } from './hosts.js';
import type { Chart, Options, UpdateOptions, LabelRenderer, LabelRule, LabelState, Result } from './index.js';
import { createEngine } from './engine.js';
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
declare const labelTypes: readonly ["bar", "line", "scatter", "pie", "graph", "tree", "sankey", "heatmap", "funnel", "sunburst", "chord", "lines", "treemap", "map", "effectScatter", "pictorialBar", "radar"];
type NativeSeries = Exclude<NonNullable<EChartsOption['series']>, unknown[]>;
type Supported = Extract<NativeSeries, {
    type?: typeof labelTypes[number];
}>;
type Gauge = Extract<NativeSeries, {
    type?: 'gauge';
}>;
type State = Exclude<LabelState, 'normal'>;
type EdgeLabels<S> = S extends {
    type?: 'graph' | 'sankey';
} ? {
    edgeLabel?: HtmlLabelFields;
} : {};
type WithLabels<S> = S extends Gauge ? S & {
    title?: HtmlLabelFields;
    detail?: HtmlLabelFields;
} : S extends Supported ? S & EdgeLabels<S> & {
    label?: HtmlLabelFields;
} & (S extends {
    type?: 'treemap';
} ? {
    upperLabel?: HtmlLabelFields;
} : {}) & {
    [K in State]?: EdgeLabels<S> & {
        label?: HtmlLabelFields;
    } & (S extends {
        type?: 'treemap';
    } ? {
        upperLabel?: HtmlLabelFields;
    } : {});
} : S;
type Series = WithLabels<NativeSeries>;
export type HtmlEChartsOption = Omit<EChartsOption, 'series'> & {
    series?: Series | Series[];
    htmlLabels?: Omit<Options, 'afterLayout'> & {
        rules?: LabelRule[];
    };
};
/** A typed label usable inside a standard EChartsOption. */
export declare function htmlLabel<T extends NonNullable<Supported['label'] | Extract<Supported, {
    type?: 'graph' | 'sankey';
}>['edgeLabel'] | Gauge['title'] | Gauge['detail']> & HtmlLabelFields>(config: T & {
    htmlFormatter: LabelRenderer;
    renderMode?: 'html';
}): {
    show: boolean;
} & T & {
    renderMode: "html";
    htmlFormatter: LabelRenderer;
};
interface Registers {
    registerPostUpdate(cb: (model: unknown, api: unknown) => void): void;
    registerUpdateLifecycle(name: 'series:beforeupdate', cb: (model: unknown, api: {
        getZr(): object;
    }) => void): void;
}
type Engine = ReturnType<typeof createEngine>;
export declare function layoutController(chart: Chart, engine: Engine): {
    available: () => boolean;
    submit: (option: Style, rules: LabelRule[], opts?: UpdateOptions) => Promise<Result>;
    ready: () => Promise<Result | undefined>;
    cancel: () => void;
    release: () => void;
};
/** Register before echarts.init. Nothing is attached to the chart prototype. */
export declare function install(registers: Registers): void;
/** Wait across the next ECharts frame (including lazyUpdate) and superseding jobs. */
export declare function whenHtmlLabelsReady(chart: Pick<Chart, 'getDom' | 'getZr' | 'isDisposed'>): Promise<Result>;
export {};
