import type { Chart, ImageOptions } from './index.js';
export interface Point {
    /** Original index before dataZoom filtering. */
    dataIndex: number;
    x: number;
    y: number;
}
export interface ViewportOptions {
    seriesIndex?: number;
    /** Fixed cell size in CSS pixels. */
    width: number;
    height: number;
    gap?: number;
    pixelRatio?: number;
    maxLabels?: number;
    maxCacheEntries?: number;
    maxBytes?: number;
    timeoutMs?: number;
    priority?(point: Point): number;
    render(point: Point): HTMLElement | string | null;
    /** Simpler template when visible points outnumber the label budget. */
    compact?(point: Point): HTMLElement | string | null;
    /** Include any external dependencies. Detail level is already isolated. */
    key?(point: Point): string | number;
}
export interface ViewportStats {
    mode: 'html' | 'native';
    visible: number;
    selected: number;
    rendered: number;
    reused: number;
    failed: number;
    compact: boolean;
    entries: number;
    atlasBytes: number;
    layerBytes: number;
    elapsedMs: number;
    error?: unknown;
}
/** Attach after chart.setOption. This controller never writes to the series or zoom. */
export declare function createViewportLabels(chart: Chart, options: ViewportOptions): {
    whenReady: () => Promise<ViewportStats>;
    getDataURL: (opts?: ImageOptions) => string;
    getStats: () => ViewportStats;
    refresh(): Promise<ViewportStats>;
    clearCache(): void;
    dispose(): void;
};
