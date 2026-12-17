import { createEngine, tileFor, tokenStyle } from './engine.js';
const labelTypes = ['bar', 'line', 'scatter', 'pie', 'graph', 'tree', 'sankey', 'heatmap',
    'funnel', 'sunburst', 'chord', 'lines', 'treemap', 'map', 'effectScatter', 'pictorialBar', 'radar'];
/** A typed label usable inside a standard EChartsOption. */
export function htmlLabel(config) {
    return { show: true, ...config, renderMode: 'html' };
}
const states = ['emphasis', 'select', 'blur'];
const supported = new Set(labelTypes);
function enabled(label) {
    return label?.renderMode === 'html' && typeof label.htmlFormatter === 'function';
}
function optedIn(series) {
    const o = series.option;
    if (series.subType === 'gauge')
        return enabled(o.title) || enabled(o.detail);
    return supported.has(series.subType) && (enabled(o.label)
        || (series.subType === 'treemap' && enabled(o.upperLabel)));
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
function hosts(series, api, data) {
    const type = series.subType;
    if (type === 'gauge') {
        const view = api.getViewOfSeriesModel?.(series);
        return (i, emit) => {
            const title = view?._titleEls?.[i];
            const detail = view?._detailEls?.[i];
            if (title)
                emit(title, 'title', () => view?._titleEls?.[i] === title);
            // Native value tweens rewrite text on every frame.
            if (detail && !(series.isAnimationEnabled?.() && data.getItemModel(i).get(['detail', 'valueAnimation']))) {
                emit(detail, 'detail', () => view?._detailEls?.[i] === detail);
            }
        };
    }
    const axes = type === 'radar'
        ? series.coordinateSystem?.getIndicatorAxes?.() : undefined;
    return (i, emit) => {
        // ECharts adds a synthetic parent above the user's top-level regions.
        if (type === 'treemap' && data.tree?.root?.dataIndex === i)
            return;
        const root = data.getItemGraphicEl(i);
        if (!root)
            return;
        function visit(host) {
            const text = host.getTextContent?.();
            if (!text)
                return;
            const current = () => data.getItemGraphicEl(i) === root && host.getTextContent?.() === text;
            if (type === 'radar') {
                const dim = host.__dimIdx;
                if (dim === undefined || !Number.isInteger(dim))
                    return;
                emit(text, 'label', current, { dimensionIndex: dim, indicatorName: axes?.[dim]?.name,
                    dimensionValue: data.get(data.getDimension(dim), i) });
            }
            else if (type === 'treemap') {
                const upper = host === root;
                const layout = data.getItemLayout?.(i);
                const inset = (layout?.borderWidth ?? 0) * 2;
                emit(text, upper ? 'upperLabel' : 'label', current, layout ? {
                    availableWidth: Math.max(0, layout.width - inset),
                    availableHeight: Math.max(0, upper ? layout.upperLabelHeight : layout.height - inset)
                } : undefined);
            }
            else
                emit(text, 'label', current);
        }
        if (type === 'radar' || type === 'map' || type === 'effectScatter' || type === 'pictorialBar' || type === 'treemap') {
            visit(root);
            root.traverse?.(child => { if (child !== root)
                visit(child); });
        }
        else
            visit(root.getTextContent?.() ? root : root.getSymbolPath?.() ?? root);
    };
}
function collect(series, api, items, targets) {
    const option = series.option;
    const data = series.getData();
    const find = hosts(series, api, data);
    const seen = new Set();
    for (let i = 0; i < data.count(); i++) {
        let row;
        find(i, (text, role, current, extra) => {
            const label = option[role];
            if (!enabled(label) || seen.has(text) || !data.getItemModel(i).get([role, 'show']))
                return;
            seen.add(text);
            row ?? (row = paramsFor(series, data, i));
            const params = { ...row, labelRole: role, ...extra };
            const item = { text, current, targets: {}, nativeStates: new Set(), placeholder: label.htmlPlaceholder };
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
                const override = option[state]?.[role];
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
        });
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
        if (optedIn(s))
            series.push(s);
    });
    if (!series.length || api.isSSR?.()) {
        sessions.delete(zr);
        return;
    }
    if (!session) {
        session = { engine: createEngine(api, {}, 'declarative'), previous: new WeakMap(), undo: [] };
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
                collect(s, api, items, targets);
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
            if (!item.current())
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
