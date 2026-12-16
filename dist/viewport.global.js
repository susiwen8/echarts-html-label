"use strict";
var EChartsViewportLabels = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/viewport.ts
  var viewport_exports = {};
  __export(viewport_exports, {
    createViewportLabels: () => createViewportLabels
  });

  // src/selection.ts
  function selectPoints(frame, options, limit) {
    const { data, x, y, width, height } = frame;
    const gap = options.gap ?? 6;
    const w = options.width + gap, h = options.height + gap;
    const cols = Math.ceil(width / w);
    const dx = data.mapDimension("x"), dy = data.mapDimension("y");
    const cells = /* @__PURE__ */ new Map();
    let visible = 0;
    const n = data.count();
    for (let i = 0; i < n; i++) {
      const a = data.get(dx, i), b = data.get(dy, i);
      if (!(a >= x[0] && a <= x[1] && b >= y[0] && b <= y[1])) continue;
      const px = x[2] + (a - x[0]) * x[3], py = y[2] + (b - y[0]) * y[3];
      if (px < 0 || px > width || py < 0 || py > height) continue;
      visible++;
      const left = Math.round(px - options.width / 2), top = Math.round(py - options.height - 5);
      if (left < 0 || top < 0 || left + options.width > width || top + options.height > height) continue;
      const col = Math.floor(left / w), row = Math.floor(top / h);
      const cell = row * cols + col;
      const dataIndex = data.getRawIndex(i);
      const score = options.priority ? options.priority({ x: a, y: b, dataIndex }) : -((left / w - col - 0.5) ** 2 + (top / h - row - 0.5) ** 2);
      if (!Number.isFinite(score) || (cells.get(cell)?.score ?? -Infinity) >= score) continue;
      cells.set(cell, { left, top, dataIndex, x: a, y: b, score });
    }
    const winners = [];
    const occupied = /* @__PURE__ */ new Map();
    for (const [cell, item] of [...cells].sort((a, b) => b[1].score - a[1].score)) {
      let collision = false;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const other = occupied.get(cell + i * cols + j);
        if (other && Math.abs(item.left - other.left) < w && Math.abs(item.top - other.top) < h) collision = true;
      }
      if (collision) continue;
      winners.push(item);
      occupied.set(cell, item);
      if (winners.length >= limit) break;
    }
    return { visible, winners };
  }

  // src/bitmap.ts
  var Limit = class extends Error {
  };
  var Timeout = class extends Error {
  };
  function positive(n, name, zero = false) {
    if (!Number.isSafeInteger(n) || n < (zero ? 0 : 1)) throw new RangeError(name);
    return n;
  }
  function context(doc) {
    const canvas = doc.createElement("canvas");
    canvas.setAttribute("content", "drawable");
    if (canvas.content !== "drawable") return;
    const ctx = canvas.getContext("2d");
    if (ctx && typeof ctx.drawElementImage === "function") return { canvas, ctx };
  }
  function paint(canvas, signal, ms, draw) {
    return new Promise((resolve, reject) => {
      const cleanup = () => {
        clearTimeout(timer);
        canvas.removeEventListener("paint", ready);
        signal.removeEventListener("abort", abort);
      };
      const abort = () => {
        cleanup();
        reject(new Error("Cancelled"));
      };
      const ready = () => {
        cleanup();
        try {
          draw();
          resolve();
        } catch (error) {
          reject(error);
        }
      };
      const timer = setTimeout(() => {
        cleanup();
        reject(new Timeout("paint timeout"));
      }, ms);
      canvas.addEventListener("paint", ready, { once: true });
      signal.addEventListener("abort", abort, { once: true });
      if (signal.aborted) abort();
      else {
        try {
          canvas.requestPaint?.();
        } catch (error) {
          cleanup();
          reject(error);
        }
      }
    });
  }
  function asError(error) {
    return error instanceof Error ? error : new Error(String(error));
  }
  async function waitForAssets(doc, tasks, signal, ms) {
    const waiting = /* @__PURE__ */ new Set();
    const promises = [];
    for (const task of tasks) {
      if (task.failure) continue;
      const images = Array.from(task.box.querySelectorAll?.("img") ?? []);
      if (!images.length) continue;
      waiting.add(task);
      promises.push(Promise.all(images.map(async (img) => {
        img.loading = "eager";
        await img.decode();
      })).then(() => {
        waiting.delete(task);
      }, (error) => {
        if (waiting.delete(task)) task.failure = asError(error);
      }));
    }
    if (doc.fonts) {
      void tasks[0].box.offsetWidth;
      if (doc.fonts.status === "loading") {
        promises.push(doc.fonts.ready.then(() => {
        }));
      }
    }
    if (!promises.length) return;
    let timer;
    let stop;
    try {
      await Promise.race([Promise.all(promises), new Promise((resolve, reject) => {
        stop = () => reject(new Error("Cancelled"));
        signal.addEventListener("abort", stop, { once: true });
        timer = setTimeout(() => {
          const error = new Timeout("Asset timeout");
          for (const task of waiting) task.failure = error;
          waiting.clear();
          if (doc.fonts?.status === "loading") reject(error);
          else resolve();
        }, ms);
        if (signal.aborted) stop();
      })]);
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", stop);
    }
  }
  function createTask(doc, rule, content, key, pooled) {
    const box = pooled ?? doc.createElement("div");
    box.setAttribute("drawable", "");
    box.style.cssText = "position:absolute;top:0;left:0;display:grid;box-sizing:border-box;margin:0;padding:0;border:0;overflow:hidden;width:max-content;height:max-content";
    if (rule.width) box.style.width = rule.width + "px";
    if (rule.height) box.style.height = rule.height + "px";
    if (typeof content === "string") box.textContent = content;
    else if ("mountBatch" in content && content.kind === "ehl-snapshot") {
      return { box, component: content, key, width: rule.width ?? 0, height: rule.height ?? 0 };
    } else {
      if (!("nodeType" in content) || content.nodeType !== 1 || content.parentNode || content.ownerDocument !== doc)
        throw new TypeError("Return a new detached element from the chart document");
      box.append(content);
    }
    return { box, key, width: rule.width ?? 0, height: rule.height ?? 0 };
  }
  async function mountComponents(tasks, mounted, signal, timeout) {
    const groups = /* @__PURE__ */ new Map();
    for (const task of tasks) {
      const mount = task.component?.mountBatch;
      if (!mount) continue;
      if (!groups.has(mount)) groups.set(mount, []);
      groups.get(mount).push(task);
    }
    await Promise.all([...groups].map(async ([mount, group]) => {
      if (signal.aborted) return;
      let timer;
      let abort;
      try {
        const batch = mount(group.map((task) => ({
          target: task.box,
          value: task.component.value,
          fail(error) {
            task.failure ?? (task.failure = asError(error));
          }
        })), signal);
        mounted.push(batch);
        await Promise.race([batch.ready, new Promise((resolve, reject) => {
          timer = setTimeout(() => reject(new Timeout("Component commit timeout")), timeout);
          abort = resolve;
          signal.addEventListener("abort", abort, { once: true });
          if (signal.aborted) resolve();
        })]);
      } catch (error) {
        for (const task of group) task.failure ?? (task.failure = asError(error));
      } finally {
        clearTimeout(timer);
        if (abort) signal.removeEventListener("abort", abort);
      }
    }));
  }
  async function rasterize(doc, support, tasks, order, rejected, ratio, budget, timeout, wait, signal, store) {
    const { canvas, ctx } = support;
    canvas.setAttribute("aria-hidden", "true");
    canvas.setAttribute("data-echarts-html-label", "");
    canvas.setAttribute("inert", "");
    canvas.style.cssText = "position:fixed;left:0;top:0;pointer-events:none;opacity:0;width:1px;height:1px;display:block;margin:0;padding:0;border:0";
    for (const task of tasks) canvas.append(task.box);
    doc.body.append(canvas);
    const mounted = [];
    try {
      if (tasks.some((task) => task.component)) {
        await mountComponents(tasks, mounted, signal, timeout);
        if (signal.aborted) return;
      }
      if (wait && (doc.fonts || tasks.some((t) => t.box.querySelector?.("img")))) {
        await waitForAssets(doc, tasks, signal, timeout);
      }
      if (signal.aborted) return;
      const scratchBudget = budget;
      let maxW = 0, maxH = 0;
      const sizes = [];
      for (const task of order) {
        if ("image" in task) {
          if (task.bytes > budget) rejected.add(task);
          else budget -= task.bytes;
          continue;
        }
        if (task.failure) continue;
        try {
          if (!task.width || !task.height) {
            const rect = task.box.getBoundingClientRect();
            task.width || (task.width = Math.ceil(rect.width));
            task.height || (task.height = Math.ceil(rect.height));
          }
          const w = Math.ceil(task.width * ratio), h = Math.ceil(task.height * ratio);
          if (!(w > 0 && h > 0)) throw new Error("Empty HTML label");
          const nextW = Math.max(w, maxW), nextH = Math.max(h, maxH);
          if (w * h * 4 > budget || nextW * nextH * 4 > scratchBudget || Math.max(w, h) > 8192) throw new Limit("Bitmap budget");
          maxW = nextW;
          maxH = nextH;
          budget -= w * h * 4;
          sizes.push({ task, w, h });
        } catch (error) {
          task.failure = asError(error);
        }
      }
      if (!sizes.length) return;
      canvas.width = maxW;
      canvas.height = maxH;
      canvas.style.width = Math.ceil(maxW / ratio) + "px";
      canvas.style.height = Math.ceil(maxH / ratio) + "px";
      await paint(canvas, signal, timeout, () => {
        for (const { task, w, h } of sizes) {
          if (task.failure) continue;
          try {
            ctx.clearRect(0, 0, w, h);
            ctx.drawElementImage(task.box, 0, 0, w, h);
            if (store) {
              task.tile = store(canvas, task, w, h);
              continue;
            }
            const image = doc.createElement("canvas");
            image.width = w;
            image.height = h;
            const copy = image.getContext("2d");
            if (!copy) throw new Error("Cannot create label bitmap");
            copy.drawImage(canvas, 0, 0, w, h, 0, 0, w, h);
            task.tile = { image, width: task.width, height: task.height, bytes: w * h * 4 };
          } catch (error) {
            task.failure = asError(error);
          }
        }
      });
    } catch (error) {
      for (const task of tasks) task.failure ?? (task.failure = asError(error));
    } finally {
      if (mounted.length) await Promise.allSettled(mounted.map(async (batch) => batch.dispose()));
      canvas.remove();
      canvas.width = canvas.height = 0;
    }
  }

  // src/viewport.ts
  function scale(axis) {
    if (axis?.type !== "value") return;
    const [a, b] = axis.scale.getExtent();
    const start = axis.toGlobalCoord(axis.dataToCoord(a));
    const end = axis.toGlobalCoord(axis.dataToCoord(b));
    if (!(b > a) || ![a, b, start, end].every(Number.isFinite)) return;
    return [a, b, start, (end - start) / (b - a)];
  }
  function read(chart, zr, index) {
    const model = chart.getModel?.();
    const series = model?.getSeriesByIndex(index);
    const coord = series?.coordinateSystem;
    if (!series || series.subType !== "scatter" || model?.isSeriesFiltered?.(series) || coord?.type !== "cartesian2d") return;
    const x = scale(coord.getAxis("x")), y = scale(coord.getAxis("y"));
    const width = zr.getWidth(), height = zr.getHeight();
    if (!x || !y || !width || !height) return;
    const data = series.getData();
    return { data, x, y, width, height, signature: [...x, ...y, width, height, data.count()].join("/") };
  }
  function atlas(doc, w, h, capacity) {
    const cols = Math.min(capacity, Math.max(1, Math.floor(1024 / w)));
    const rows = Math.max(1, Math.floor(1024 / h));
    const perPage = cols * rows;
    const pages = [];
    const cache = /* @__PURE__ */ new Map();
    function get(key) {
      const tile = cache.get(key);
      if (tile) {
        cache.delete(key);
        cache.set(key, tile);
      }
      return tile;
    }
    function put(key, source) {
      let tile;
      if (cache.size === capacity) {
        const oldest = cache.keys().next().value;
        tile = cache.get(oldest);
        cache.delete(oldest);
      } else {
        const i = cache.size;
        const last = capacity - capacity % cols;
        const page = i < last ? Math.floor(i / perPage) : Math.ceil(last / perPage);
        const offset = i < last ? i % perPage : i - last;
        if (!pages[page]) {
          const image = doc.createElement("canvas");
          image.width = Math.min(cols, capacity - i) * w;
          image.height = i < last ? h * Math.min(rows, (last - i) / cols) : h;
          pages.push(image);
        }
        tile = { image: pages[page], sx: offset % cols * w, sy: Math.floor(offset / cols) * h, width: w, height: h, bytes: w * h * 4 };
      }
      const ctx = tile.image.getContext("2d");
      ctx.clearRect(tile.sx, tile.sy, w, h);
      ctx.drawImage(source, 0, 0, w, h, tile.sx, tile.sy, w, h);
      cache.set(key, tile);
      return tile;
    }
    function clear() {
      cache.clear();
      for (const page of pages) page.width = page.height = 0;
      pages.length = 0;
    }
    return { get, put, clear, stats: () => ({ entries: cache.size, atlasBytes: pages.reduce((sum, p) => sum + p.width * p.height * 4, 0) }) };
  }
  function createViewportLabels(chart, options) {
    const index = positive(options.seriesIndex ?? 0, "seriesIndex", true);
    const width = positive(options.width, "width"), height = positive(options.height, "height");
    positive(options.gap ?? 6, "gap", true);
    const doc = chart.getDom?.()?.ownerDocument ?? globalThis.document;
    const ratio = options.pixelRatio ?? Math.min(3, doc?.defaultView?.devicePixelRatio || 1);
    if (!Number.isFinite(ratio) || ratio <= 0 || ratio > 8) throw new RangeError("pixelRatio");
    const w = Math.ceil(width * ratio), h = Math.ceil(height * ratio);
    const budget = positive(options.maxBytes ?? 16 * 1024 * 1024, "maxBytes");
    const capacity = Math.min(positive(options.maxCacheEntries ?? 512, "maxCacheEntries"), Math.floor(budget / (w * h * 4)));
    if (!capacity || Math.max(w, h) > 8192) throw new RangeError("Atlas cell exceeds budget");
    const limit = Math.min(capacity, positive(options.maxLabels ?? 120, "maxLabels"));
    const timeout = positive(options.timeoutMs ?? 2500, "timeoutMs");
    const sprites = atlas(doc, w, h, capacity);
    const pool = [];
    const zr = chart.getZr?.();
    const root = zr?.painter?.getViewportRoot?.();
    const enabled = !!(doc?.body && root && root.tagName !== "CANVAS" && zr?.painter.getType() === "canvas" && chart.renderToCanvas && context(doc));
    let layer;
    let current;
    let active;
    let pending;
    let disposed = false;
    function initial() {
      return {
        mode: "native",
        visible: 0,
        selected: 0,
        rendered: 0,
        reused: 0,
        failed: 0,
        compact: false,
        ...sprites.stats(),
        layerBytes: 0,
        elapsedMs: 0
      };
    }
    let stats = initial();
    let painted = [];
    function draw(ctx, item, tile) {
      ctx.drawImage(tile.image, tile.sx, tile.sy, w, h, item.left, item.top, width, height);
    }
    async function update(frame, signal) {
      const start = performance.now();
      const { visible, winners } = selectPoints(frame, options, limit);
      const compact = !!options.compact && visible > limit;
      const render = compact ? options.compact : options.render;
      const next = { ...initial(), mode: "html", visible, compact, selected: winners.length };
      if (!layer) {
        layer = doc.createElement("canvas");
        layer.setAttribute("data-ehl-viewport", "");
        layer.setAttribute("aria-hidden", "true");
        layer.style.cssText = "position:absolute;inset:0;pointer-events:none;width:100%;height:100%;z-index:1";
        root.append(layer);
      }
      const lw = Math.ceil(frame.width * ratio), lh = Math.ceil(frame.height * ratio);
      if (layer.width !== lw || layer.height !== lh) {
        layer.width = lw;
        layer.height = lh;
      }
      next.layerBytes = lw * lh * 4;
      const ctx = layer.getContext("2d");
      ctx.setTransform(lw / frame.width, 0, 0, lh / frame.height, 0, 0);
      ctx.clearRect(0, 0, frame.width, frame.height);
      painted = [];
      const tasks = /* @__PURE__ */ new Map();
      const missing = [];
      for (const item of winners) {
        try {
          const id = options.key ? options.key(item) : [item.dataIndex, item.x, item.y].join("/");
          if (typeof id !== "string" && !Number.isFinite(id)) throw new TypeError("Invalid viewport key");
          const key = JSON.stringify([compact, id]);
          const tile = sprites.get(key);
          if (tile) {
            draw(ctx, item, tile);
            painted.push({ item, key });
            next.reused++;
            continue;
          }
          if (!tasks.has(key)) {
            const content = render(item);
            if (content === null) continue;
            tasks.set(key, createTask(doc, options, content, key, pool.pop()));
          }
          missing.push({ item, key });
        } catch (error) {
          next.failed++;
          next.error ?? (next.error = error);
        }
      }
      if (tasks.size) {
        const batch = [...tasks.values()];
        try {
          const support = context(doc);
          if (!support) throw new Error("HTML-in-Canvas unavailable");
          await rasterize(
            doc,
            support,
            batch,
            new Set(batch),
            /* @__PURE__ */ new Set(),
            ratio,
            budget,
            timeout,
            true,
            signal,
            (canvas, task) => sprites.put(task.key, canvas)
          );
          if (signal.aborted) return;
          next.rendered = batch.filter((task) => task.tile).length;
          for (const entry of missing) {
            const task = tasks.get(entry.key);
            if (!task.tile) {
              next.failed++;
              next.error ?? (next.error = task.failure);
              continue;
            }
            draw(ctx, entry.item, task.tile);
            painted.push(entry);
          }
          next.reused = painted.length - next.rendered;
        } finally {
          for (const { box } of batch) {
            box.remove();
            box.replaceChildren();
            if (!disposed && pool.length < limit) pool.push(box);
          }
        }
      }
      stats = { ...next, ...sprites.stats(), elapsedMs: performance.now() - start };
    }
    function reset(error) {
      active?.abort();
      current = pending = void 0;
      layer?.remove();
      layer = void 0;
      painted = [];
      stats = { ...initial(), error };
    }
    function refresh() {
      if (!enabled || disposed || chart.isDisposed?.()) return;
      try {
        const frame = read(chart, zr, index);
        if (!frame) {
          reset();
          return;
        }
        if (current?.signature === frame.signature && current.data === frame.data) return;
        active?.abort();
        current = frame;
        const job = active = new AbortController();
        pending = update(frame, job.signal).catch((error) => {
          if (!job.signal.aborted) reset(error);
        });
      } catch (error) {
        reset(error);
      }
    }
    async function whenReady() {
      refresh();
      for (; ; ) {
        const job = pending;
        await job;
        if (disposed || chart.isDisposed?.()) throw new Error("Disposed");
        if (pending === job) return { ...stats };
      }
    }
    function getDataURL(opts = {}) {
      if (disposed || chart.isDisposed?.()) throw new Error("Disposed");
      if (!current || !layer) return chart.getDataURL(opts);
      const base = chart.renderToCanvas(opts);
      const canvas = doc.createElement("canvas");
      canvas.width = base.width;
      canvas.height = base.height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(base, 0, 0);
      ctx.scale(base.width / current.width, base.height / current.height);
      for (const { key, item } of painted) {
        const tile = sprites.get(key);
        if (tile) draw(ctx, item, tile);
      }
      return canvas.toDataURL("image/" + (opts.type ?? "png"));
    }
    if (enabled) {
      zr.on("rendered", refresh);
      refresh();
    }
    return {
      whenReady,
      getDataURL,
      getStats: () => ({ ...stats }),
      refresh() {
        current = void 0;
        return whenReady();
      },
      clearCache() {
        sprites.clear();
        reset();
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        if (enabled && !chart.isDisposed?.()) zr.off("rendered", refresh);
        sprites.clear();
        pool.length = 0;
        reset();
      }
    };
  }
  return __toCommonJS(viewport_exports);
})();
