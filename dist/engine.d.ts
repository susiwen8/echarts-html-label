import { type LiveLabels } from './live.js';
import type { Text } from './hosts.js';
import { type Tile, type Task } from './bitmap.js';
import type { Chart, LabelRule, LabelParams, Options, Result } from './index.js';
export interface Target {
    text?: Text;
    params: LabelParams;
    rule: LabelRule;
    base?: Target;
    priority?: number;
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
    render: (collect: () => Target[], signal: AbortSignal, reserved?: {
        rows: number;
        bytes: number;
        rendered: number;
    }, defer?: boolean, liveManager?: () => LiveLabels) => Promise<{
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
