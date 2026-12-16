import { createApp, defineComponent, h, nextTick, onErrorCaptured, Teleport, type Component, type VNode } from 'vue';
import { snapshot, type MountBatch } from './component.js';
import type { LabelParams } from './index.js';

type Props<C> = C extends new (...args:any[])=>{ $props:infer T } ? T
  : C extends (props:infer T,...args:any[])=>unknown ? T : Record<string,unknown>;

const mountBatch: MountBatch = entries => {
  const Boundary = defineComponent({
    props:{index:{type:Number,required:true}},
    setup(props) {
      const entry = entries[props.index];
      onErrorCaptured(error=>{ entry.fail(error); return false; });
      return ()=>entry.value as VNode;
    }
  });
  const app = createApp({
    render:()=>entries.map(({target},index)=>
      h(Teleport,{to:target,key:index},[h(Boundary,{index})]))
  });
  const host = entries[0].target.ownerDocument.createElement('div');
  const ready = new Promise<void>((resolve,reject)=>{
    app.config.errorHandler = reject;
    app.mount(host);
    nextTick().then(resolve,reject);
  });
  return {ready,dispose:()=>app.unmount()};
};

/** Accepts compiled Vue SFCs and functional components. */
export function vueLabel<C extends Component, P = LabelParams>(component:C, props:(params:P)=>Props<C> | null) {
  return (params:P) => {
    const input = props(params);
    return input == null ? null : snapshot(mountBatch,h(component,input as Record<string,unknown>));
  };
}
