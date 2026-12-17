import type { Host, Text, Api } from './hosts.js';
import type { LabelParams } from './index.js';
export type HtmlPosition = 'current' | 'top' | 'bottom' | 'left' | 'right';
export interface HtmlLayout {
    avoidOverlap: boolean;
    /** Minimum separation in CSS pixels. Defaults to 4. */
    gap?: number;
    /** In order of preference. Defaults to the native position, then four sides. */
    candidates?: readonly HtmlPosition[];
    /** Allow a bounded extra slide away from the anchor when a side is blocked. */
    maxShift?: number;
    overflow?: 'hide' | 'keep';
    priority?(p: LabelParams): number;
}
export interface LayoutEntry {
    text: Text;
    host?: Host;
    point?: boolean;
    graph?: boolean;
    options?: HtmlLayout;
    priority: number;
}
export declare function placeLabels(entries: LayoutEntry[], zr: ReturnType<Api['getZr']>, undo: Array<() => void>): {
    moved: number;
    hidden: number;
};
export declare function layoutSnapshots(entries: LayoutEntry[], api: Api, undo: Array<() => void>, stale: () => boolean): {
    moved: number;
    hidden: number;
};
