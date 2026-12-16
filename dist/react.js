import { Component, createElement, Fragment, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { snapshot } from './component.js';
class Boundary extends Component {
    constructor() {
        super(...arguments);
        this.state = { failed: false };
    }
    static getDerivedStateFromError() { return { failed: true }; }
    componentDidCatch(error) { this.props.entry.fail(error); }
    render() { return this.state.failed ? null : this.props.entry.value; }
}
function Batch({ entries, done }) {
    // A scheduled root.render() does not guarantee the portal DOM is ready yet.
    useLayoutEffect(() => { done(); }, [done]);
    return createElement(Fragment, null, entries.map((entry, i) => createPortal(createElement(Boundary, { entry }), entry.target, String(i))));
}
const mountBatch = entries => {
    const root = createRoot(entries[0].target.ownerDocument.createElement('div'));
    const ready = new Promise(done => root.render(createElement(Batch, { entries, done })));
    return { ready, dispose: () => root.unmount() };
};
/** Return JSX from render. Call hooks inside the JSX component. */
export function reactLabel(render) {
    return (params) => {
        const node = render(params);
        return node == null || typeof node === 'boolean' ? null : snapshot(mountBatch, node);
    };
}
