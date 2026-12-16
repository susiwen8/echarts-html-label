import { place } from './layout.js';
export function makeSlot(box, tile, key) {
    // A unique transparent image reserves space in the ordinary rich-text layout.
    // Its identity, rather than display-list order or private data indices, is the join key.
    const anchor = box.ownerDocument.createElement('canvas');
    anchor.width = anchor.height = 1;
    box.removeAttribute('drawable');
    box.remove();
    Object.assign(box.style, { width: tile.width + 'px', height: tile.height + 'px', transformOrigin: '0 0' });
    return { anchor, tile, box, key };
}
export function createOverlay(chart) {
    let surface;
    let observer;
    const measured = new WeakMap();
    let root;
    let items = new Map();
    let keyed = new Map();
    let painted = [];
    let guides;
    let lines = [];
    function sync() {
        if (!surface || !root || chart.isDisposed?.())
            return;
        const candidates = [];
        const width = surface.getWidth(), height = surface.getHeight();
        for (const el of surface.storage.getDisplayList()) {
            if (el.type !== 'image' || el.invisible || el.ignore)
                continue;
            const s = el.style;
            const item = s.image && items.get(s.image);
            if (!item || (s.opacity ?? 1) <= 0)
                continue;
            const [a, b, c, d, e, f] = el.transform ?? [1, 0, 0, 1, 0, 0];
            const size = measured.get(item.box) ?? item.tile;
            const w = s.width * size.width / item.tile.width, h = s.height * size.height / item.tile.height;
            // Keep the original bottom centre attached to the chart as content expands.
            const x = s.x + (s.width - w) / 2, y = s.y + s.height - h;
            const tx = e + a * x + c * y, ty = f + b * x + d * y;
            let anchor;
            if (item.rule.layout && item.rule.anchor) {
                try {
                    const point = item.rule.anchor(item.params);
                    if (point && point.every(Number.isFinite)) {
                        if (point[0] < 0 || point[0] > width || point[1] < 0 || point[1] > height)
                            continue;
                        anchor = point;
                    }
                }
                catch { /* If an axis is transiently absent, keep the unconnected label. */ }
            }
            candidates.push({ item, anchor, layout: item.rule.layout, priority: item.priority, opacity: s.opacity ?? 1,
                x: tx + Math.min(0, a * w) + Math.min(0, c * h), y: ty + Math.min(0, b * w) + Math.min(0, d * h),
                width: Math.abs(a * w) + Math.abs(c * h), height: Math.abs(b * w) + Math.abs(d * h),
                matrix: [a * w / size.width, b * w / size.width, c * h / size.height, d * h / size.height, tx, ty] });
        }
        const positions = place(candidates, width, height);
        const visible = new Set();
        painted = [];
        lines = [];
        for (const entry of candidates) {
            const shift = positions.get(entry);
            if (!shift)
                continue;
            entry.matrix[4] += shift.dx;
            entry.matrix[5] += shift.dy;
            if (entry.anchor && Math.hypot(shift.dx, shift.dy) > 1) {
                const [ax, ay] = entry.anchor;
                const left = entry.x + shift.dx, top = entry.y + shift.dy;
                const x = Math.max(left, Math.min(left + entry.width, ax));
                const y = Math.max(top, Math.min(top + entry.height, ay));
                const length = Math.hypot(x - ax, y - ay);
                if (length > 6)
                    lines.push([ax + 6 * (x - ax) / length, ay + 6 * (y - ay) / length, x, y]);
            }
            const { box } = entry.item;
            visible.add(entry.item);
            if (box.parentNode !== root)
                root.append(box);
            box.style.transform = 'matrix(' + entry.matrix.join(',') + ')';
            box.style.opacity = String(entry.opacity);
            box.style.zIndex = String(painted.length);
            painted.push(entry);
        }
        if (lines.length && !guides) {
            const svg = root.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'svg');
            svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
            svg.setAttribute('aria-hidden', 'true');
            guides = root.ownerDocument.createElementNS(svg.namespaceURI, 'path');
            guides.style.cssText = 'stroke:#8793ab;stroke-width:1;fill:none';
            svg.append(guides);
            root.prepend(svg);
        }
        guides?.setAttribute('d', lines.map(([a, b, c, d]) => 'M' + a + ' ' + b + 'L' + c + ' ' + d).join(''));
        for (const item of items.values()) {
            if (!visible.has(item) && item.box.parentNode === root)
                item.box.remove();
        }
    }
    function available() {
        const zr = chart.getZr?.();
        const viewport = zr?.painter?.getViewportRoot?.();
        return !!(zr?.storage && viewport && viewport.tagName !== 'CANVAS' && chart.renderToCanvas);
    }
    function dispose() {
        if (surface && !chart.isDisposed?.())
            surface.off('rendered', sync);
        observer?.disconnect();
        observer = undefined;
        root?.remove();
        root = surface = undefined;
        guides = undefined;
        lines = [];
        keyed.clear();
        items.clear();
        painted = [];
    }
    function commit(next) {
        if (!next.length) {
            if (root)
                dispose();
            return;
        }
        if (!root) {
            surface = chart.getZr();
            const viewport = surface.painter.getViewportRoot();
            root = viewport.ownerDocument.createElement('div');
            root.setAttribute('data-ehl-layer', '');
            root.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:1;user-select:text';
            // Prevent controls and selection gestures from triggering chart actions underneath.
            for (const event of ['click', 'dblclick', 'mousedown', 'mouseup', 'mousemove', 'pointerdown', 'pointerup',
                'pointermove', 'touchstart', 'touchmove', 'touchend', 'contextmenu', 'wheel']) {
                root.addEventListener(event, e => e.stopPropagation());
            }
            viewport.append(root);
            surface.on('rendered', sync);
        }
        observer?.disconnect();
        const Resize = root.ownerDocument.defaultView?.ResizeObserver;
        if (Resize && !observer && next.some(t => t.rule.observeSize)) {
            observer = new Resize(entries => {
                let changed = false;
                for (const { target, contentRect } of entries) {
                    const box = target;
                    if (box.parentNode !== root || !contentRect.width || !contentRect.height)
                        continue;
                    const old = measured.get(box);
                    const width = Math.ceil(contentRect.width), height = Math.ceil(contentRect.height);
                    if (old?.width === width && old.height === height)
                        continue;
                    measured.set(box, { width, height });
                    changed = true;
                }
                if (changed)
                    sync();
            });
        }
        const previous = items;
        items = new Map();
        keyed = new Map();
        for (const item of next) {
            items.set(item.anchor, item);
            if (item.key)
                keyed.set(item.key, item);
            const dynamic = item.rule.observeSize && observer;
            item.box.style.width = dynamic && !item.rule.width ? 'max-content' : item.tile.width + 'px';
            item.box.style.height = dynamic && !item.rule.height ? 'max-content' : item.tile.height + 'px';
            if (dynamic)
                dynamic.observe(item.box);
            else
                measured.delete(item.box);
            item.box.style.pointerEvents = item.rule.interactive ? 'auto' : 'none';
            item.box.style.userSelect = item.rule.interactive ? 'text' : 'none';
            item.box.toggleAttribute('inert', !item.rule.interactive);
        }
        for (const [anchor, item] of previous)
            if (!items.has(anchor))
                item.box.remove();
        sync();
    }
    function getDataURL(options = {}) {
        if (chart.isDisposed?.())
            throw new Error('Disposed');
        if (!root || !surface)
            return chart.getDataURL(options);
        const base = chart.renderToCanvas(options);
        sync();
        const canvas = root.ownerDocument.createElement('canvas');
        canvas.width = base.width;
        canvas.height = base.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(base, 0, 0);
        ctx.scale(base.width / surface.getWidth(), base.height / surface.getHeight());
        ctx.beginPath();
        ctx.strokeStyle = '#8793ab';
        for (const [x, y, u, v] of lines) {
            ctx.moveTo(x, y);
            ctx.lineTo(u, v);
        }
        ctx.stroke();
        for (const { item, matrix, opacity } of painted) {
            ctx.save();
            ctx.transform(...matrix);
            ctx.globalAlpha = opacity;
            ctx.drawImage(item.tile.image, 0, 0, item.tile.width, item.tile.height);
            ctx.restore();
        }
        return canvas.toDataURL('image/' + (options.type ?? 'png'));
    }
    return { available, lookup: (key) => keyed.get(key), commit, dispose, getDataURL };
}
