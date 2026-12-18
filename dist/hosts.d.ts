import type { LabelParams, LabelTarget } from './index.js';
export type Style = Record<string, any>;
export interface Rect {
    x: number;
    y: number;
    width: number;
    height: number;
}
interface Geometry {
    getBoundingRect?(): Rect;
    getComputedTransform?(): ArrayLike<number> | null;
    ignore?: boolean;
    invisible?: boolean;
    markRedraw?(): void;
}
export interface Text extends Geometry {
    zlevel?: number;
    childrenRef?(): Array<Geometry & {
        style?: Style;
    }>;
    currentStates?: string[];
    clearStates(noAnimation: boolean): void;
    useStates(states: string[], noAnimation: boolean): void;
    style: Style;
    useStyle(style: Style): void;
    ensureState(name: string): {
        style?: Style;
    };
}
export interface Host extends Geometry {
    textConfig?: {
        offset?: number[];
        origin?: unknown;
        rotation?: number;
        local?: boolean;
    };
    setTextConfig?(config: {
        offset?: number[];
    }): void;
    getTextGuideLine?(): (Geometry & {
        shape?: {
            points?: number[][];
        };
        setShape?(name: string, points: number[][]): void;
    }) | null;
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
    getEdgeData?(): Data;
    getDataParams(i: number, dataType?: string): Record<string, any>;
    coordinateSystem?: {
        getIndicatorAxes?(): {
            name: string;
        }[];
    };
}
export interface Api {
    getDom(): HTMLElement;
    getZr(): {
        getWidth?(): number;
        getHeight?(): number;
        animation?: {
            isFinished(): boolean;
        };
        painter: {
            getType(): string;
        };
        refreshImmediately(): void;
    };
    on?(name: string, handler: () => void): void;
    off?(name: string, handler: () => void): void;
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
export declare function paramsFor(series: Model, data: Data, index: number, dataType?: string): LabelParams;
type Emit = (text: Text, role: Role, current: () => boolean, extra?: Partial<LabelParams>, host?: Host) => void;
export declare function edgeHosts(series: Model, emit: (text: Text, params: LabelParams, current: () => boolean, host: Host) => void): void;
export declare function hosts(series: Model, api: Api, data: Data): (i: number, emit: Emit) => void;
type ComponentEmit = (text: Text, params: LabelParams, current: () => boolean) => void;
export declare function componentHosts(model: Global, api: Api, target: LabelTarget, index: number, emit: ComponentEmit): void;
export {};
