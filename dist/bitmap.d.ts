import type { LabelComponent, Mounted } from './component.js';
import type { LabelIssue, LabelRule } from './index.js';
type DrawContext = CanvasRenderingContext2D & {
    drawElementImage(el: HTMLElement, x: number, y: number, w: number, h: number): void;
};
export interface Tile {
    image: HTMLCanvasElement;
    width: number;
    height: number;
    bytes: number;
}
export interface Task {
    box: HTMLElement;
    component?: LabelComponent;
    key?: string;
    width: number;
    height: number;
    tile?: Tile;
    failure?: Error;
}
export declare class Limit extends Error {
}
export declare function positive(n: number, name: string, zero?: boolean): number;
export declare function context(doc: Document): {
    canvas: HTMLCanvasElement;
    ctx: DrawContext;
} | undefined;
export declare function paint(canvas: HTMLCanvasElement, signal: AbortSignal, ms: number, draw: () => void): Promise<void>;
export declare function reason(error: unknown): LabelIssue['reason'];
export declare function waitForAssets(doc: Document, tasks: Task[], signal: AbortSignal, ms: number): Promise<void>;
export declare function createTask(doc: Document, rule: Pick<LabelRule, "width" | "height">, content: HTMLElement | string | LabelComponent, key?: string, pooled?: HTMLElement): Task;
export declare function mountComponents(tasks: Task[], mounted: Mounted[], signal: AbortSignal, timeout: number): Promise<void>;
export declare function rasterize(doc: Document, support: NonNullable<ReturnType<typeof context>>, tasks: Task[], order: Set<Task | Tile>, rejected: Set<Tile>, ratio: number, budget: number, timeout: number, wait: boolean, signal: AbortSignal, store?: (canvas: HTMLCanvasElement, task: Task, w: number, h: number) => Tile): Promise<void>;
export {};
