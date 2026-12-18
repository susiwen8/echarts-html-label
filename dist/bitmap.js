export class Limit extends Error {
}
class Timeout extends Error {
}
export function positive(n, name, zero = false) {
    if (!Number.isSafeInteger(n) || n < (zero ? 0 : 1))
        throw new RangeError(name);
    return n;
}
export function context(doc) {
    const canvas = doc.createElement('canvas');
    canvas.setAttribute('content', 'drawable');
    if (canvas.content !== 'drawable')
        return;
    const ctx = canvas.getContext('2d');
    if (ctx && typeof ctx.drawElementImage === 'function')
        return { canvas, ctx };
}
export function paint(canvas, signal, ms, draw) {
    return new Promise((resolve, reject) => {
        const cleanup = () => {
            clearTimeout(timer);
            canvas.removeEventListener('paint', ready);
            signal.removeEventListener('abort', abort);
        };
        const abort = () => { cleanup(); reject(new Error('Cancelled')); };
        const ready = () => {
            cleanup();
            try {
                draw();
                resolve();
            }
            catch (error) {
                reject(error);
            }
        };
        const timer = setTimeout(() => { cleanup(); reject(new Timeout('paint timeout')); }, ms);
        canvas.addEventListener('paint', ready, { once: true });
        signal.addEventListener('abort', abort, { once: true });
        if (signal.aborted)
            abort();
        else {
            try {
                canvas.requestPaint?.();
            }
            catch (error) {
                cleanup();
                reject(error);
            }
        }
    });
}
function asError(error) {
    return error instanceof Error ? error : new Error(String(error));
}
export function reason(error) {
    return error instanceof Limit ? 'limit' : error instanceof Timeout ? 'timeout' : 'error';
}
// One abort listener and timer per batch, even when there are hundreds of images.
export async function waitForAssets(doc, tasks, signal, ms) {
    const waiting = new Set();
    const promises = [];
    for (const task of tasks) {
        if (task.failure)
            continue;
        const images = Array.from(task.box.querySelectorAll?.('img') ?? []);
        if (!images.length)
            continue;
        waiting.add(task);
        promises.push(Promise.all(images.map(async (img) => {
            img.loading = 'eager';
            await img.decode();
        })).then(() => { waiting.delete(task); }, error => {
            if (waiting.delete(task))
                task.failure = asError(error);
        }));
    }
    if (doc.fonts) {
        // Start font requests before reading FontFaceSet.ready, even for fixed boxes.
        void tasks[0].box.offsetWidth;
        if (doc.fonts.status === 'loading') {
            promises.push(doc.fonts.ready.then(() => { }));
        }
    }
    if (!promises.length)
        return;
    let timer;
    let stop;
    try {
        await Promise.race([Promise.all(promises), new Promise((resolve, reject) => {
                stop = () => reject(new Error('Cancelled'));
                signal.addEventListener('abort', stop, { once: true });
                timer = setTimeout(() => {
                    const error = new Timeout('Asset timeout');
                    for (const task of waiting)
                        task.failure = error;
                    waiting.clear();
                    if (doc.fonts?.status === 'loading')
                        reject(error);
                    else
                        resolve();
                }, ms);
                if (signal.aborted)
                    stop();
            })]);
    }
    finally {
        clearTimeout(timer);
        signal.removeEventListener('abort', stop);
    }
}
export function createTask(doc, rule, content, key, pooled) {
    const box = pooled ?? doc.createElement('div');
    box.setAttribute('drawable', '');
    box.style.cssText = 'position:absolute;top:0;left:0;display:grid;box-sizing:border-box;'
        + 'margin:0;padding:0;border:0;overflow:hidden;width:max-content;height:max-content';
    if (rule.width)
        box.style.width = rule.width + 'px';
    if (rule.height)
        box.style.height = rule.height + 'px';
    if (typeof content === 'string')
        box.textContent = content;
    else if ('mountBatch' in content && content.kind === 'ehl-snapshot') {
        return { box, component: content, key, width: rule.width ?? 0, height: rule.height ?? 0 };
    }
    else {
        if (!('nodeType' in content) || content.nodeType !== 1 || content.parentNode || content.ownerDocument !== doc)
            throw new TypeError('Return a new detached element from the chart document');
        box.append(content);
    }
    return { box, key, width: rule.width ?? 0, height: rule.height ?? 0 };
}
// Group only cache misses. Mount after the drawable boxes enter the document,
// before starting font/image waits or taking layout measurements.
export async function mountComponents(tasks, mounted, signal, timeout) {
    const groups = new Map();
    for (const task of tasks) {
        const mount = task.component?.mountBatch;
        if (!mount)
            continue;
        if (!groups.has(mount))
            groups.set(mount, []);
        groups.get(mount).push(task);
    }
    await Promise.all([...groups].map(async ([mount, group]) => {
        if (signal.aborted)
            return;
        let timer;
        let abort;
        try {
            const batch = mount(group.map(task => ({
                target: task.box, value: task.component.value,
                fail(error) { task.failure ?? (task.failure = asError(error)); }
            })), signal);
            mounted.push(batch);
            await Promise.race([batch.ready, new Promise((resolve, reject) => {
                    timer = setTimeout(() => reject(new Timeout('Component commit timeout')), timeout);
                    abort = resolve;
                    signal.addEventListener('abort', abort, { once: true });
                    if (signal.aborted)
                        resolve();
                })]);
        }
        catch (error) {
            for (const task of group)
                task.failure ?? (task.failure = asError(error));
        }
        finally {
            clearTimeout(timer);
            if (abort)
                signal.removeEventListener('abort', abort);
        }
    }));
}
export async function rasterize(doc, support, tasks, order, rejected, ratio, budget, timeout, wait, signal, store) {
    const { canvas, ctx } = support;
    canvas.setAttribute('aria-hidden', 'true');
    canvas.setAttribute('data-echarts-html-label', '');
    canvas.setAttribute('inert', '');
    canvas.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;opacity:0;'
        + 'width:1px;height:1px;display:block;margin:0;padding:0;border:0';
    for (const task of tasks)
        canvas.append(task.box);
    doc.body.append(canvas);
    const mounted = [];
    try {
        if (tasks.some(task => task.component)) {
            await mountComponents(tasks, mounted, signal, timeout);
            if (signal.aborted)
                return;
        }
        if (wait && (doc.fonts || tasks.some(t => t.box.querySelector?.('img')))) {
            await waitForAssets(doc, tasks, signal, timeout);
        }
        if (signal.aborted)
            return;
        const scratchBudget = budget;
        let maxW = 0, maxH = 0;
        const sizes = [];
        // Respect priority across both cached and freshly measured bitmaps.
        for (const task of order) {
            if ('image' in task) {
                if (task.bytes > budget)
                    rejected.add(task);
                else
                    budget -= task.bytes;
                continue;
            }
            if (task.failure)
                continue;
            try {
                if (!task.width || !task.height) {
                    const rect = task.box.getBoundingClientRect();
                    task.width || (task.width = Math.ceil(rect.width));
                    task.height || (task.height = Math.ceil(rect.height));
                }
                const w = Math.ceil(task.width * ratio), h = Math.ceil(task.height * ratio);
                if (!(w > 0 && h > 0))
                    throw new Error('Empty HTML label');
                const nextW = Math.max(w, maxW), nextH = Math.max(h, maxH);
                if (w * h * 4 > budget || nextW * nextH * 4 > scratchBudget
                    || Math.max(w, h) > 8192)
                    throw new Limit('Bitmap budget');
                maxW = nextW;
                maxH = nextH;
                budget -= w * h * 4;
                sizes.push({ task, w, h });
            }
            catch (error) {
                task.failure = asError(error);
            }
        }
        if (!sizes.length)
            return;
        canvas.width = maxW;
        canvas.height = maxH;
        canvas.style.width = Math.ceil(maxW / ratio) + 'px';
        canvas.style.height = Math.ceil(maxH / ratio) + 'px';
        await paint(canvas, signal, timeout, () => {
            for (const { task, w, h } of sizes) {
                if (task.failure)
                    continue;
                try {
                    ctx.clearRect(0, 0, w, h);
                    ctx.drawElementImage(task.box, 0, 0, w, h);
                    if (store) {
                        task.tile = store(canvas, task, w, h);
                        continue;
                    }
                    const image = doc.createElement('canvas');
                    image.width = w;
                    image.height = h;
                    const copy = image.getContext('2d');
                    if (!copy)
                        throw new Error('Cannot create label bitmap');
                    copy.drawImage(canvas, 0, 0, w, h, 0, 0, w, h);
                    task.tile = { image, width: task.width, height: task.height, bytes: w * h * 4 };
                }
                catch (error) {
                    task.failure = asError(error);
                }
            }
        });
    }
    catch (error) {
        for (const task of tasks)
            task.failure ?? (task.failure = asError(error));
    }
    finally {
        // Always let the frameworks detach effects and listeners before recycling boxes.
        if (mounted.length)
            await Promise.allSettled(mounted.map(async (batch) => batch.dispose()));
        canvas.remove();
        canvas.width = canvas.height = 0;
    }
}
