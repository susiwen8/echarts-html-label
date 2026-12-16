import type { LabelComponent } from './component.js';
export type { LabelComponent } from './component.js';
export interface LayoutOptions {
    /** Distances in CSS pixels. */
    gap?: number;
    padding?: number;
    maxShift?: number;
}
export interface ImageOptions {
    type?: 'png' | 'jpeg';
    pixelRatio?: number;
    backgroundColor?: string;
}
/** Structural types let the same package work with echarts/core and full builds. */
export interface Chart {
    setOption(option: any, opts?: any): void;
    isDisposed?(): boolean;
    renderToCanvas?(opts?: any): HTMLCanvasElement;
    getDataURL?(opts?: any): string;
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
    /** Populated by ECharts for declarative series labels. */
    readonly seriesName?: string;
    readonly labelRole?: 'label' | 'upperLabel' | 'title' | 'detail';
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
export type LabelRenderer = (params: LabelParams) => LabelContent;
export interface LabelRule {
    target?: LabelTarget;
    /** Read numeric ticks from the chart after its initial layout and on zoom. */
    ticks?: 'auto';
    /** Keep an individual live subtree for pointer, keyboard and selection events. */
    interactive?: boolean;
    /** Follow intrinsic size changes in the live overlay. */
    observeSize?: boolean;
    /** Opt into bounded, priority-based placement in chart coordinates. */
    layout?: boolean | LayoutOptions;
    /** Optional point in chart CSS pixels to reserve and connect to displaced cards. */
    anchor?(params: LabelParams): readonly [number, number] | null;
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
    componentIndex: number;
    seriesIndex: number;
    dataIndex: number;
    state: LabelState;
    reason: 'limit' | 'timeout' | 'error';
    error: unknown;
}
export interface Result {
    mode: 'html' | 'native' | 'cancelled';
    rendered: number;
    reused: number;
    reason?: 'disabled' | 'unsupported' | 'limit' | 'empty' | 'timeout' | 'error';
    error?: unknown;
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
    getDataURL(opts?: ImageOptions): string;
    getCacheStats: () => {
        entries: number;
        bytes: number;
    };
    dispose(): void;
};
export { install, htmlLabel, whenHtmlLabelsReady, type HtmlEChartsOption, type HtmlLabelFields } from './declarative.js';
