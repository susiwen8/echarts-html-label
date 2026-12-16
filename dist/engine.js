import { context, createTask, Limit, positive, rasterize, reason } from './bitmap.js';
import { makeSlot } from './overlay.js';
export function tileFor(target) {
    if (target.slot)
        return { ...target.slot.tile, image: target.slot.anchor };
    const source = target.source;
    return source && ('image' in source ? source : source.tile);
}
export function tokenStyle({ width, height, image }) {
    return { width, height, lineHeight: height, padding: 0, backgroundColor: { image } };
}
// Automatic reuse is conservative. Non-JSON values are rendered afresh.
function fingerprint(value) {
    try {
        return JSON.stringify(value, (_key, v) => {
            if (typeof v === 'function' || typeof v === 'symbol' || (typeof v === 'number' && !Number.isFinite(v))
                || (v && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) !== Object.prototype && Object.getPrototypeOf(v) !== null))
                throw new Error('Not plain data');
            return v;
        });
    }
    catch {
        return undefined;
    }
}
// Automatic installations have no dispose hook in ECharts 6. Share a font
// revision counter per document without capturing the chart in a DOM listener.
const revisions = new WeakMap();
function fontRevision(fonts) {
    if (!fonts)
        return 0;
    let revision = revisions.get(fonts);
    if (!revision) {
        const counter = { value: 0 };
        const bump = () => { counter.value++; };
        fonts.addEventListener('loadingdone', bump);
        fonts.addEventListener('loadingerror', bump);
        revisions.set(fonts, revision = counter);
    }
    return revision.value;
}
export function createEngine(chart, options, overlay) {
    let generation = 0;
    const max = positive(options.maxLabels ?? 5000, 'maxLabels', true);
    const entries = positive(options.maxCacheEntries ?? 512, 'maxCacheEntries', true);
    const budget = positive(options.maxBytes ?? 32 * 1024 * 1024, 'maxBytes');
    const timeout = positive(options.timeoutMs ?? 2500, 'timeoutMs');
    let ratio = options.pixelRatio ?? Math.min(3, globalThis.devicePixelRatio || 1);
    if (!Number.isFinite(ratio) || ratio <= 0 || ratio > 8)
        throw new RangeError('pixelRatio');
    const lru = new Map();
    let bytes = 0;
    function cache(key, tile) {
        if (!entries)
            return;
        bytes -= lru.get(key)?.bytes ?? 0;
        lru.delete(key);
        lru.set(key, tile);
        bytes += tile.bytes;
        while (lru.size > entries || bytes > budget) {
            const first = lru.keys().next().value;
            bytes -= lru.get(first).bytes;
            lru.delete(first);
        }
    }
    const unique = positive(options.maxUniqueLabels ?? 512, 'maxUniqueLabels', true);
    const atomic = options.overflowStrategy === 'fallback';
    const renderIds = new WeakMap();
    let nextId = 0;
    let environment = '';
    let fontSet;
    function invalidate() {
        generation++;
        lru.clear();
        bytes = 0;
    }
    function checkEnvironment(doc) {
        if (overlay && doc.fonts !== fontSet) {
            fontSet?.removeEventListener('loadingdone', invalidate);
            fontSet?.removeEventListener('loadingerror', invalidate);
            fontSet = doc.fonts;
            fontSet?.addEventListener('loadingdone', invalidate);
            fontSet?.addEventListener('loadingerror', invalidate);
            invalidate();
        }
        const win = doc.defaultView;
        ratio = options.pixelRatio ?? Math.min(3, win?.devicePixelRatio || 1);
        const signature = JSON.stringify([ratio, overlay ? null : fontRevision(doc.fonts), win?.innerWidth, win?.innerHeight,
            win?.matchMedia?.('(prefers-color-scheme: dark)').matches,
            ...[doc.documentElement, doc.body, chart.getDom?.()].map(el => [el?.className, el?.lang, el?.dir, el?.getAttribute?.('style'), el?.getAttribute?.('data-theme')])]);
        if (signature !== environment) {
            invalidate();
            environment = signature;
        }
    }
    function cacheKey(rule, params, render) {
        if (rule.cache === false)
            return;
        const prefix = [params.target, params.componentIndex, params.state, params.labelRole, params.dimensionIndex, rule.width, rule.height, rule.version];
        if (rule.key) {
            const id = rule.key(params);
            if (typeof id !== 'string' && !Number.isFinite(id))
                throw new TypeError('Invalid cache key');
            return JSON.stringify([...prefix, 'key', id]);
        }
        if (rule.cache !== 'auto')
            return;
        if (!renderIds.has(render))
            renderIds.set(render, ++nextId);
        return fingerprint([...prefix, 'auto', renderIds.get(render), params]);
    }
    async function render(collect, signal, reserved = { rows: 0, bytes: 0, rendered: 0 }) {
        const issues = [];
        function fail(p, error) {
            const { target, componentIndex, seriesIndex, dataIndex, state } = p;
            issues.push({ target, componentIndex, seriesIndex, dataIndex, state, reason: reason(error), error });
        }
        const native = (why) => ({
            targets: [], result: { mode: 'native', rendered: 0, reused: 0, reason: why,
                ...(issues.length ? { issues, error: issues[0].error } : {}) }
        });
        const doc = chart.getDom?.()?.ownerDocument ?? globalThis.document;
        const type = chart.getZr?.().painter?.getType?.();
        if (!doc?.body || (type && type !== 'canvas'))
            return native('unsupported');
        const support = context(doc);
        if (!support)
            return native('unsupported');
        checkEnvironment(doc);
        const targets = collect(fail);
        // Declarative collection runs in ECharts' synchronous update. Defer user
        // callbacks until that update has finished, even on a complete cache hit.
        if (!overlay)
            await Promise.resolve();
        const live = new Set();
        const canMount = overlay && targets.some(t => t.rule.interactive || t.rule.layout) && overlay.available();
        const queued = new Map();
        const pending = [];
        const order = new Set();
        const rejected = new Set();
        const admitted = new Set();
        for (const target of targets) {
            const { rule, params } = target;
            if (signal.aborted)
                break;
            if (atomic && issues.length)
                return native(issues[0].reason);
            try {
                const row = params.target + '/' + params.componentIndex + '/' + params.dataIndex;
                if (admitted.size + reserved.rows >= max && !admitted.has(row))
                    throw new Limit('maxLabels');
                const render = params.state === 'normal' ? rule.render : rule.states[params.state];
                const mount = !!(rule.interactive || rule.layout);
                if (mount && !canMount)
                    throw new Error('Live labels require a chart in a Canvas viewport');
                let key = cacheKey(rule, params, render);
                if (key !== undefined && mount) {
                    // DOM listeners and focus are local to one label, even if explicit bitmap keys match.
                    key = JSON.stringify([generation, row, key]);
                    const slot = overlay.lookup(key);
                    if (slot) {
                        target.slot = slot;
                        target.source = slot.tile;
                        order.add(slot.tile);
                        admitted.add(row);
                        continue;
                    }
                }
                if (key !== undefined && !mount) {
                    const hit = lru.get(key);
                    if (hit) {
                        order.add(hit);
                        cache(key, hit);
                        admitted.add(row);
                        target.source = hit;
                        continue;
                    }
                    const existing = queued.get(key);
                    if (existing) {
                        admitted.add(row);
                        target.source = existing;
                        continue;
                    }
                }
                if (pending.length + reserved.rendered >= unique)
                    throw new Limit('maxUniqueLabels');
                if (rule.width !== undefined)
                    positive(rule.width, 'width');
                if (rule.height !== undefined)
                    positive(rule.height, 'height');
                const content = render(params);
                if (content === null)
                    continue;
                const task = createTask(doc, rule, content, key);
                if (mount && task.component)
                    throw new TypeError('Component snapshots cannot use interactive or layout');
                pending.push(task);
                order.add(task);
                if (mount)
                    live.add(task);
                else if (key !== undefined)
                    queued.set(key, task);
                admitted.add(row);
                target.source = task;
            }
            catch (error) {
                fail(params, error);
            }
        }
        if (atomic && issues.length)
            return native(issues[0].reason);
        if (!signal.aborted && pending.length) {
            await rasterize(doc, support, pending, order, rejected, ratio, budget - reserved.bytes, timeout, options.waitForAssets !== false, signal);
        }
        if (!pending.length) {
            let remaining = budget - reserved.bytes;
            for (const tile of order)
                if ('image' in tile) {
                    if (tile.bytes > remaining)
                        rejected.add(tile);
                    else
                        remaining -= tile.bytes;
                }
        }
        let count = 0;
        for (const target of targets) {
            const task = target.source;
            if (task && 'tile' in task && task.tile && live.has(task)) {
                target.slot = makeSlot(task.box, task.tile, task.key);
            }
            if (task && 'image' in task && rejected.has(task)) {
                target.slot = undefined;
                target.source = undefined;
                fail(target.params, new Limit('Bitmap budget'));
            }
            if (task && 'failure' in task && task.failure)
                fail(target.params, task.failure);
            if (tileFor(target))
                count++;
        }
        if (!count || (atomic && issues.length))
            return native(issues[0]?.reason ?? 'empty');
        let rendered = 0;
        if (!signal.aborted)
            for (const task of pending) {
                if (!task.tile)
                    continue;
                rendered++;
                if (!live.has(task) && task.key !== undefined)
                    cache(task.key, task.tile);
            }
        const result = { mode: 'html', rendered, reused: count - rendered };
        if (issues.length)
            result.issues = issues;
        return { targets, result };
    }
    return {
        render, invalidate, stats: () => ({ entries: lru.size, bytes }),
        dispose() {
            fontSet?.removeEventListener('loadingdone', invalidate);
            fontSet?.removeEventListener('loadingerror', invalidate);
            invalidate();
        }
    };
}
