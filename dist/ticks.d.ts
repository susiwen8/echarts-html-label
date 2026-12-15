import type { Chart, LabelRule, Result } from './index.js';
type Option = Record<string, any>;
export interface AxisTicks {
    key: string;
    values: number[];
    format: (value: number) => string;
}
export declare function numericRules(option: Option, rules: LabelRule[]): LabelRule[];
export declare function axisPatch(option: Option, rules: LabelRule[]): Option;
export declare function watchTicks(chart: Chart, rules: LabelRule[], draw: (ticks: AxisTicks[], signal: AbortSignal) => Promise<Result>): {
    refresh: () => Promise<Result> | undefined;
    cancel(): void;
    stop(): void;
};
export {};
