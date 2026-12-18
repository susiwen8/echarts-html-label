import { Limit, mountComponents, paint, waitForAssets } from './bitmap.js';
export function interactive(value) {
    if (typeof value === 'string')
        return false;
    if ('mountBatch' in value)
        return true;
    const selector = 'button,input,select,textarea,a[href],summary,[tabindex],[contenteditable],[role="button"],[data-ehl-live]';
    return value.matches(selector) || !!value.querySelector(selector);
}
export class LiveLabels {
    constructor(api) {
        this.api = api;
        this.entries = new Map();
        this.owned = new Set();
        this.role = false;
        this.sync = () => {
            if (this.api.isDisposed()) {
                this.clear();
                return;
            }
            for (const e of this.entries.values()) {
                if (!e.active)
                    continue;
                const { surface, layer } = e;
                const text = e.target.text;
                const image = text.childrenRef?.().find(child => child.style?.image === surface);
                const style = image?.style;
                if (!style || text.ignore || text.invisible || image?.ignore || image?.invisible || style.opacity === 0) {
                    if (e.geometry) {
                        layer.clearElementGeometry?.(surface);
                        surface.inert = true;
                        e.geometry = undefined;
                    }
                    continue;
                }
                const m = text.getComputedTransform?.() || [1, 0, 0, 1, 0, 0];
                const x = style.x, y = style.y;
                const values = [m[0], m[1], m[2], m[3], m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
                const signature = values.join(',');
                if (signature === e.geometry || !values.every(Number.isFinite))
                    continue;
                const Matrix = layer.ownerDocument.defaultView.DOMMatrix;
                layer.updateElementGeometry(surface, { canvasTransform: new Matrix(values) });
                e.geometry = signature;
                surface.inert = false;
            }
        };
        this.zr = api.getZr();
        this.root = api.getDom();
    }
    layer(target) {
        const text = target.text;
        if (!text?.childrenRef || !this.zr.painter.getLayer)
            return;
        const layer = this.zr.painter.getLayer(text.zlevel ?? 0)?.dom;
        if (!layer || !this.root.contains(layer) || typeof layer.updateElementGeometry !== 'function'
            || (layer.hasAttribute('content') && layer.getAttribute('content') !== 'drawable'))
            return;
        return layer;
    }
    previous(target, layer) {
        const old = this.entries.get(target.text);
        if (old && old.layer === layer && old.target.rule.render === target.rule.render && !old.task.component
            && old.target.params.seriesId === target.params.seriesId && old.target.params.dataIndex === target.params.dataIndex
            && old.target.rule.width === target.rule.width && old.target.rule.height === target.rule.height
            && old.task.tile && !old.task.failure)
            return old.task;
    }
    watch() {
        this.zr.on('rendered', this.sync);
        const win = this.root.ownerDocument.defaultView;
        // ECharts has no extension dispose callback. Canvas removal tells us to
        // release framework roots even if application code still holds the chart.
        this.observer = new win.MutationObserver(() => {
            if (this.api.isDisposed())
                this.clear();
            else
                for (const e of this.entries.values()) {
                    if (!this.root.contains(e.layer) || e.surface.parentNode !== e.layer)
                        this.drop(e);
                }
        });
        this.observer.observe(this.root, { childList: true, subtree: true });
        if (this.root.tagName === 'CANVAS')
            this.timer = setInterval(() => {
                if (this.api.isDisposed())
                    this.clear();
            }, 500);
    }
    drop(entry) {
        this.entries.delete(entry.target.text);
        entry.controller.abort();
        entry.surface.removeEventListener('paint', entry.update);
        for (const m of entry.mounted.splice(0))
            void Promise.resolve().then(() => m.dispose()).catch(() => { });
        entry.surface.remove();
        entry.surface.width = entry.surface.height = 0;
    }
    async prepare(target, task, layer, batch, timeout, assets) {
        const text = target.text;
        const old = this.entries.get(text);
        if (old && old.task.box === task.box) {
            old.task = task;
            old.target = target;
            old.batch = batch;
            old.active = false;
            old.surface.removeEventListener('paint', old.update);
            return;
        }
        if (old)
            this.drop(old);
        const doc = layer.ownerDocument;
        if (!layer.hasAttribute('content')) {
            layer.setAttribute('content', 'drawable');
            this.owned.add(layer);
        }
        const surface = doc.createElement('canvas');
        surface.setAttribute('content', 'drawable');
        surface.setAttribute('drawable', '');
        surface.setAttribute('data-ehl-live', '');
        surface.style.cssText = 'position:absolute;left:0;top:0;pointer-events:auto;user-select:text;width:1px;height:1px';
        task.box.style.userSelect = 'text';
        surface.inert = true;
        surface.append(task.box);
        if (!this.entries.size && !this.observer)
            this.watch();
        const controller = new AbortController();
        const entry = { target, layer, surface, task, batch, controller, mounted: [], active: false, update: () => { } };
        this.entries.set(text, entry);
        layer.append(surface);
        const cancel = () => controller.abort();
        batch.addEventListener('abort', cancel, { once: true });
        try {
            if (task.component)
                await mountComponents([task], entry.mounted, controller.signal, timeout);
            if (assets && !controller.signal.aborted)
                await waitForAssets(doc, [task], controller.signal, timeout);
            if (task.failure)
                throw task.failure;
        }
        finally {
            batch.removeEventListener('abort', cancel);
        }
    }
    draw(target, task, ratio, remaining, signal, timeout) {
        const entry = this.entries.get(target.text);
        const { surface } = entry;
        const width = task.width = target.rule.width ?? task.box.offsetWidth;
        const height = task.height = target.rule.height ?? task.box.offsetHeight;
        const w = Math.ceil(width * ratio), h = Math.ceil(height * ratio);
        if (!w || !h || Math.max(w, h) > 8192 || w * h * 4 > remaining)
            throw new Limit('Live label budget');
        surface.style.width = width + 'px';
        surface.style.height = height + 'px';
        if (surface.width !== w)
            surface.width = w;
        if (surface.height !== h)
            surface.height = h;
        const ctx = surface.getContext('2d');
        const draw = () => {
            ctx.clearRect(0, 0, w, h);
            ctx.drawElementImage(task.box, 0, 0, w, h);
        };
        const ready = paint(surface, signal, timeout, draw).then(() => {
            if (signal.aborted || entry.batch !== signal)
                return;
            task.tile = { image: surface, width, height, bytes: w * h * 4 };
            entry.update = () => {
                if (entry.controller.signal.aborted || !entry.active)
                    return;
                draw();
                target.text?.markRedraw?.();
                this.zr.refresh();
            };
            surface.addEventListener('paint', entry.update);
        });
        return { ready, bytes: w * h * 4 };
    }
    pause() {
        // ECharts restores plain text during the synchronous part of an update.
        // Keep the last hit region until the next batch replaces or reuses it.
        for (const entry of this.entries.values())
            entry.active = false;
    }
    commit(batch) {
        for (const entry of this.entries.values()) {
            if (entry.batch !== batch || !entry.task.tile || entry.task.failure)
                this.drop(entry);
            else
                entry.active = true;
        }
        for (const layer of this.owned) {
            if (!layer.querySelector('[drawable]')) {
                layer.removeAttribute('content');
                this.owned.delete(layer);
            }
        }
        if (!this.entries.size)
            this.clear();
        else {
            if (this.root.getAttribute('role') === 'img') {
                this.root.setAttribute('role', 'group');
                this.role = true;
            }
            this.sync();
        }
    }
    clear() {
        for (const entry of this.entries.values())
            this.drop(entry);
        if (this.observer) {
            this.observer.disconnect();
            this.observer = undefined;
            if (!this.api.isDisposed())
                this.zr.off('rendered', this.sync);
        }
        clearInterval(this.timer);
        for (const layer of this.owned) {
            if (!layer.querySelector('[drawable]'))
                layer.removeAttribute('content');
        }
        this.owned.clear();
        if (this.role && this.root.getAttribute('role') === 'group')
            this.root.setAttribute('role', 'img');
        this.role = false;
    }
}
