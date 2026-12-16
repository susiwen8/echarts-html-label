import { createApp, defineComponent, h, nextTick, onErrorCaptured, Teleport } from 'vue';
import { snapshot } from './component.js';
const mountBatch = entries => {
    const Boundary = defineComponent({
        props: { index: { type: Number, required: true } },
        setup(props) {
            const entry = entries[props.index];
            onErrorCaptured(error => { entry.fail(error); return false; });
            return () => entry.value;
        }
    });
    const app = createApp({
        render: () => entries.map(({ target }, index) => h(Teleport, { to: target, key: index }, [h(Boundary, { index })]))
    });
    const host = entries[0].target.ownerDocument.createElement('div');
    const ready = new Promise((resolve, reject) => {
        app.config.errorHandler = reject;
        app.mount(host);
        nextTick().then(resolve, reject);
    });
    return { ready, dispose: () => app.unmount() };
};
/** Accepts compiled Vue SFCs and functional components. */
export function vueLabel(component, props) {
    return (params) => {
        const input = props(params);
        return input == null ? null : snapshot(mountBatch, h(component, input));
    };
}
