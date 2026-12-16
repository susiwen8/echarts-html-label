import { mount, tick, unmount } from 'svelte';
import { snapshot } from './component.js';
const mountBatch = (entries, signal) => {
    const instances = [];
    for (const { target, value, fail } of entries) {
        if (signal.aborted)
            break;
        const { component, props } = value;
        try {
            instances.push(mount(component, { target, props, intro: false }));
        }
        catch (error) {
            fail(error);
        }
    }
    return {
        ready: tick(),
        async dispose() {
            await Promise.allSettled(instances.map(async (instance) => unmount(instance)));
        }
    };
};
/** Accepts compiled Svelte 5 components. */
export function svelteLabel(component, props) {
    return (params) => {
        const input = props(params);
        return input == null ? null : snapshot(mountBatch, { component, props: input });
    };
}
