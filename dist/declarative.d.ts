import type { EChartsOption, BarSeriesOption, LineSeriesOption, PieSeriesOption, ScatterSeriesOption } from 'echarts';
import type { Chart, LabelRenderer, LabelRule, LabelState, Result } from './index.js';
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
type Supported = BarSeriesOption | LineSeriesOption | PieSeriesOption | ScatterSeriesOption;
type State = Exclude<LabelState, 'normal'>;
type WithLabels<S> = S extends Supported ? S & {
    label?: S['label'] & HtmlLabelFields;
} & {
    [K in State]?: S[K] & {
        label?: HtmlLabelFields;
    };
} : S;
type Series = WithLabels<Exclude<NonNullable<EChartsOption['series']>, unknown[]>>;
export type HtmlEChartsOption = Omit<EChartsOption, 'series'> & {
    series?: Series | Series[];
};
/** A typed label usable inside a standard EChartsOption. */
export declare function htmlLabel<T extends NonNullable<Supported['label']> & HtmlLabelFields>(config: T & {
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
    getTextContent?(): Text | null;
    getSymbolPath?(): Host;
}
interface Data {
    count(): number;
    getItemGraphicEl(i: number): Host | undefined;
    getItemModel(i: number): {
        get(path: string[]): unknown;
    };
    getDimension(dim: number): string;
    get(dim: string, i: number): unknown;
}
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
    option: {
        label?: Label;
    } & Partial<Record<State, {
        label?: Label;
    }>>;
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
