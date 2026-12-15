import type { LayoutOptions } from './index.js';
export interface Bounds {
    x: number;
    y: number;
    width: number;
    height: number;
}
export interface Candidate extends Bounds {
    priority: number;
    anchor?: readonly [number, number];
    layout?: LayoutOptions | boolean;
}
export declare function place<T extends Candidate>(items: T[], width: number, height: number): Map<T, {
    dx: number;
    dy: number;
}>;
