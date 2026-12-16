import { type Component } from 'vue';
import type { LabelParams } from './index.js';
type Props<C> = C extends new (...args: any[]) => {
    $props: infer T;
} ? T : C extends (props: infer T, ...args: any[]) => unknown ? T : Record<string, unknown>;
/** Accepts compiled Vue SFCs and functional components. */
export declare function vueLabel<C extends Component, P = LabelParams>(component: C, props: (params: P) => Props<C> | null): (params: P) => import("./component.js").LabelComponent | null;
export {};
