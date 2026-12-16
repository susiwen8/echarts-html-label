import { type ReactNode } from 'react';
import type { LabelParams } from './index.js';
/** Return JSX from render. Call hooks inside the JSX component. */
export declare function reactLabel<P = LabelParams>(render: (params: P) => ReactNode): (params: P) => import("./component.js").LabelComponent | null;
