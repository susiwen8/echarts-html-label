import { mount, tick, unmount, type Component, type ComponentProps } from 'svelte';
import { snapshot, type MountBatch } from './component.js';
import type { LabelParams } from './index.js';

type Input = {component:Component<any>; props: Record<string,unknown>};
const mountBatch: MountBatch = (entries, signal) => {
  const instances: Record<string,unknown>[] = [];
  for (const {target,value,fail} of entries) {
    if (signal.aborted) break;
    const {component,props} = value as Input;
    try { instances.push(mount(component,{target,props,intro:false})); }
    catch (error) { fail(error); }
  }
  return {
    ready:tick(),
    async dispose() {
      await Promise.allSettled(instances.map(async instance=>unmount(instance)));
    }
  };
};

/** Accepts compiled Svelte 5 components. */
export function svelteLabel<C extends Component<any>, P = LabelParams>(component:C, props:(params:P)=>ComponentProps<C> | null) {
  return (params:P) => {
    const input = props(params);
    return input == null ? null : snapshot(mountBatch,{component,props:input});
  };
}
