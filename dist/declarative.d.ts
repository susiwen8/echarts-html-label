import type { EChartsOption } from 'echarts';
import type { Chart, LabelParams, LabelRenderer, LabelRule, LabelState, Result } from './index.js';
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
declare const labelTypes: readonly ["bar", "line", "scatter", "pie", "graph", "tree", "sankey", "heatmap", "funnel", "sunburst", "chord", "lines", "treemap", "map", "effectScatter", "pictorialBar", "radar"];
type NativeSeries = Exclude<NonNullable<EChartsOption['series']>, unknown[]>;
type Supported = Extract<NativeSeries, {
    type?: typeof labelTypes[number];
}>;
type Gauge = Extract<NativeSeries, {
    type?: 'gauge';
}>;
type State = Exclude<LabelState, 'normal'>;
type WithLabels<S> = S extends Gauge ? S & {
    title?: HtmlLabelFields;
    detail?: HtmlLabelFields;
} : S extends Supported ? S & {
    label?: HtmlLabelFields;
} & (S extends {
    type?: 'treemap';
} ? {
    upperLabel?: HtmlLabelFields;
} : {}) & {
    [K in State]?: {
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
};
/** A typed label usable inside a standard EChartsOption. */
export declare function htmlLabel<T extends NonNullable<Supported['label'] | Gauge['title'] | Gauge['detail']> & HtmlLabelFields>(config: T & {
    htmlFormatter: LabelRenderer;
    renderMode?: 'html';
}): {
    show: boolean;
} & T & {
    renderMode: "html";
    htmlFormatter: LabelRenderer;
};
type Style = Record<string, any>;
interface Text {
    currentStates?: string[];
    clearStates(noAnimation: boolean): void;
    useStates(states: string[], noAnimation: boolean): void;
    style: Style;
    useStyle(style: Style): void;
    ensureState(name: string): {
        style?: Style;
    };
}
interface Host {
    type?: string;
    __dimIdx?: number;
    traverse?(cb: (child: Host) => void): void;
    getTextContent?(): Text | null;
    getSymbolPath?(): Host;
}
interface Data {
    tree?: {
        root?: {
            dataIndex: number;
        };
    };
    getItemLayout?(i: number): unknown;
    count(): number;
    getItemGraphicEl(i: number): Host | undefined;
    getItemModel(i: number): {
        get(path: string[]): unknown;
    };
    getDimension(dim: number): string;
    get(dim: string, i: number): unknown;
}
type Role = NonNullable<LabelParams['labelRole']>;
type Slots = Partial<Record<Role, Label>>;
type Label = HtmlLabelFields & {
    show?: boolean;
    formatter?: unknown;
};
interface Model {
    subType: string;
    pipelineContext?: {
        large?: boolean;
        progressiveRender?: boolean;
    };
    option: Slots & Partial<Record<State, Slots>>;
    isAnimationEnabled?(): boolean;
    getData(): Data;
    getDataParams(i: number): Record<string, any>;
}
interface Api {
    getDom(): HTMLElement;
    getZr(): {
        painter: {
            getType(): string;
        };
        refreshImmediately(): void;
    };
    isDisposed(): boolean;
    isSSR?(): boolean;
    updateLabelLayout?(): void;
}
interface Global {
    eachSeries(cb: (s: Model) => void): void;
}
interface Registers {
    registerPostUpdate(cb: (model: Global, api: Api) => void): void;
    registerUpdateLifecycle(name: 'series:beforeupdate', cb: (model: Global, api: Api) => void): void;
}
/** Register before echarts.init. Nothing is attached to the chart prototype. */
export declare function install(registers: Registers): void;
/** Wait across the next ECharts frame (including lazyUpdate) and superseding jobs. */
export declare function whenHtmlLabelsReady(chart: Pick<Chart, 'getDom' | 'getZr' | 'isDisposed'>): Promise<Result>;
export {};
