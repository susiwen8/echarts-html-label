import { type Tile, type Task } from './bitmap.js';
import type { Chart, LabelRule, LabelParams, Options, Result } from './index.js';
export interface Target {
    params: LabelParams;
    rule: LabelRule;
    priority: number;
    source?: Task | Tile;
}
export declare function tileFor(target: Target): Tile | undefined;
export declare function tokenStyle({ width, height, image }: Tile): {
    width: number;
    height: number;
    lineHeight: number;
    padding: number;
    backgroundColor: {
        image: HTMLCanvasElement;
    };
};
export declare function createEngine(chart: Pick<Chart, 'getDom' | 'getZr'>, options: Options, mode: 'controller' | 'declarative'): {
    render: (collect: (fail: (p: LabelParams, error: unknown) => void) => Target[], signal: AbortSignal, reserved?: {
        rows: number;
        bytes: number;
        rendered: number;
    }) => Promise<{
        targets: Target[];
        result: Result;
    }>;
    invalidate: () => void;
    stats: () => {
        entries: number;
        bytes: number;
    };
    dispose(): void;
};
