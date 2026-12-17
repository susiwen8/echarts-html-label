import type { LabelParams, LabelTarget } from './index.js';
export type Style = Record<string, any>;
export interface Text {
    currentStates?: string[];
    clearStates(noAnimation: boolean): void;
    useStates(states: string[], noAnimation: boolean): void;
    style: Style;
    useStyle(style: Style): void;
    ensureState(name: string): {
        style?: Style;
    };
}
interface Host {
    type?: string;
    traverse?(cb: (child: Host) => void): void;
    children?(): Host[];
    getTextContent?(): Text | null;
    getSymbolPath?(): Host;
}
interface Data {
    tree?: {
        root?: {
            dataIndex: number;
        };
    };
    getItemLayout?(i: number): unknown;
    count(): number;
    getItemGraphicEl(i: number): Host | undefined;
    getItemModel(i: number): {
        get(path: string[]): unknown;
    };
    getDimension(dim: number): string;
    get(dim: string, i: number): unknown;
}
export type Role = NonNullable<LabelParams['labelRole']>;
export interface Model {
    seriesIndex: number;
    subType: string;
    pipelineContext?: {
        large?: boolean;
        progressiveRender?: boolean;
    };
    option: Style;
    isAnimationEnabled?(): boolean;
    getData(): Data;
    getDataParams(i: number): Record<string, any>;
    coordinateSystem?: {
        getIndicatorAxes?(): {
            name: string;
        }[];
    };
}
export interface Api {
    getDom(): HTMLElement;
    getZr(): {
        painter: {
            getType(): string;
        };
        refreshImmediately(): void;
    };
    isDisposed(): boolean;
    isSSR?(): boolean;
    updateLabelLayout?(): void;
    getViewOfSeriesModel?(model: Model): {
        group?: Host;
    } | undefined;
    getViewOfComponentModel?(model: Component): {
        group?: Host;
    } | undefined;
}
interface Tick {
    formattedLabel: string;
    rawLabel: string;
    tickValue?: number;
    tick?: {
        value: number;
    };
}
interface Component {
    option: Style;
    axis?: {
        type: string;
        getViewLabels?(): Tick[];
    };
    getData?(): {
        get(key: string): unknown;
    }[];
}
export interface Global {
    option?: Style;
    eachSeries(cb: (s: Model) => void): void;
    getComponent?(type: string, index?: number): Component | undefined;
}
export declare function paramsFor(series: Model, data: Data, index: number): LabelParams;
type Emit = (text: Text, role: Role, current: () => boolean, extra?: Partial<LabelParams>) => void;
export declare function hosts(series: Model, api: Api, data: Data): (i: number, emit: Emit) => void;
type ComponentEmit = (text: Text, params: LabelParams, current: () => boolean) => void;
export declare function componentHosts(model: Global, api: Api, target: LabelTarget, index: number, emit: ComponentEmit): void;
export {};
