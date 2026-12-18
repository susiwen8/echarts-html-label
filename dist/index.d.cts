import type { HtmlLayout, LayoutStats } from './layout.js';
export type { HtmlLayout, HtmlPosition, LayoutStats } from './layout.js';
import type { LabelComponent } from './component.js';
export type { LabelComponent } from './component.js';
/** Structural types let the same package work with echarts/core and full builds. */
export interface Chart {
    setOption(option: any, opts?: any): void;
    isDisposed?(): boolean;
    getDom?(): HTMLElement;
    getZr?(): {
        painter?: {
            getType?(): string;
        };
    };
}
export interface UpdateOptions {
    notMerge?: boolean;
    replaceMerge?: string | string[];
    lazyUpdate?: boolean;
    silent?: boolean;
}
export type LabelTarget = 'series' | 'xAxis' | 'yAxis' | 'legend' | 'title' | 'subtext' | 'markPoint' | 'markLine';
export type LabelState = 'normal' | 'emphasis' | 'select' | 'blur';
export interface LabelParams {
    readonly target: LabelTarget;
    readonly componentIndex: number;
    /** -1 for axes, legend and title. */
    readonly seriesIndex: number;
    /** Populated from the series model after layout. */
    readonly seriesName?: string;
    readonly labelRole?: 'label' | 'edgeLabel' | 'upperLabel' | 'title' | 'detail';
    /** Original endpoint references, indexed like the host series links. */
    readonly edge?: {
        readonly source: string | number;
        readonly target: string | number;
    };
    readonly dataType?: string;
    /** Radar vertices retain the full row in value. */
    readonly dimensionIndex?: number;
    readonly dimensionValue?: unknown;
    readonly indicatorName?: string;
    /** Treemap space in CSS pixels before text padding. */
    readonly availableWidth?: number;
    readonly availableHeight?: number;
    readonly seriesType?: string;
    readonly seriesId?: string;
    readonly color?: unknown;
    readonly percent?: number;
    readonly dataIndex: number;
    readonly name: string;
    readonly value: unknown;
    readonly data: unknown;
    readonly state: LabelState;
    readonly dimensionNames: readonly string[];
    /** Values grouped by encode role, including x, y, itemName and tooltip. */
    readonly encoded: Readonly<Record<string, readonly unknown[]>>;
}
export type LabelContent = HTMLElement | string | LabelComponent | null;
export type HtmlMode = 'snapshot' | 'live' | 'auto';
export type LabelRenderer = (params: LabelParams, previous?: HTMLElement) => LabelContent;
export interface LabelRule {
    htmlMode?: HtmlMode;
    target?: LabelTarget;
    /** Select a specific series label host after layout. */
    labelRole?: LabelParams['labelRole'];
    htmlLayout?: HtmlLayout;
    placeholder?: 'native' | 'hidden' | 'previous';
    /** Read numeric ticks from the chart after its initial layout and on zoom. */
    ticks?: 'auto';
    componentIndex?: number;
    seriesIndex?: number;
    width?: number;
    height?: number;
    render: LabelRenderer;
    states?: Partial<Record<Exclude<LabelState, 'normal'>, LabelRenderer>>;
    /** Explicit keys allow identical items to share a bitmap. Include all external inputs. */
    key?(params: LabelParams): string | number;
    /** Invalidate a template on changes to dependencies outside the data. */
    version?: string | number;
    /** Use 'auto' with a stable, pure renderer to reuse unchanged rows without a key. */
    cache?: 'auto' | false;
    filter?(params: LabelParams): boolean;
    visible?(params: LabelParams): boolean;
    /** Higher scores are admitted first. Ties retain source order. */
    priority?(params: LabelParams): number;
}
export interface Options {
    htmlMode?: HtmlMode;
    maxLiveLabels?: number;
    /** Use ECharts' resolved data and native text hosts even for simple series. */
    afterLayout?: boolean;
    pixelRatio?: number;
    maxLabels?: number;
    maxUniqueLabels?: number;
    maxCacheEntries?: number;
    maxBytes?: number;
    timeoutMs?: number;
    waitForAssets?: boolean;
    overflowStrategy?: 'partial' | 'priority' | 'fallback';
}
export interface LabelIssue {
    target: LabelTarget;
    labelRole?: LabelParams['labelRole'];
    componentIndex: number;
    seriesIndex: number;
    dataIndex: number;
    state: LabelState;
    reason: 'limit' | 'timeout' | 'error';
    error: unknown;
}
export interface Result {
    mode: 'html' | 'native' | 'cancelled';
    /** Number of persistent normal-state HTML labels. */
    live?: number;
    rendered: number;
    reused: number;
    reason?: 'disabled' | 'unsupported' | 'limit' | 'empty' | 'timeout' | 'error';
    error?: unknown;
    /** Screen-space layout counts for opted-in HTML labels. */
    layout?: LayoutStats;
    /** Only present for failed or over-budget templates. */
    issues?: LabelIssue[];
}
export type DataPatch = {
    seriesIndex: number;
    dataIndex: number;
    data: unknown;
} | {
    datasetIndex: number;
    dataIndex: number;
    data: unknown;
};
export declare function supportsHtmlLabels(doc?: Document): boolean;
export declare function createHtmlLabels(chart: Chart, options?: Options): {
    setOption: (option: object, rules?: LabelRule | LabelRule[], opts?: UpdateOptions) => Promise<Result>;
    updateData: (patches: readonly DataPatch[], opts?: UpdateOptions) => Promise<Result>;
    clearCache: () => void;
    whenReady(): Promise<void>;
    getCacheStats: () => {
        entries: number;
        bytes: number;
    };
    dispose(): void;
};
export { install, htmlLabel, whenHtmlLabelsReady, type HtmlEChartsOption, type HtmlLabelFields } from './declarative.js';
