import { Component, createElement, Fragment, useLayoutEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { snapshot, type Entry, type MountBatch } from './component.js';
import type { LabelParams } from './index.js';

class Boundary extends Component<{entry:Entry}> {
  state = {failed:false};
  static getDerivedStateFromError() { return {failed:true}; }
  componentDidCatch(error: Error) { this.props.entry.fail(error); }
  render() { return this.state.failed ? null : this.props.entry.value as ReactNode; }
}

function Batch({entries,done}:{entries:Entry[];done:()=>void}) {
  // A scheduled root.render() does not guarantee the portal DOM is ready yet.
  useLayoutEffect(()=>{ done(); },[done]);
  return createElement(Fragment,null,entries.map((entry,i)=>
    createPortal(createElement(Boundary,{entry}),entry.target,String(i))));
}

const mountBatch: MountBatch = entries => {
  const root = createRoot(entries[0].target.ownerDocument.createElement('div'));
  const ready = new Promise<void>(done=>root.render(createElement(Batch,{entries,done})));
  return {ready,dispose:()=>root.unmount()};
};

/** Return JSX from render. Call hooks inside the JSX component. */
export function reactLabel<P = LabelParams>(render:(params:P)=>ReactNode) {
  return (params:P) => {
    const node = render(params);
    return node == null || typeof node === 'boolean' ? null : snapshot(mountBatch,node);
  };
}
