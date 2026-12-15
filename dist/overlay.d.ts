import type { Chart, ImageOptions, LabelRule, LabelParams } from './index.js';
interface Bitmap {
    image: HTMLCanvasElement;
    width: number;
    height: number;
    bytes: number;
}
interface Slot {
    box: HTMLElement;
    anchor: HTMLCanvasElement;
    tile: Bitmap;
    key?: string;
}
interface Item extends Slot {
    priority: number;
    rule: LabelRule;
    params: LabelParams;
}
export declare function makeSlot(box: HTMLElement, tile: Bitmap, key?: string): Slot;
export declare function createOverlay(chart: Chart): {
    available: () => boolean;
    lookup: (key: string) => Slot | undefined;
    commit: (next: Item[]) => void;
    dispose: () => void;
    getDataURL: (options?: ImageOptions) => string;
};
export {};
