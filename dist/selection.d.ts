import type { Point, ViewportOptions } from './viewport.js';
export type Data = {
    count(): number;
    mapDimension(dir: string): string;
    get(dim: string, i: number): number;
    getRawIndex(i: number): number;
};
export type Candidate = Point & {
    left: number;
    top: number;
    score: number;
};
export type Frame = {
    data: Data;
    signature: string;
    x: number[];
    y: number[];
    width: number;
    height: number;
};
export declare function selectPoints(frame: Frame, options: ViewportOptions, limit: number): {
    visible: number;
    winners: Candidate[];
};
