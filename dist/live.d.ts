import { type Task } from './bitmap.js';
import type { Api } from './hosts.js';
import type { Target } from './engine.js';
import type { LabelContent } from './index.js';
interface Layer extends HTMLCanvasElement {
    updateElementGeometry(element: HTMLElement, options: {
        canvasTransform: DOMMatrix;
    }): void;
    clearElementGeometry?(element: HTMLElement): void;
}
export declare function interactive(value: NonNullable<LabelContent>): boolean;
export declare class LiveLabels {
    private api;
    private entries;
    private owned;
    private zr;
    private observer?;
    private timer?;
    private role;
    private root;
    constructor(api: Api);
    layer(target: Target): Layer | undefined;
    previous(target: Target, layer: Layer): Task | undefined;
    private watch;
    private drop;
    private sync;
    prepare(target: Target, task: Task, layer: Layer, batch: AbortSignal, timeout: number, assets: boolean): Promise<void>;
    draw(target: Target, task: Task, ratio: number, remaining: number, signal: AbortSignal, timeout: number): {
        ready: Promise<void>;
        bytes: number;
    };
    pause(): void;
    commit(batch: AbortSignal): void;
    clear(): void;
}
export {};
