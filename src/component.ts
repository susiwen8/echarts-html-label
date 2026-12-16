/** A snapshot describes work. Creating one must not mount a component. */
export interface LabelComponent {
  readonly kind: 'ehl-snapshot';
  readonly value: unknown;
  readonly mountBatch: MountBatch;
}
export interface Entry {
  target: HTMLElement;
  value: unknown;
  fail(error: unknown): void;
}
export interface Mounted {
  ready: Promise<void>;
  dispose(): void | Promise<void>;
}
export type MountBatch = (entries: Entry[], signal: AbortSignal) => Mounted;

export function snapshot(mountBatch: MountBatch, value: unknown): LabelComponent {
  return {kind:'ehl-snapshot',mountBatch,value};
}
