import { createEngine, tileFor, tokenStyle } from './engine.js';
/** A typed label usable inside a standard EChartsOption. */
export function htmlLabel(config) {
    return { show: true, ...config, renderMode: 'html' };
}
const states = ['emphasis', 'select', 'blur'];
const supported = new Set(['bar', 'line', 'scatter', 'pie']);
function textAt(data, index) {
    const el = data.getItemGraphicEl(index);
    return el?.getTextContent?.() ?? el?.getSymbolPath?.()?.getTextContent?.();
}
function paramsFor(series, data, index) {
    const p = series.getDataParams(index);
    const encoded = Object.create(null);
    for (const [key, dims] of Object.entries(p.encode ?? {})) {
        if (!Array.isArray(dims))
            continue;
        encoded[key] = dims.map(dim => {
            if (Array.isArray(p.value))
                return p.value[dim];
            const name = data.getDimension(dim);
            if (p.value && typeof p.value === 'object')
                return p.value[name];
            return data.get(name, index);
        });
    }
    return { ...p, target: 'series', seriesIndex: p.seriesIndex, componentIndex: p.seriesIndex,
        name: String(p.name ?? ''), dataIndex: p.dataIndex, data: p.data, value: p.value,
        state: 'normal', dimensionNames: p.dimensionNames ?? [], encoded };
}
function collect(series, items, targets) {
    const option = series.option;
    const label = option.label;
    const data = series.getData();
    for (let i = 0; i < data.count(); i++) {
        const text = textAt(data, i);
        if (!text || !data.getItemModel(i).get(['label', 'show']))
            continue;
        const params = paramsFor(series, data, i);
        const item = { text, data, index: i, targets: {}, nativeStates: new Set(), placeholder: label.htmlPlaceholder };
        const add = (state, config, render) => {
            const rule = {
                render, states: state === 'normal' ? undefined : { [state]: render },
                width: config.htmlWidth, height: config.htmlHeight,
                cache: config.htmlCache, key: config.htmlKey, version: config.htmlVersion
            };
            const target = { params: state === 'normal' ? params : { ...params, state }, rule, priority: 0 };
            item.targets[state] = target;
            targets.push(target);
        };
        add('normal', label, label.htmlFormatter);
        for (const state of states) {
            const override = option[state]?.label;
            if (!override)
                continue;
            if (override.renderMode === 'native' || override.show === false)
                item.nativeStates.add(state);
            else if (typeof override.htmlFormatter === 'function') {
                add(state, { ...label, ...override }, override.htmlFormatter);
            }
            else if (override.formatter != null)
                item.nativeStates.add(state);
        }
        items.push(item);
    }
}
function decorated(style, tile) {
    if (!tile)
        return { ...style, text: '', opacity: 0 };
    const { width, height } = tile;
    return { ...style, text: '{ehlSnapshot| }', padding: 0, borderWidth: 0, backgroundColor: 'transparent',
        width, height, lineHeight: height, rich: { ehlSnapshot: tokenStyle(tile) } };
}
// Work on the normal style even when the chart is currently selected/highlighted.
// Reapply active states without transitions so a later downplay restores the bitmap.
function edit(text, update) {
    const active = text.currentStates?.slice() ?? [];
    if (active.length)
        text.clearStates(true);
    try {
        update();
    }
    finally {
        if (active.length)
            text.useStates(active, true);
    }
}
function patch(item, tiles, hidden = false) {
    const { text } = item;
    let original;
    const old = {};
    edit(text, () => {
        original = text.style;
        if (tiles.normal || hidden)
            text.useStyle(decorated(original, tiles.normal));
        for (const state of states) {
            const st = text.ensureState(state);
            old[state] = st.style;
            if (item.nativeStates.has(state) || (item.targets[state] && !tiles[state] && !hidden)) {
                // Explicit native state text must not inherit the bitmap dimensions.
                if (tiles.normal)
                    st.style = {
                        width: undefined, height: undefined, lineHeight: undefined, rich: undefined,
                        ...original, ...st.style
                    };
                continue;
            }
            const tile = tiles[state] ?? tiles.normal;
            if (tile || hidden)
                st.style = decorated(st.style ?? {}, tile);
        }
    });
    return () => edit(text, () => {
        text.useStyle(original);
        for (const state of states)
            text.ensureState(state).style = old[state];
    });
}
const sessions = new WeakMap();
function stop(session) {
    session.controller?.abort();
    session.controller = undefined;
    for (const undo of session.undo.splice(0))
        undo();
}
const native = (reason, error) => ({ mode: 'native', rendered: 0, reused: 0, reason, ...(error ? { error } : {}) });
const cancelled = () => ({ mode: 'cancelled', rendered: 0, reused: 0 });
function update(model, api) {
    const zr = api.getZr();
    let session = sessions.get(zr);
    if (session)
        stop(session);
    const series = [];
    model.eachSeries(s => {
        if (s.pipelineContext?.large || s.pipelineContext?.progressiveRender)
            return;
        const label = s.option.label;
        if (supported.has(s.subType) && label?.renderMode === 'html' && typeof label.htmlFormatter === 'function') {
            series.push(s);
        }
    });
    if (!series.length || api.isSSR?.()) {
        sessions.delete(zr);
        return;
    }
    if (!session) {
        session = { engine: createEngine(api, {}), previous: new WeakMap(), undo: [] };
        sessions.set(zr, session);
    }
    const owner = session;
    const job = owner.controller = new AbortController();
    const items = [];
    const stale = () => job.signal.aborted || api.isDisposed() || owner.controller !== job;
    // ECharts has no extension disposal event. Bound the lifetime of a pending
    // component/image wait even if its chart is disposed before the next render.
    const watchdog = setInterval(() => { if (api.isDisposed())
        job.abort(); }, 50);
    const placeholders = [];
    function restore() {
        for (const undo of placeholders.splice(0))
            undo();
    }
    job.signal.addEventListener('abort', restore, { once: true });
    owner.ready = (async () => {
        // Only collect synchronously. User formatters must run outside setOption.
        if (zr.painter.getType() !== 'canvas')
            return native('unsupported');
        const batch = await owner.engine.render(() => {
            const targets = [];
            for (const s of series)
                collect(s, items, targets);
            for (const item of items) {
                if (item.placeholder === 'hidden')
                    placeholders.push(patch(item, {}, true));
                if (item.placeholder === 'previous') {
                    const last = owner.previous.get(item.text);
                    const { rule, params } = item.targets.normal;
                    if (last && last.render === rule.render && last.seriesId === params.seriesId) {
                        placeholders.push(patch(item, { normal: last.tile }));
                    }
                }
            }
            return targets;
        }, job.signal);
        if (stale())
            return cancelled();
        const hadPlaceholder = placeholders.length > 0;
        restore();
        if (batch.result.mode !== 'html') {
            owner.previous = new WeakMap();
            if (hadPlaceholder)
                zr.refreshImmediately();
            return batch.result;
        }
        for (const item of items) {
            if (textAt(item.data, item.index) !== item.text)
                continue;
            const tiles = {};
            for (const state of Object.keys(item.targets)) {
                const tile = tileFor(item.targets[state]);
                if (tile)
                    tiles[state] = tile;
            }
            owner.previous.delete(item.text);
            if (!Object.keys(tiles).length)
                continue;
            owner.undo.push(patch(item, tiles));
            if (tiles.normal) {
                const { rule, params } = item.targets.normal;
                owner.previous.set(item.text, { tile: tiles.normal, render: rule.render, seriesId: params.seriesId });
            }
        }
        api.updateLabelLayout?.();
        if (!stale())
            zr.refreshImmediately();
        return stale() ? cancelled() : batch.result;
    })().catch((error) => {
        if (stale())
            return cancelled();
        for (const undo of owner.undo.splice(0))
            undo();
        return native('error', error);
    }).finally(() => {
        clearInterval(watchdog);
        job.signal.removeEventListener('abort', restore);
        restore();
    });
}
/** Register before echarts.init. Nothing is attached to the chart prototype. */
export function install(registers) {
    registers.registerUpdateLifecycle('series:beforeupdate', (_model, api) => {
        const session = sessions.get(api.getZr());
        if (session)
            stop(session);
    });
    registers.registerPostUpdate(update);
}
/** Wait across the next ECharts frame (including lazyUpdate) and superseding jobs. */
export async function whenHtmlLabelsReady(chart) {
    if (chart.isDisposed?.())
        return cancelled();
    const zr = chart.getZr?.();
    if (!zr)
        return native('unsupported');
    const win = chart.getDom?.()?.ownerDocument?.defaultView;
    if (win?.requestAnimationFrame) {
        await new Promise(resolve => {
            const id = win.requestAnimationFrame(() => { clearTimeout(timer); resolve(); });
            const timer = setTimeout(() => { win.cancelAnimationFrame(id); resolve(); }, 100);
        });
    }
    for (;;) {
        if (chart.isDisposed?.())
            return cancelled();
        const pending = sessions.get(zr)?.ready;
        if (!pending)
            return native('disabled');
        const result = await pending;
        if (chart.isDisposed?.())
            return cancelled();
        if (sessions.get(zr)?.ready === pending)
            return result;
    }
}
