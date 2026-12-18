import { interactive } from './live.js';
import { context, createTask, Limit, positive, rasterize, reason } from './bitmap.js';
export function tileFor(target) {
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
export function createEngine(chart, options, mode) {
    const maxLive = positive(options.maxLiveLabels ?? 64, 'maxLiveLabels', true);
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
        lru.clear();
        bytes = 0;
    }
    function checkEnvironment(doc) {
        if (mode === 'controller' && doc.fonts !== fontSet) {
            fontSet?.removeEventListener('loadingdone', invalidate);
            fontSet?.removeEventListener('loadingerror', invalidate);
            fontSet = doc.fonts;
            fontSet?.addEventListener('loadingdone', invalidate);
            fontSet?.addEventListener('loadingerror', invalidate);
            invalidate();
        }
        const win = doc.defaultView;
        ratio = options.pixelRatio ?? Math.min(3, win?.devicePixelRatio || 1);
        const signature = JSON.stringify([ratio, mode === 'controller' ? null : fontRevision(doc.fonts), win?.innerWidth, win?.innerHeight,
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
    async function render(collect, signal, reserved = { rows: 0, bytes: 0, rendered: 0 }, defer = mode === 'declarative', liveManager) {
        const issues = [];
        function fail(p, error) {
            const { target, componentIndex, seriesIndex, dataIndex, state } = p;
            issues.push({ target, componentIndex, seriesIndex, dataIndex, state, ...(p.labelRole ? { labelRole: p.labelRole } : {}), reason: reason(error), error });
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
        const candidates = collect();
        // Declarative collection runs in ECharts' synchronous update. Defer user
        // callbacks until that update has finished, even on a complete cache hit.
        if (defer)
            await Promise.resolve();
        // Evaluate selection once per label, before allocating any template or cache entry.
        const ranks = new Map();
        const targets = [];
        const rank = options.overflowStrategy === 'priority';
        let sort = rank;
        for (const target of candidates) {
            if (signal.aborted)
                break;
            const base = target.base ?? target;
            const { rule, params } = base;
            if (!ranks.has(base)) {
                ranks.set(base, NaN);
                try {
                    if (rule.visible?.(params) === false || rule.filter?.(params) === false)
                        continue;
                    const value = params.encoded.value?.[0] ?? params.encoded.y?.[0] ?? params.value;
                    const priority = rule.priority?.(params) ??
                        (rank && typeof value === 'number' && Number.isFinite(value) ? value : 0);
                    if (!Number.isFinite(priority))
                        throw new TypeError('Invalid priority');
                    if (rule.priority)
                        sort = true;
                    base.priority = priority;
                    ranks.set(base, priority);
                }
                catch (error) {
                    fail(params, error);
                }
            }
            if (Number.isFinite(ranks.get(base)))
                targets.push(target);
        }
        if (sort)
            targets.sort((a, b) => ranks.get(b.base ?? b) - ranks.get(a.base ?? a));
        const persistent = new Map();
        const mounts = [];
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
                const row = (params.labelRole === 'edgeLabel' ? 'edge' : params.target) + '/' + params.componentIndex + '/' + params.dataIndex;
                if (admitted.size + reserved.rows >= max && !admitted.has(row))
                    throw new Limit('maxLabels');
                const render = params.state === 'normal' ? rule.render : rule.states[params.state];
                const policy = rule.htmlMode ?? options.htmlMode ?? 'snapshot';
                if (!['snapshot', 'live', 'auto'].includes(policy))
                    throw new TypeError('Invalid htmlMode');
                // State-specific overrides are snapshots. The normal surface remains mounted,
                // but has no hit region while another state supplies the visible image.
                const eligible = policy !== 'snapshot' && params.state === 'normal' && !!liveManager;
                if (eligible && policy === 'live' && persistent.size >= maxLive)
                    throw new Limit('maxLiveLabels');
                const manager = eligible && persistent.size < maxLive ? liveManager() : undefined;
                const layer = manager?.layer(target);
                if (rule.width !== undefined)
                    positive(rule.width, 'width');
                if (rule.height !== undefined)
                    positive(rule.height, 'height');
                let output;
                if (eligible && policy === 'live' && !layer)
                    throw new Error('Live canvas geometry unavailable');
                if (layer && manager) {
                    const old = manager.previous(target, layer);
                    const previous = old?.box.firstElementChild;
                    output = render(params, previous ?? undefined);
                    if (output === null)
                        continue;
                    if (policy === 'live' || interactive(output)) {
                        // Share the mounted box, never pending failure or tile writes.
                        // A cancelled paint can reject after its successor has started.
                        const task = old && output === previous ? { ...old } : createTask(doc, rule, output);
                        persistent.set(target, task);
                        target.source = task;
                        admitted.add(row);
                        mounts.push(manager.prepare(target, task, layer, signal, timeout, options.waitForAssets !== false)
                            .catch(error => { task.failure = error; }));
                        continue;
                    }
                    // A formatter may return its previous live node even when auto
                    // now selects a snapshot. Rasterization needs a detached element.
                    // Leave the previous frame mounted until commit.
                    if (previous && output === previous)
                        output = previous.cloneNode(true);
                }
                const key = cacheKey(rule, params, render);
                if (key !== undefined) {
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
                const content = output ?? render(params);
                if (content === null)
                    continue;
                const task = createTask(doc, rule, content, key);
                pending.push(task);
                order.add(task);
                if (key !== undefined)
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
        let available = budget - reserved.bytes;
        if (mounts.length) {
            await Promise.all(mounts);
            const draws = [];
            for (const [target, task] of persistent) {
                if (signal.aborted || task.failure)
                    continue;
                try {
                    const { ready, bytes } = liveManager().draw(target, task, ratio, available, signal, timeout);
                    available -= bytes;
                    draws.push(ready.catch(error => { task.failure = error; task.tile = undefined; }));
                }
                catch (error) {
                    task.failure = error;
                    task.tile = undefined;
                }
            }
            await Promise.all(draws);
        }
        if (!signal.aborted && pending.length) {
            await rasterize(doc, support, pending, order, rejected, ratio, available, timeout, options.waitForAssets !== false, signal);
        }
        if (!pending.length) {
            let remaining = available;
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
            if (task && 'image' in task && rejected.has(task)) {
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
                if (task.key !== undefined)
                    cache(task.key, task.tile);
            }
        const live = [...persistent.values()].filter(task => task.tile && !task.failure).length;
        rendered += live;
        const result = { mode: 'html', rendered, reused: count - rendered, ...(live ? { live } : {}) };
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
