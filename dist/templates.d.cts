/** Small, dependency-free factories. Call inside render(), never reuse a mounted node. */
export interface Appearance {
    document?: Document;
    color?: string;
    background?: string;
}
type Text = string | number;
export declare function badge(text: Text, style?: Appearance): HTMLElement;
/** Percentage points, e.g. 4.5 displays as ▲ 4.5%. */
export declare function trend(delta: number, style?: Appearance & {
    unit?: string;
}): HTMLElement;
export declare function progress(percent: number, style?: Appearance): HTMLElement;
export declare function avatar(name: string, style?: Appearance & {
    src?: string;
}): HTMLElement;
export declare function sparkline(values: readonly number[], style?: Appearance): HTMLElement;
export declare function ranking(rank: number, name: string, style?: Appearance): HTMLElement;
export declare function table(rows: readonly (readonly Text[])[], style?: Appearance): HTMLElement;
export declare function kpi(title: string, value: Text, style?: Appearance & {
    delta?: number;
}): HTMLElement;
/** Inline subset: strong, emphasis, code and line breaks. No HTML, links or images. */
export declare function markdown(text: string, style?: Appearance): HTMLElement;
/** Plain formula with ^ and _ scripts. Use braces for multi-character scripts. */
export declare function math(formula: string, style?: Appearance): HTMLElement;
export {};
