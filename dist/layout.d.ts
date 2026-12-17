import type { Host, Rect, Text, Api } from './hosts.js';
import type { LabelParams } from './index.js';
export type HtmlPosition = 'current' | 'top' | 'bottom' | 'left' | 'right';
export interface HtmlLayout {
    avoidOverlap: boolean;
    /** Include layout timing and this rule's screen rectangles in the result. */
    diagnostics?: boolean;
    /** Minimum separation in CSS pixels. Defaults to 4. */
    gap?: number;
    /** In order of preference. Defaults to the native position, then four sides. */
    candidates?: readonly HtmlPosition[];
    /** Allow a bounded extra slide away from the anchor when a side is blocked. */
    maxShift?: number;
    overflow?: 'hide' | 'keep';
    priority?(p: LabelParams): number;
}
export interface LayoutStats {
    moved: number;
    hidden: number;
    diagnostics?: {
        elapsedMs: number;
        placements: Array<{
            componentIndex: number;
            dataIndex: number;
            original: Rect;
            placed: Rect | null;
        }>;
    };
}
export interface LayoutEntry {
    componentIndex: number;
    dataIndex: number;
    text: Text;
    host?: Host;
    point?: boolean;
    graph?: boolean;
    options?: HtmlLayout;
    priority: number;
}
export declare function placeLabels(entries: LayoutEntry[], zr: ReturnType<Api['getZr']>, undo: Array<() => void>): LayoutStats;
export declare function layoutSnapshots(entries: LayoutEntry[], api: Api, undo: Array<() => void>, stale: () => boolean): LayoutStats;
