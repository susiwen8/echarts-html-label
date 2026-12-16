import { type Component, type ComponentProps } from 'svelte';
import type { LabelParams } from './index.js';
/** Accepts compiled Svelte 5 components. */
export declare function svelteLabel<C extends Component<any>, P = LabelParams>(component: C, props: (params: P) => ComponentProps<C> | null): (params: P) => import("./component.js").LabelComponent | null;
