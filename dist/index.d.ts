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
export interface LabelParams {
    readonly seriesIndex: number;
    readonly dataIndex: number;
    readonly name: string;
    readonly value: unknown;
    readonly data: unknown;
}
export interface LabelRule {
    /** Index in the supplied series array. Defaults to 0. */
    seriesIndex?: number;
    /** CSS pixels. Omit either dimension for intrinsic measurement. */
    width?: number;
    height?: number;
    /** Return a new detached element, plain text, or null to keep the native label. */
    render(params: LabelParams): HTMLElement | string | null;
    /** Opt-in. Include all inputs to the rendered appearance, including theme. */
    key?(params: LabelParams): string | number;
    filter?(params: LabelParams): boolean;
}
export interface Options {
    pixelRatio?: number;
    maxLabels?: number;
    maxCacheEntries?: number;
    /** Maximum estimated RGBA bytes per batch and, independently, per LRU cache. */
    maxBytes?: number;
    timeoutMs?: number;
}
export interface Result {
    mode: 'html' | 'native' | 'cancelled';
    rendered: number;
    reused: number;
    reason?: 'disabled' | 'unsupported' | 'limit' | 'empty' | 'timeout' | 'error';
    error?: unknown;
}
export declare function supportsHtmlLabels(doc?: Document): boolean;
export declare function createHtmlLabels(chart: Chart, options?: Options): {
    setOption: (option: object, rules?: LabelRule | LabelRule[], opts?: UpdateOptions) => Promise<Result>;
    clearCache: () => void;
    getCacheStats: () => {
        entries: number;
        bytes: number;
    };
    dispose(): void;
};
