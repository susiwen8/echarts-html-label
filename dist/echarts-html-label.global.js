"use strict";
var EChartsHtmlLabel = (() => {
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

  // src/index.ts
  var index_exports = {};
  __export(index_exports, {
    createHtmlLabels: () => createHtmlLabels,
    htmlLabel: () => htmlLabel,
    install: () => install,
    supportsHtmlLabels: () => supportsHtmlLabels,
    whenHtmlLabelsReady: () => whenHtmlLabelsReady
  });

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
  function reason(error) {
    return error instanceof Limit ? "limit" : error instanceof Timeout ? "timeout" : "error";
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
    let stop2;
    try {
      await Promise.race([Promise.all(promises), new Promise((resolve, reject) => {
        stop2 = () => reject(new Error("Cancelled"));
        signal.addEventListener("abort", stop2, { once: true });
        timer = setTimeout(() => {
          const error = new Timeout("Asset timeout");
          for (const task of waiting) task.failure = error;
          waiting.clear();
          if (doc.fonts?.status === "loading") reject(error);
          else resolve();
        }, ms);
        if (signal.aborted) stop2();
      })]);
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", stop2);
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

  // src/layout.ts
  function place(items, width, height) {
    const result = /* @__PURE__ */ new Map();
    const grid = /* @__PURE__ */ new Map();
    const columns = Math.ceil(width / 96) + 1;
    function cells(box, margin, visit) {
      const x0 = Math.max(0, Math.floor((box.x - margin) / 96));
      const y0 = Math.max(0, Math.floor((box.y - margin) / 96));
      const x1 = Math.floor(Math.min(width, box.x + box.width + margin) / 96);
      const y1 = Math.floor(Math.min(height, box.y + box.height + margin) / 96);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        if (visit(y * columns + x)) return true;
      }
      return false;
    }
    function reserve(box) {
      cells(box, 0, (id) => {
        const cell = grid.get(id);
        if (cell) cell.push(box);
        else grid.set(id, [box]);
        return false;
      });
    }
    for (const { anchor } of items) {
      if (anchor) reserve({ x: anchor[0] - 5, y: anchor[1] - 5, width: 10, height: 10 });
    }
    const sorted = items.slice().sort((a, b) => Number(!!a.layout) - Number(!!b.layout) || b.priority - a.priority);
    for (const item of sorted) {
      const { x, y, width: w, height: h } = item;
      if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) continue;
      if (!item.anchor && (x >= width || y >= height || x + w <= 0 || y + h <= 0)) continue;
      const config = typeof item.layout === "object" ? item.layout : {};
      const pad = config.padding ?? 4;
      const gap = config.gap ?? 4;
      const limit = config.maxShift ?? 80;
      if (item.layout && (w + 2 * pad > width || h + 2 * pad > height)) continue;
      const baseX = item.layout ? Math.max(pad, Math.min(x, width - pad - w)) : x;
      const baseY = item.layout ? Math.max(pad, Math.min(y, height - pad - h)) : y;
      const tryAt = (left, top) => {
        const box = { x: left, y: top, width: w, height: h };
        if (item.layout) {
          if (left < pad || top < pad || left + w > width - pad || top + h > height - pad || Math.hypot(left - x, top - y) > limit) return false;
          if (cells(box, gap, (id) => grid.get(id)?.some((other) => left < other.x + other.width + gap && left + w + gap > other.x && top < other.y + other.height + gap && top + h + gap > other.y) ?? false)) return false;
        }
        reserve(box);
        result.set(item, { dx: left - x, dy: top - y });
        return true;
      };
      if (tryAt(baseX, baseY) || !item.layout) continue;
      if (item.anchor) {
        const [ax, ay] = item.anchor;
        const distance = 7 + gap;
        if (tryAt(baseX, ay + distance) || tryAt(ax + distance, ay - h / 2) || tryAt(ax - w - distance, ay - h / 2)) continue;
      }
      for (let step = 1; step <= 6; step++) {
        const dy = step * (h + gap), dx = step * (w + gap);
        if (Math.min(dx, dy) > limit) break;
        if (tryAt(baseX, baseY - dy) || tryAt(baseX, baseY + dy) || tryAt(baseX + dx, baseY) || tryAt(baseX - dx, baseY)) break;
      }
    }
    return result;
  }

  // src/overlay.ts
  function makeSlot(box, tile, key) {
    const anchor = box.ownerDocument.createElement("canvas");
    anchor.width = anchor.height = 1;
    box.removeAttribute("drawable");
    box.remove();
    Object.assign(box.style, { width: tile.width + "px", height: tile.height + "px", transformOrigin: "0 0" });
    return { anchor, tile, box, key };
  }
  function createOverlay(chart) {
    let surface;
    let observer;
    const measured = /* @__PURE__ */ new WeakMap();
    let root;
    let items = /* @__PURE__ */ new Map();
    let keyed = /* @__PURE__ */ new Map();
    let painted = [];
    let guides;
    let lines = [];
    function sync() {
      if (!surface || !root || chart.isDisposed?.()) return;
      const candidates = [];
      const width = surface.getWidth(), height = surface.getHeight();
      for (const el of surface.storage.getDisplayList()) {
        if (el.type !== "image" || el.invisible || el.ignore) continue;
        const s = el.style;
        const item = s.image && items.get(s.image);
        if (!item || (s.opacity ?? 1) <= 0) continue;
        const [a, b, c, d, e, f] = el.transform ?? [1, 0, 0, 1, 0, 0];
        const size = measured.get(item.box) ?? item.tile;
        const w = s.width * size.width / item.tile.width, h = s.height * size.height / item.tile.height;
        const x = s.x + (s.width - w) / 2, y = s.y + s.height - h;
        const tx = e + a * x + c * y, ty = f + b * x + d * y;
        let anchor;
        if (item.rule.layout && item.rule.anchor) {
          try {
            const point = item.rule.anchor(item.params);
            if (point && point.every(Number.isFinite)) {
              if (point[0] < 0 || point[0] > width || point[1] < 0 || point[1] > height) continue;
              anchor = point;
            }
          } catch {
          }
        }
        candidates.push({
          item,
          anchor,
          layout: item.rule.layout,
          priority: item.priority,
          opacity: s.opacity ?? 1,
          x: tx + Math.min(0, a * w) + Math.min(0, c * h),
          y: ty + Math.min(0, b * w) + Math.min(0, d * h),
          width: Math.abs(a * w) + Math.abs(c * h),
          height: Math.abs(b * w) + Math.abs(d * h),
          matrix: [a * w / size.width, b * w / size.width, c * h / size.height, d * h / size.height, tx, ty]
        });
      }
      const positions = place(candidates, width, height);
      const visible = /* @__PURE__ */ new Set();
      painted = [];
      lines = [];
      for (const entry of candidates) {
        const shift = positions.get(entry);
        if (!shift) continue;
        entry.matrix[4] += shift.dx;
        entry.matrix[5] += shift.dy;
        if (entry.anchor && Math.hypot(shift.dx, shift.dy) > 1) {
          const [ax, ay] = entry.anchor;
          const left = entry.x + shift.dx, top = entry.y + shift.dy;
          const x = Math.max(left, Math.min(left + entry.width, ax));
          const y = Math.max(top, Math.min(top + entry.height, ay));
          const length = Math.hypot(x - ax, y - ay);
          if (length > 6) lines.push([ax + 6 * (x - ax) / length, ay + 6 * (y - ay) / length, x, y]);
        }
        const { box } = entry.item;
        visible.add(entry.item);
        if (box.parentNode !== root) root.append(box);
        box.style.transform = "matrix(" + entry.matrix.join(",") + ")";
        box.style.opacity = String(entry.opacity);
        box.style.zIndex = String(painted.length);
        painted.push(entry);
      }
      if (lines.length && !guides) {
        const svg = root.ownerDocument.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
        svg.setAttribute("aria-hidden", "true");
        guides = root.ownerDocument.createElementNS(svg.namespaceURI, "path");
        guides.style.cssText = "stroke:#8793ab;stroke-width:1;fill:none";
        svg.append(guides);
        root.prepend(svg);
      }
      guides?.setAttribute("d", lines.map(([a, b, c, d]) => "M" + a + " " + b + "L" + c + " " + d).join(""));
      for (const item of items.values()) {
        if (!visible.has(item) && item.box.parentNode === root) item.box.remove();
      }
    }
    function available() {
      const zr = chart.getZr?.();
      const viewport = zr?.painter?.getViewportRoot?.();
      return !!(zr?.storage && viewport && viewport.tagName !== "CANVAS" && chart.renderToCanvas);
    }
    function dispose() {
      if (surface && !chart.isDisposed?.()) surface.off("rendered", sync);
      observer?.disconnect();
      observer = void 0;
      root?.remove();
      root = surface = void 0;
      guides = void 0;
      lines = [];
      keyed.clear();
      items.clear();
      painted = [];
    }
    function commit(next) {
      if (!next.length) {
        if (root) dispose();
        return;
      }
      if (!root) {
        surface = chart.getZr();
        const viewport = surface.painter.getViewportRoot();
        root = viewport.ownerDocument.createElement("div");
        root.setAttribute("data-ehl-layer", "");
        root.style.cssText = "position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:1;user-select:text";
        for (const event of [
          "click",
          "dblclick",
          "mousedown",
          "mouseup",
          "mousemove",
          "pointerdown",
          "pointerup",
          "pointermove",
          "touchstart",
          "touchmove",
          "touchend",
          "contextmenu",
          "wheel"
        ]) {
          root.addEventListener(event, (e) => e.stopPropagation());
        }
        viewport.append(root);
        surface.on("rendered", sync);
      }
      observer?.disconnect();
      const Resize = root.ownerDocument.defaultView?.ResizeObserver;
      if (Resize && !observer && next.some((t) => t.rule.observeSize)) {
        observer = new Resize((entries) => {
          let changed = false;
          for (const { target, contentRect } of entries) {
            const box = target;
            if (box.parentNode !== root || !contentRect.width || !contentRect.height) continue;
            const old = measured.get(box);
            const width = Math.ceil(contentRect.width), height = Math.ceil(contentRect.height);
            if (old?.width === width && old.height === height) continue;
            measured.set(box, { width, height });
            changed = true;
          }
          if (changed) sync();
        });
      }
      const previous = items;
      items = /* @__PURE__ */ new Map();
      keyed = /* @__PURE__ */ new Map();
      for (const item of next) {
        items.set(item.anchor, item);
        if (item.key) keyed.set(item.key, item);
        const dynamic = item.rule.observeSize && observer;
        item.box.style.width = dynamic && !item.rule.width ? "max-content" : item.tile.width + "px";
        item.box.style.height = dynamic && !item.rule.height ? "max-content" : item.tile.height + "px";
        if (dynamic) dynamic.observe(item.box);
        else measured.delete(item.box);
        item.box.style.pointerEvents = item.rule.interactive ? "auto" : "none";
        item.box.style.userSelect = item.rule.interactive ? "text" : "none";
        item.box.toggleAttribute("inert", !item.rule.interactive);
      }
      for (const [anchor, item] of previous) if (!items.has(anchor)) item.box.remove();
      sync();
    }
    function getDataURL(options = {}) {
      if (chart.isDisposed?.()) throw new Error("Disposed");
      if (!root || !surface) return chart.getDataURL(options);
      const base = chart.renderToCanvas(options);
      sync();
      const canvas = root.ownerDocument.createElement("canvas");
      canvas.width = base.width;
      canvas.height = base.height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(base, 0, 0);
      ctx.scale(base.width / surface.getWidth(), base.height / surface.getHeight());
      ctx.beginPath();
      ctx.strokeStyle = "#8793ab";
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
      return canvas.toDataURL("image/" + (options.type ?? "png"));
    }
    return { available, lookup: (key) => keyed.get(key), commit, dispose, getDataURL };
  }

  // src/engine.ts
  function tileFor(target) {
    if (target.slot) return { ...target.slot.tile, image: target.slot.anchor };
    const source = target.source;
    return source && ("image" in source ? source : source.tile);
  }
  function tokenStyle({ width, height, image }) {
    return { width, height, lineHeight: height, padding: 0, backgroundColor: { image } };
  }
  function fingerprint(value) {
    try {
      return JSON.stringify(value, (_key, v) => {
        if (typeof v === "function" || typeof v === "symbol" || typeof v === "number" && !Number.isFinite(v) || v && typeof v === "object" && !Array.isArray(v) && Object.getPrototypeOf(v) !== Object.prototype && Object.getPrototypeOf(v) !== null)
          throw new Error("Not plain data");
        return v;
      });
    } catch {
      return void 0;
    }
  }
  var revisions = /* @__PURE__ */ new WeakMap();
  function fontRevision(fonts) {
    if (!fonts) return 0;
    let revision = revisions.get(fonts);
    if (!revision) {
      const counter = { value: 0 };
      const bump = () => {
        counter.value++;
      };
      fonts.addEventListener("loadingdone", bump);
      fonts.addEventListener("loadingerror", bump);
      revisions.set(fonts, revision = counter);
    }
    return revision.value;
  }
  function createEngine(chart, options, overlay) {
    let generation = 0;
    const max = positive(options.maxLabels ?? 5e3, "maxLabels", true);
    const entries = positive(options.maxCacheEntries ?? 512, "maxCacheEntries", true);
    const budget = positive(options.maxBytes ?? 32 * 1024 * 1024, "maxBytes");
    const timeout = positive(options.timeoutMs ?? 2500, "timeoutMs");
    let ratio = options.pixelRatio ?? Math.min(3, globalThis.devicePixelRatio || 1);
    if (!Number.isFinite(ratio) || ratio <= 0 || ratio > 8) throw new RangeError("pixelRatio");
    const lru = /* @__PURE__ */ new Map();
    let bytes = 0;
    function cache(key, tile) {
      if (!entries) return;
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
    const unique = positive(options.maxUniqueLabels ?? 512, "maxUniqueLabels", true);
    const atomic = options.overflowStrategy === "fallback";
    const renderIds = /* @__PURE__ */ new WeakMap();
    let nextId = 0;
    let environment = "";
    let fontSet;
    function invalidate() {
      generation++;
      lru.clear();
      bytes = 0;
    }
    function checkEnvironment(doc) {
      if (overlay && doc.fonts !== fontSet) {
        fontSet?.removeEventListener("loadingdone", invalidate);
        fontSet?.removeEventListener("loadingerror", invalidate);
        fontSet = doc.fonts;
        fontSet?.addEventListener("loadingdone", invalidate);
        fontSet?.addEventListener("loadingerror", invalidate);
        invalidate();
      }
      const win = doc.defaultView;
      ratio = options.pixelRatio ?? Math.min(3, win?.devicePixelRatio || 1);
      const signature = JSON.stringify([
        ratio,
        overlay ? null : fontRevision(doc.fonts),
        win?.innerWidth,
        win?.innerHeight,
        win?.matchMedia?.("(prefers-color-scheme: dark)").matches,
        ...[doc.documentElement, doc.body, chart.getDom?.()].map((el) => [el?.className, el?.lang, el?.dir, el?.getAttribute?.("style"), el?.getAttribute?.("data-theme")])
      ]);
      if (signature !== environment) {
        invalidate();
        environment = signature;
      }
    }
    function cacheKey(rule, params, render2) {
      if (rule.cache === false) return;
      const prefix = [params.target, params.componentIndex, params.state, params.labelRole, params.dimensionIndex, rule.width, rule.height, rule.version];
      if (rule.key) {
        const id = rule.key(params);
        if (typeof id !== "string" && !Number.isFinite(id)) throw new TypeError("Invalid cache key");
        return JSON.stringify([...prefix, "key", id]);
      }
      if (rule.cache !== "auto") return;
      if (!renderIds.has(render2)) renderIds.set(render2, ++nextId);
      return fingerprint([...prefix, "auto", renderIds.get(render2), params]);
    }
    async function render(collect3, signal, reserved = { rows: 0, bytes: 0, rendered: 0 }) {
      const issues = [];
      function fail(p, error) {
        const { target, componentIndex, seriesIndex, dataIndex, state } = p;
        issues.push({ target, componentIndex, seriesIndex, dataIndex, state, reason: reason(error), error });
      }
      const native2 = (why) => ({
        targets: [],
        result: {
          mode: "native",
          rendered: 0,
          reused: 0,
          reason: why,
          ...issues.length ? { issues, error: issues[0].error } : {}
        }
      });
      const doc = chart.getDom?.()?.ownerDocument ?? globalThis.document;
      const type = chart.getZr?.().painter?.getType?.();
      if (!doc?.body || type && type !== "canvas") return native2("unsupported");
      const support = context(doc);
      if (!support) return native2("unsupported");
      checkEnvironment(doc);
      const targets = collect3(fail);
      if (!overlay) await Promise.resolve();
      const live = /* @__PURE__ */ new Set();
      const canMount = overlay && targets.some((t) => t.rule.interactive || t.rule.layout) && overlay.available();
      const queued = /* @__PURE__ */ new Map();
      const pending = [];
      const order = /* @__PURE__ */ new Set();
      const rejected = /* @__PURE__ */ new Set();
      const admitted = /* @__PURE__ */ new Set();
      for (const target of targets) {
        const { rule, params } = target;
        if (signal.aborted) break;
        if (atomic && issues.length) return native2(issues[0].reason);
        try {
          const row = params.target + "/" + params.componentIndex + "/" + params.dataIndex;
          if (admitted.size + reserved.rows >= max && !admitted.has(row)) throw new Limit("maxLabels");
          const render2 = params.state === "normal" ? rule.render : rule.states[params.state];
          const mount = !!(rule.interactive || rule.layout);
          if (mount && !canMount) throw new Error("Live labels require a chart in a Canvas viewport");
          let key = cacheKey(rule, params, render2);
          if (key !== void 0 && mount) {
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
          if (key !== void 0 && !mount) {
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
          if (pending.length + reserved.rendered >= unique) throw new Limit("maxUniqueLabels");
          if (rule.width !== void 0) positive(rule.width, "width");
          if (rule.height !== void 0) positive(rule.height, "height");
          const content = render2(params);
          if (content === null) continue;
          const task = createTask(doc, rule, content, key);
          if (mount && task.component) throw new TypeError("Component snapshots cannot use interactive or layout");
          pending.push(task);
          order.add(task);
          if (mount) live.add(task);
          else if (key !== void 0) queued.set(key, task);
          admitted.add(row);
          target.source = task;
        } catch (error) {
          fail(params, error);
        }
      }
      if (atomic && issues.length) return native2(issues[0].reason);
      if (!signal.aborted && pending.length) {
        await rasterize(doc, support, pending, order, rejected, ratio, budget - reserved.bytes, timeout, options.waitForAssets !== false, signal);
      }
      if (!pending.length) {
        let remaining = budget - reserved.bytes;
        for (const tile of order) if ("image" in tile) {
          if (tile.bytes > remaining) rejected.add(tile);
          else remaining -= tile.bytes;
        }
      }
      let count = 0;
      for (const target of targets) {
        const task = target.source;
        if (task && "tile" in task && task.tile && live.has(task)) {
          target.slot = makeSlot(task.box, task.tile, task.key);
        }
        if (task && "image" in task && rejected.has(task)) {
          target.slot = void 0;
          target.source = void 0;
          fail(target.params, new Limit("Bitmap budget"));
        }
        if (task && "failure" in task && task.failure) fail(target.params, task.failure);
        if (tileFor(target)) count++;
      }
      if (!count || atomic && issues.length) return native2(issues[0]?.reason ?? "empty");
      let rendered = 0;
      if (!signal.aborted) for (const task of pending) {
        if (!task.tile) continue;
        rendered++;
        if (!live.has(task) && task.key !== void 0) cache(task.key, task.tile);
      }
      const result = { mode: "html", rendered, reused: count - rendered };
      if (issues.length) result.issues = issues;
      return { targets, result };
    }
    return {
      render,
      invalidate,
      stats: () => ({ entries: lru.size, bytes }),
      dispose() {
        fontSet?.removeEventListener("loadingdone", invalidate);
        fontSet?.removeEventListener("loadingerror", invalidate);
        invalidate();
      }
    };
  }

  // src/ticks.ts
  function read(chart, rules) {
    const ticks = [];
    const model = chart.getModel?.();
    if (!model) return ticks;
    for (const rule of rules) {
      const index = rule.componentIndex ?? 0;
      const axis2 = model.getComponent(rule.target, index)?.axis;
      if (axis2?.type !== "value" || !axis2.scale?.getTicks || !axis2.scale.getLabel) continue;
      const scale = axis2.scale;
      const values = scale.getTicks().map((tick) => tick.value).filter(Number.isFinite);
      ticks.push({ key: rule.target + "/" + index, values, format: (n) => scale.getLabel({ value: n }) });
    }
    return ticks;
  }
  function numericRules(option, rules) {
    return rules.filter((rule) => {
      const target = rule.target;
      if (target !== "xAxis" && target !== "yAxis" || rule.ticks !== "auto") return false;
      const value = option[target];
      const model = Array.isArray(value) ? value[rule.componentIndex ?? 0] : value;
      return model && model.show !== false && model.axisLabel?.show !== false && (model.type === "value" || !model.type && !model.data);
    });
  }
  function axisPatch(option, rules) {
    const patch2 = {};
    for (const rule of rules) {
      const name = rule.target;
      const index = rule.componentIndex ?? 0;
      const models = Array.isArray(option[name]) ? option[name] : [option[name]];
      patch2[name] ?? (patch2[name] = models.map(() => ({})));
      const { id, axisLabel } = models[index];
      patch2[name][index] = id == null ? { axisLabel } : { id, axisLabel };
    }
    return patch2;
  }
  function watchTicks(chart, rules, draw) {
    const zr = chart.getZr?.();
    let signature = "";
    let controller;
    let pending;
    let stopped = false;
    function refresh() {
      if (stopped || chart.isDisposed?.()) return;
      let ticks;
      try {
        ticks = read(chart, rules);
      } catch {
        return;
      }
      if (!ticks.length) return;
      const next = JSON.stringify(ticks.map((t) => [t.key, t.values]));
      if (next === signature) return pending;
      signature = next;
      controller?.abort();
      const job = controller = new AbortController();
      pending = draw(ticks, job.signal).catch((error) => ({
        mode: "native",
        rendered: 0,
        reused: 0,
        reason: "error",
        error
      }));
      return pending;
    }
    let scheduled = false;
    function rendered() {
      if (!scheduled) {
        scheduled = true;
        void Promise.resolve().then(() => {
          scheduled = false;
          refresh();
        });
      }
    }
    zr?.on?.("rendered", rendered);
    return {
      refresh,
      cancel() {
        controller?.abort();
      },
      stop() {
        stopped = true;
        controller?.abort();
        if (!chart.isDisposed?.()) zr?.off?.("rendered", rendered);
      }
    };
  }

  // src/declarative.ts
  var labelTypes = [
    "bar",
    "line",
    "scatter",
    "pie",
    "graph",
    "tree",
    "sankey",
    "heatmap",
    "funnel",
    "sunburst",
    "chord",
    "lines",
    "treemap",
    "map",
    "effectScatter",
    "pictorialBar",
    "radar"
  ];
  function htmlLabel(config) {
    return { show: true, ...config, renderMode: "html" };
  }
  var states = ["emphasis", "select", "blur"];
  var supported = new Set(labelTypes);
  function enabled(label) {
    return label?.renderMode === "html" && typeof label.htmlFormatter === "function";
  }
  function optedIn(series) {
    const o = series.option;
    if (series.subType === "gauge") return enabled(o.title) || enabled(o.detail);
    return supported.has(series.subType) && (enabled(o.label) || series.subType === "treemap" && enabled(o.upperLabel));
  }
  function paramsFor(series, data, index) {
    const p = series.getDataParams(index);
    const encoded = /* @__PURE__ */ Object.create(null);
    for (const [key, dims] of Object.entries(p.encode ?? {})) {
      if (!Array.isArray(dims)) continue;
      encoded[key] = dims.map((dim) => {
        if (Array.isArray(p.value)) return p.value[dim];
        const name = data.getDimension(dim);
        if (p.value && typeof p.value === "object") return p.value[name];
        return data.get(name, index);
      });
    }
    return {
      ...p,
      target: "series",
      seriesIndex: p.seriesIndex,
      componentIndex: p.seriesIndex,
      name: String(p.name ?? ""),
      dataIndex: p.dataIndex,
      data: p.data,
      value: p.value,
      state: "normal",
      dimensionNames: p.dimensionNames ?? [],
      encoded
    };
  }
  function hosts(series, api, data) {
    const type = series.subType;
    if (type === "gauge") {
      const view = api.getViewOfSeriesModel?.(series);
      return (i, emit) => {
        const title = view?._titleEls?.[i];
        const detail = view?._detailEls?.[i];
        if (title) emit(title, "title", () => view?._titleEls?.[i] === title);
        if (detail && !(series.isAnimationEnabled?.() && data.getItemModel(i).get(["detail", "valueAnimation"]))) {
          emit(detail, "detail", () => view?._detailEls?.[i] === detail);
        }
      };
    }
    const axes = type === "radar" ? series.coordinateSystem?.getIndicatorAxes?.() : void 0;
    return (i, emit) => {
      if (type === "treemap" && data.tree?.root?.dataIndex === i) return;
      const root = data.getItemGraphicEl(i);
      if (!root) return;
      function visit(host) {
        const text = host.getTextContent?.();
        if (!text) return;
        const current = () => data.getItemGraphicEl(i) === root && host.getTextContent?.() === text;
        if (type === "radar") {
          const dim = host.__dimIdx;
          if (dim === void 0 || !Number.isInteger(dim)) return;
          emit(text, "label", current, {
            dimensionIndex: dim,
            indicatorName: axes?.[dim]?.name,
            dimensionValue: data.get(data.getDimension(dim), i)
          });
        } else if (type === "treemap") {
          const upper = host === root;
          const layout = data.getItemLayout?.(i);
          const inset = (layout?.borderWidth ?? 0) * 2;
          emit(text, upper ? "upperLabel" : "label", current, layout ? {
            availableWidth: Math.max(0, layout.width - inset),
            availableHeight: Math.max(0, upper ? layout.upperLabelHeight : layout.height - inset)
          } : void 0);
        } else emit(text, "label", current);
      }
      if (type === "radar" || type === "map" || type === "effectScatter" || type === "pictorialBar" || type === "treemap") {
        visit(root);
        root.traverse?.((child) => {
          if (child !== root) visit(child);
        });
      } else visit(root.getTextContent?.() ? root : root.getSymbolPath?.() ?? root);
    };
  }
  function collect(series, api, items, targets) {
    const option = series.option;
    const data = series.getData();
    const find = hosts(series, api, data);
    const seen = /* @__PURE__ */ new Set();
    for (let i = 0; i < data.count(); i++) {
      let row;
      find(i, (text, role, current, extra) => {
        const label = option[role];
        if (!enabled(label) || seen.has(text) || !data.getItemModel(i).get([role, "show"])) return;
        seen.add(text);
        row ?? (row = paramsFor(series, data, i));
        const params = { ...row, labelRole: role, ...extra };
        const item = { text, current, targets: {}, nativeStates: /* @__PURE__ */ new Set(), placeholder: label.htmlPlaceholder };
        const add = (state, config, render) => {
          const rule = {
            render,
            states: state === "normal" ? void 0 : { [state]: render },
            width: config.htmlWidth,
            height: config.htmlHeight,
            cache: config.htmlCache,
            key: config.htmlKey,
            version: config.htmlVersion
          };
          const target = { params: state === "normal" ? params : { ...params, state }, rule, priority: 0 };
          item.targets[state] = target;
          targets.push(target);
        };
        add("normal", label, label.htmlFormatter);
        for (const state of states) {
          const override = option[state]?.[role];
          if (!override) continue;
          if (override.renderMode === "native" || override.show === false) item.nativeStates.add(state);
          else if (typeof override.htmlFormatter === "function") {
            add(state, { ...label, ...override }, override.htmlFormatter);
          } else if (override.formatter != null) item.nativeStates.add(state);
        }
        items.push(item);
      });
    }
  }
  function decorated(style, tile) {
    if (!tile) return { ...style, text: "", opacity: 0 };
    const { width, height } = tile;
    return {
      ...style,
      text: "{ehlSnapshot| }",
      padding: 0,
      borderWidth: 0,
      backgroundColor: "transparent",
      width,
      height,
      lineHeight: height,
      rich: { ehlSnapshot: tokenStyle(tile) }
    };
  }
  function edit(text, update2) {
    const active = text.currentStates?.slice() ?? [];
    if (active.length) text.clearStates(true);
    try {
      update2();
    } finally {
      if (active.length) text.useStates(active, true);
    }
  }
  function patch(item, tiles, hidden = false) {
    const { text } = item;
    let original;
    const old = {};
    edit(text, () => {
      original = text.style;
      if (tiles.normal || hidden) text.useStyle(decorated(original, tiles.normal));
      for (const state of states) {
        const st = text.ensureState(state);
        old[state] = st.style;
        if (item.nativeStates.has(state) || item.targets[state] && !tiles[state] && !hidden) {
          if (tiles.normal) st.style = {
            width: void 0,
            height: void 0,
            lineHeight: void 0,
            rich: void 0,
            ...original,
            ...st.style
          };
          continue;
        }
        const tile = tiles[state] ?? tiles.normal;
        if (tile || hidden) st.style = decorated(st.style ?? {}, tile);
      }
    });
    return () => edit(text, () => {
      text.useStyle(original);
      for (const state of states) text.ensureState(state).style = old[state];
    });
  }
  var sessions = /* @__PURE__ */ new WeakMap();
  function stop(session) {
    session.controller?.abort();
    session.controller = void 0;
    for (const undo of session.undo.splice(0)) undo();
  }
  var native = (reason2, error) => ({ mode: "native", rendered: 0, reused: 0, reason: reason2, ...error ? { error } : {} });
  var cancelled = () => ({ mode: "cancelled", rendered: 0, reused: 0 });
  function update(model, api) {
    const zr = api.getZr();
    let session = sessions.get(zr);
    if (session) stop(session);
    const series = [];
    model.eachSeries((s) => {
      if (s.pipelineContext?.large || s.pipelineContext?.progressiveRender) return;
      if (optedIn(s)) series.push(s);
    });
    if (!series.length || api.isSSR?.()) {
      sessions.delete(zr);
      return;
    }
    if (!session) {
      session = { engine: createEngine(api, {}), previous: /* @__PURE__ */ new WeakMap(), undo: [] };
      sessions.set(zr, session);
    }
    const owner = session;
    const job = owner.controller = new AbortController();
    const items = [];
    const stale = () => job.signal.aborted || api.isDisposed() || owner.controller !== job;
    const watchdog = setInterval(() => {
      if (api.isDisposed()) job.abort();
    }, 50);
    const placeholders = [];
    function restore() {
      for (const undo of placeholders.splice(0)) undo();
    }
    job.signal.addEventListener("abort", restore, { once: true });
    owner.ready = (async () => {
      if (zr.painter.getType() !== "canvas") return native("unsupported");
      const batch = await owner.engine.render(() => {
        const targets = [];
        for (const s of series) collect(s, api, items, targets);
        for (const item of items) {
          if (item.placeholder === "hidden") placeholders.push(patch(item, {}, true));
          if (item.placeholder === "previous") {
            const last = owner.previous.get(item.text);
            const { rule, params } = item.targets.normal;
            if (last && last.render === rule.render && last.seriesId === params.seriesId) {
              placeholders.push(patch(item, { normal: last.tile }));
            }
          }
        }
        return targets;
      }, job.signal);
      if (stale()) return cancelled();
      const hadPlaceholder = placeholders.length > 0;
      restore();
      if (batch.result.mode !== "html") {
        owner.previous = /* @__PURE__ */ new WeakMap();
        if (hadPlaceholder) zr.refreshImmediately();
        return batch.result;
      }
      for (const item of items) {
        if (!item.current()) continue;
        const tiles = {};
        for (const state of Object.keys(item.targets)) {
          const tile = tileFor(item.targets[state]);
          if (tile) tiles[state] = tile;
        }
        owner.previous.delete(item.text);
        if (!Object.keys(tiles).length) continue;
        owner.undo.push(patch(item, tiles));
        if (tiles.normal) {
          const { rule, params } = item.targets.normal;
          owner.previous.set(item.text, { tile: tiles.normal, render: rule.render, seriesId: params.seriesId });
        }
      }
      api.updateLabelLayout?.();
      if (!stale()) zr.refreshImmediately();
      return stale() ? cancelled() : batch.result;
    })().catch((error) => {
      if (stale()) return cancelled();
      for (const undo of owner.undo.splice(0)) undo();
      return native("error", error);
    }).finally(() => {
      clearInterval(watchdog);
      job.signal.removeEventListener("abort", restore);
      restore();
    });
  }
  function install(registers) {
    registers.registerUpdateLifecycle("series:beforeupdate", (_model, api) => {
      const session = sessions.get(api.getZr());
      if (session) stop(session);
    });
    registers.registerPostUpdate(update);
  }
  async function whenHtmlLabelsReady(chart) {
    if (chart.isDisposed?.()) return cancelled();
    const zr = chart.getZr?.();
    if (!zr) return native("unsupported");
    const win = chart.getDom?.()?.ownerDocument?.defaultView;
    if (win?.requestAnimationFrame) {
      await new Promise((resolve) => {
        const id = win.requestAnimationFrame(() => {
          clearTimeout(timer);
          resolve();
        });
        const timer = setTimeout(() => {
          win.cancelAnimationFrame(id);
          resolve();
        }, 100);
      });
    }
    for (; ; ) {
      if (chart.isDisposed?.()) return cancelled();
      const pending = sessions.get(zr)?.ready;
      if (!pending) return native("disabled");
      const result = await pending;
      if (chart.isDisposed?.()) return cancelled();
      if (sessions.get(zr)?.ready === pending) return result;
    }
  }

  // src/index.ts
  function record(v) {
    return v !== null && typeof v === "object" && !Array.isArray(v) && !ArrayBuffer.isView(v);
  }
  function sources(option) {
    return Array.isArray(option.series) ? option.series : option.series ? [option.series] : [];
  }
  function supportsHtmlLabels(doc = globalThis.document) {
    try {
      return !!doc && !!context(doc);
    } catch {
      return false;
    }
  }
  function array(v) {
    return v == null ? [] : Array.isArray(v) ? v : [v];
  }
  function headerRows(rows, header) {
    if (typeof header === "number") return positive(header, "sourceHeader", true);
    if (typeof header === "boolean") return Number(header);
    const first = (rows[0] || []).slice(0, 10).filter((v) => v != null && v !== "-");
    return Number(first.length > 0 && first.every((v) => typeof v === "string"));
  }
  function dimNames(dims) {
    return dims.map((v, i) => String(record(v) ? v.name ?? i : v ?? i));
  }
  function datasetIndex(option, s) {
    return s.datasetId == null ? s.datasetIndex ?? 0 : array(option.dataset).findIndex((d) => d.id === s.datasetId);
  }
  function axis(option, s, dir) {
    const field = dir + "Axis";
    const axes = array(option[field]);
    const id = s[field + "Id"];
    return (id == null ? axes[s[field + "Index"] ?? 0] : axes.find((a) => a.id === id)) || {};
  }
  var cartesian = ["bar", "line", "scatter", "effectScatter"];
  function defaultEncode(option, si, index, ds, names) {
    const series = sources(option);
    const s = series[si];
    if (s.type === "pie") {
      const name = names.indexOf("name");
      const value = names.indexOf("value");
      const itemName = name >= 0 ? name : 0;
      return { itemName, value: value >= 0 ? value : Number(names.length > 1 && itemName === 0) };
    }
    const cat = (model, dir) => {
      const a = axis(option, model, dir);
      return a.type === "category" || a.type == null && !!a.data;
    };
    const layout = (model) => model.seriesLayoutBy ?? ds.seriesLayoutBy ?? "column";
    const category = cat(s, "x") || cat(s, "y");
    const ordinal = series.slice(0, si).filter((prev) => prev.data == null && !prev.encode && cartesian.includes(prev.type) && datasetIndex(option, prev) === index && layout(prev) === layout(s) && (cat(prev, "x") || cat(prev, "y")) === category).length;
    if (cat(s, "x")) return { x: 0, y: ordinal + 1, itemName: 0, seriesName: ordinal + 1 };
    if (cat(s, "y")) return { x: ordinal + 1, y: 0, itemName: 0, seriesName: ordinal + 1 };
    return { x: ordinal * 2, y: ordinal * 2 + 1, seriesName: [ordinal * 2, ordinal * 2 + 1] };
  }
  function resolveSeries(option, si) {
    const series = sources(option);
    const s = series[si];
    if (!s) return;
    if (Array.isArray(s.data)) return { series: s, rows: s.data, names: dimNames(s.dimensions || []) };
    if (s.data != null || !cartesian.includes(s.type) && s.type !== "pie") return;
    const index = datasetIndex(option, s);
    const ds = array(option.dataset)[index];
    if (!ds || ds.transform || ds.fromDatasetIndex != null || ds.fromDatasetId != null) return;
    const byRow = (s.seriesLayoutBy ?? ds.seriesLayoutBy) === "row";
    const source = ds.source;
    let rows;
    let dims = s.dimensions ?? ds.dimensions;
    if (Array.isArray(source) && Array.isArray(source[0])) {
      const table = byRow ? source[0].map((_, i) => source.map((row) => row[i])) : source;
      const offset = headerRows(table, s.sourceHeader ?? ds.sourceHeader);
      rows = table.slice(offset);
      dims ?? (dims = offset === 1 ? table[0] : table[0].map((_, i) => String(i)));
    } else if (!byRow && Array.isArray(source) && record(source[0])) {
      rows = source;
      dims ?? (dims = Object.keys(source[0]));
    } else if (!byRow && record(source)) {
      const fields = Object.keys(source);
      if (!fields.length || !fields.every((k) => Array.isArray(source[k]))) return;
      dims ?? (dims = fields);
      rows = source[fields[0]].map((_, i) => Object.fromEntries(fields.map((k) => [k, source[k][i]])));
    } else return;
    const names = dimNames(dims);
    const values = rows.map((row) => Array.isArray(row) ? row : names.map((k) => row[k]));
    const encode = s.encode ?? defaultEncode(option, si, index, ds, names);
    const data = values.map((value) => ({ value }));
    return { series: { ...s, dimensions: dims, encode, data }, rows, names };
  }
  function parameters(s, names, data, seriesIndex, dataIndex) {
    const item = s.data[dataIndex];
    const value = record(item) ? item.value : item;
    const values = Array.isArray(value) ? value : [value];
    const encoded = /* @__PURE__ */ Object.create(null);
    for (const role of Object.keys(s.encode || {})) {
      encoded[role] = array(s.encode[role]).map((dim) => values[typeof dim === "number" ? dim : names.indexOf(dim)]);
    }
    const name = (record(item) ? item.name : void 0) ?? encoded.itemName?.[0] ?? (typeof encoded.x?.[0] === "string" ? encoded.x[0] : void 0) ?? (typeof encoded.y?.[0] === "string" ? encoded.y[0] : void 0);
    return { target: "series", componentIndex: seriesIndex, seriesIndex, dataIndex, data, value, name: String(name ?? ""), state: "normal", dimensionNames: names, encoded };
  }
  function inViewport(option, s, p) {
    if (array(option.legend).some((l) => l.selected?.[s.type === "pie" ? p.name : s.name] === false)) return false;
    if (s.clip === false || !["line", "scatter", "effectScatter"].includes(s.type) || s.stack || s.coordinateSystem && s.coordinateSystem !== "cartesian2d") return true;
    for (const dir of ["x", "y"]) {
      const a = axis(option, s, dir);
      if (a.type === "category" || a.data || s.encode?.[dir] === -1) continue;
      const v = p.encoded[dir]?.[0] ?? (Array.isArray(p.value) ? p.value[dir === "x" ? 0 : 1] : void 0);
      if (typeof v !== "number") continue;
      if (typeof a.min === "number" && v < a.min || typeof a.max === "number" && v > a.max) return false;
    }
    return true;
  }
  function isComponent(target) {
    return target !== "series" && target !== "markPoint" && target !== "markLine";
  }
  function legendNames(option) {
    const names = /* @__PURE__ */ new Set();
    for (const s of sources(option)) {
      if (s.type === "pie" || s.type === "funnel") {
        for (const item of array(s.data)) if (item?.name) names.add(String(item.name));
      } else if (s.name) names.add(String(s.name));
    }
    return [...names];
  }
  function componentParams(option, target, index, ticks) {
    const component = isComponent(target);
    const model = component ? array(option[target === "subtext" ? "title" : target])[index] : sources(option)[index]?.[target];
    if (!model || model.show === false) return [];
    const axis2 = target === "xAxis" || target === "yAxis";
    if (axis2 && (model.axisLabel?.show === false || !ticks && model.type && model.type !== "category")) return [];
    const rows = ticks ? ticks.values : target === "title" ? [model.text] : target === "subtext" ? [model.subtext] : target === "legend" ? model.data ?? legendNames(option) : model.data;
    const params = [];
    if (!Array.isArray(rows)) return params;
    const seen = /* @__PURE__ */ new Set();
    rows.forEach((data, dataIndex) => {
      if (data == null) return;
      const item = target === "markLine" && Array.isArray(data) ? data[0] : data;
      if (item == null || !component && (item.label?.show ?? model.label?.show) === false) return;
      const value = component ? record(item) ? axis2 ? item.value : item.name : item : item.value ?? item.yAxis ?? item.xAxis ?? item.coord;
      const name = String(component ? value ?? "" : item.name ?? item.type ?? value ?? "");
      if (component && (!name || seen.has(name))) return;
      seen.add(name);
      params.push({
        target,
        componentIndex: index,
        seriesIndex: component ? -1 : index,
        dataIndex,
        data,
        value,
        name,
        state: "normal",
        dimensionNames: [],
        encoded: {}
      });
    });
    return params;
  }
  function collect2(option, rules, fail, rank, ticks) {
    const series = sources(option).slice();
    const used = /* @__PURE__ */ new Set();
    const targets = [];
    const materialized = /* @__PURE__ */ new Set();
    for (const rule of rules) {
      const target = rule.target ?? "series";
      const si = isComponent(target) ? positive(rule.componentIndex ?? 0, "componentIndex", true) : positive(rule.seriesIndex ?? 0, "seriesIndex", true);
      const key = target + "/" + si;
      if (used.has(key)) throw new TypeError("Duplicate rule for " + key);
      used.add(key);
      if (typeof rule.layout === "object") {
        for (const [name, value] of Object.entries(rule.layout)) {
          if (!Number.isFinite(value) || value < 0) throw new RangeError("layout." + name);
        }
      }
      if (rule.width !== void 0) positive(rule.width, "width");
      if (rule.height !== void 0) positive(rule.height, "height");
      if (target !== "series") {
        const axis2 = ticks?.find((t) => t.key === key);
        if (ticks && !axis2) continue;
        for (const params of componentParams(option, target, si, axis2)) {
          try {
            if (rule.visible?.(params) === false || rule.filter?.(params) === false) continue;
            const priority = rule.priority?.(params) ?? 0;
            if (!Number.isFinite(priority)) throw new TypeError("Invalid priority");
            targets.push({ params, rule, priority });
          } catch (error) {
            fail(params, error);
          }
        }
        continue;
      }
      const resolved = resolveSeries(option, si);
      if (!resolved) continue;
      const { series: s, names, rows } = resolved;
      if (s !== series[si]) materialized.add(si);
      series[si] = s;
      for (let di = 0; di < rows.length; di++) {
        const item = s.data[di];
        if (item == null || item === "-") continue;
        const params = parameters(s, names, rows[di], si, di);
        const show = item.label?.show ?? s.label?.show;
        try {
          if (!inViewport(option, s, params) || rule.visible?.(params) === false || rule.filter?.(params) === false)
            continue;
          const value = params.encoded.value?.[0] ?? params.encoded.y?.[0] ?? params.value;
          const priority = rule.priority?.(params) ?? (rank && typeof value === "number" && Number.isFinite(value) ? value : 0);
          if (!Number.isFinite(priority)) throw new TypeError("Invalid priority");
          if (show !== false) targets.push({ params, rule, priority });
          for (const state of ["emphasis", "select", "blur"]) {
            if (rule.states?.[state] && (item[state]?.label?.show ?? s[state]?.label?.show ?? show) !== false)
              targets.push({ params: { ...params, state }, rule, priority });
          }
        } catch (error) {
          fail(params, error);
        }
      }
    }
    if (rank || rules.some((r) => r.priority)) targets.sort((a, b) => b.priority - a.priority);
    return { series, targets, materialized };
  }
  function applyComponents(option, targets, previous, ticks) {
    if (!previous.length && !targets.some((t) => isComponent(t.params.target))) {
      return { next: option, patches: [] };
    }
    const groups = /* @__PURE__ */ new Map();
    const patches = [];
    let next = option;
    for (const entry of targets) {
      const { target, componentIndex } = entry.params;
      if (!isComponent(target) || !tileFor(entry)) continue;
      const key = target + "/" + componentIndex;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(entry);
    }
    const prior = new Map(previous.map((p) => [p.target + "/" + p.index, p]));
    for (const key of /* @__PURE__ */ new Set([...groups.keys(), ...prior.keys()])) {
      const entries = groups.get(key) ?? [];
      const old = prior.get(key);
      const target = entries[0]?.params.target ?? old.target;
      const index = entries[0]?.params.componentIndex ?? old.index;
      const component = target === "subtext" ? "title" : target;
      const models = array(next[component]).slice();
      const model = models[index];
      if (!model) {
        if (old) patches.push(old);
        continue;
      }
      const axis2 = target === "xAxis" || target === "yAxis";
      const styleKey = axis2 ? "axisLabel" : target === "subtext" ? "subtextStyle" : "textStyle";
      const field = target === "title" ? "text" : target === "subtext" ? "subtext" : "formatter";
      const style = model[styleKey] ?? {};
      const original = (axis2 ? style : model)[field];
      const rich = { ...style.rich };
      const tokens = /* @__PURE__ */ new Map();
      const keys = [];
      for (const entry of entries) {
        let token = "ehl_" + target + "_" + entry.params.dataIndex;
        while (Object.prototype.hasOwnProperty.call(rich, token)) token += "_";
        keys.push(token);
        rich[token] = tokenStyle(tileFor(entry));
        tokens.set(entry.params.name, "{" + token + "| }");
      }
      for (const token of old?.keys ?? []) {
        if (!(token in rich)) rich[token] = { backgroundColor: null };
      }
      let value = original ?? (field === "formatter" ? null : old?.original ?? "");
      if (entries.length) {
        patches.push({ target, index, keys, original });
        const numeric = ticks?.find((t) => t.key === key);
        value = field === "formatter" ? function(name, ...args) {
          const text = String(name);
          const token = tokens.get(text);
          if (token) return token;
          if (typeof original === "function") return original.call(this, name, ...args);
          const fallback = numeric ? numeric.format(Number(name)) : text;
          return typeof original === "string" ? original.replace(axis2 ? "{value}" : "{name}", fallback) : fallback;
        } : tokens.get(String(original));
      }
      const updated = { ...style, rich };
      models[index] = axis2 ? { ...model, axisLabel: { ...updated, formatter: value } } : { ...model, [field]: value, [styleKey]: updated };
      next = { ...next, [component]: Array.isArray(next[component]) ? models : models[0] };
    }
    return { next, patches };
  }
  function applyTiles(option, series, targets, materialized) {
    const copied = /* @__PURE__ */ new Set();
    const markers = /* @__PURE__ */ new Set();
    for (const target of targets) {
      const tile = tileFor(target);
      if (!tile || isComponent(target.params.target)) continue;
      const { seriesIndex: si, dataIndex: di, state, target: kind } = target.params;
      if (kind === "markPoint" || kind === "markLine") {
        const id = kind + "/" + si;
        const mark = series[si][kind];
        if (!markers.has(id)) {
          series[si] = { ...series[si], [kind]: { ...mark, data: mark.data.slice() } };
          markers.add(id);
        }
        const data2 = series[si][kind].data;
        const pair = Array.isArray(data2[di]);
        const item2 = pair ? data2[di][0] : data2[di];
        const label2 = {
          ...item2.label,
          formatter: "{htmlTile| }",
          show: true,
          rich: { ...item2.label?.rich, htmlTile: tokenStyle(tile) }
        };
        const updated = { ...item2, label: label2 };
        data2[di] = pair ? [updated, ...data2[di].slice(1)] : updated;
        continue;
      }
      if (!copied.has(si)) {
        series[si] = { ...series[si], data: series[si].data.slice() };
        copied.add(si);
      }
      const data = series[si].data;
      const item = record(data[di]) ? data[di] : { value: data[di] };
      const base = state === "normal" ? item : item[state] || {};
      const { width, height } = tile;
      const label = {
        ...base.label,
        show: true,
        formatter: "{htmlTile| }",
        padding: 0,
        borderWidth: 0,
        backgroundColor: "transparent",
        width,
        height,
        lineHeight: height,
        rich: { ...base.label?.rich, htmlTile: tokenStyle(tile) }
      };
      data[di] = state === "normal" ? { ...item, label } : { ...item, [state]: { ...base, label } };
    }
    if (!copied.size && !markers.size) return { datasets: /* @__PURE__ */ new Set(), option };
    const original = sources(option);
    const datasets = new Set([...materialized].filter((i) => copied.has(i)));
    const shared = new Set([...datasets].map((i) => datasetIndex(option, original[i])));
    const next = original.map((s, i) => {
      if (copied.has(i)) return series[i];
      if (markers.has("markPoint/" + i)) s = { ...s, markPoint: series[i].markPoint };
      if (markers.has("markLine/" + i)) s = { ...s, markLine: series[i].markLine };
      if (s.data != null || s.encode || !cartesian.includes(s.type)) return s;
      const index = datasetIndex(option, s);
      if (!shared.has(index)) return s;
      datasets.add(i);
      return { ...s, encode: defaultEncode(option, i, index, array(option.dataset)[index], []) };
    });
    return { datasets, option: { ...option, series: Array.isArray(option.series) ? next : next[0] } };
  }
  function patchRows(base, patches) {
    const option = { ...base };
    const writers = /* @__PURE__ */ new Map();
    for (const patch2 of patches) {
      const dataset = "datasetIndex" in patch2;
      const field = dataset ? "dataset" : "series";
      const index = positive(dataset ? patch2.datasetIndex : patch2.seriesIndex, field, true);
      const id = field + index;
      let write = writers.get(id);
      if (!write) {
        const group = array(option[field]).slice();
        const model = group[index];
        if (!model || dataset && model.transform) throw new TypeError("Unknown or derived data source");
        group[index] = { ...model };
        option[field] = Array.isArray(base[field]) ? group : group[0];
        write = createWriter(base, group[index], dataset, index);
        writers.set(id, write);
      }
      write(positive(patch2.dataIndex, "dataIndex", true), patch2.data);
    }
    return option;
  }
  function createWriter(base, model, dataset, index) {
    const key = dataset ? "source" : "data";
    const source = model[key];
    const consumers = dataset ? sources(base).filter((s) => s.data == null && datasetIndex(base, s) === index) : [];
    if (!consumers.length) consumers.push({});
    const layouts = consumers.map((s) => s.seriesLayoutBy ?? model.seriesLayoutBy ?? "column");
    if (layouts.some((layout) => layout !== layouts[0])) throw new TypeError("Ambiguous seriesLayoutBy");
    const byRow = dataset && layouts[0] === "row";
    if (dataset && record(source)) {
      const fields = Object.keys(source);
      if (!fields.length || !fields.every((k) => Array.isArray(source[k]))) throw new TypeError("Invalid columns");
      const columns = model.source = Object.fromEntries(fields.map((k) => [k, source[k].slice()]));
      return (row, data) => {
        if (!record(data) || !fields.every((k) => Object.prototype.hasOwnProperty.call(data, k)))
          throw new TypeError("Provide a complete object row");
        if (fields.some((k) => row >= columns[k].length)) throw new RangeError("dataIndex");
        for (const k of fields) columns[k][row] = data[k];
      };
    }
    if (!Array.isArray(source)) throw new TypeError("Expected array data");
    let offset = 0;
    if (dataset && Array.isArray(source[0])) {
      const first = byRow ? source.map((col) => col[0]) : source[0];
      const offsets = consumers.map((s) => headerRows([first], s.sourceHeader ?? model.sourceHeader));
      offset = offsets[0];
      if (offsets.some((v) => v !== offset)) throw new TypeError("Ambiguous sourceHeader");
    }
    if (byRow) {
      const columns = model.source = source.map((col) => col.slice());
      return (row, data) => {
        if (!Array.isArray(data) || data.length !== columns.length) throw new TypeError("Provide a complete array row");
        if (columns.some((col) => row + offset >= col.length)) throw new RangeError("dataIndex");
        columns.forEach((col, i) => {
          col[row + offset] = data[i];
        });
      };
    }
    const rows = model[key] = source.slice();
    return (row, data) => {
      if (row + offset >= rows.length) throw new RangeError("dataIndex");
      rows[row + offset] = data;
    };
  }
  function createHtmlLabels(chart, options = {}) {
    const overlay = createOverlay(chart);
    const engine = createEngine(chart, options, overlay);
    let active;
    let latest;
    let disposed = false;
    function clearCache() {
      active?.abort();
      watcher?.cancel();
      staged = void 0;
      engine.invalidate();
    }
    let last;
    let staged;
    let previousComponents = [];
    let watcher;
    let previousDatasets = /* @__PURE__ */ new Set();
    async function prepare(option, rules, signal, ticks, reserved = { rows: 0, bytes: 0, rendered: 0 }) {
      const original = { option, datasets: /* @__PURE__ */ new Set() };
      if (!rules.length) return {
        ...original,
        targets: [],
        result: { mode: "native", rendered: 0, reused: 0, reason: "disabled" }
      };
      let rows;
      const batch = await engine.render((fail) => {
        rows = collect2(option, rules, fail, options.overflowStrategy === "priority", ticks);
        return rows.targets;
      }, signal, reserved);
      const applied = rows && batch.result.mode === "html" ? applyTiles(option, rows.series, batch.targets, rows.materialized) : original;
      return { ...batch, ...applied };
    }
    function submit(option, rules, opts) {
      const task = runSubmit(option, rules, opts);
      latest = task;
      const release = () => {
        if (latest === task) latest = void 0;
      };
      task.then(release, release);
      return task;
    }
    async function runSubmit(option, rules, opts) {
      if (disposed || chart.isDisposed?.()) throw new Error("Disposed");
      active?.abort();
      watcher?.stop();
      watcher = void 0;
      const job = new AbortController();
      active = job;
      try {
        const list = Array.isArray(rules) ? rules : [rules];
        let prepared;
        try {
          prepared = await prepare(option, list, job.signal);
        } catch (error) {
          prepared = { option, targets: [], datasets: /* @__PURE__ */ new Set(), result: { mode: "native", rendered: 0, reused: 0, error, reason: reason(error) } };
        }
        if (job.signal.aborted || disposed || chart.isDisposed?.())
          return { mode: "cancelled", rendered: 0, reused: 0 };
        let { next, patches } = applyComponents(prepared.option, prepared.targets, opts?.notMerge ? [] : previousComponents);
        if (!opts?.notMerge && previousDatasets.size && next.series) {
          const series = sources(next).map((s, i) => previousDatasets.has(i) ? { data: null, dimensions: null, encode: null, ...s } : s);
          next = { ...next, series: Array.isArray(next.series) ? series : series[0] };
        }
        const axes = numericRules(option, list);
        const watch = axes.length && (prepared.result.mode === "html" || prepared.result.reason === "empty");
        const needsGeometry = watch || prepared.targets.some((t) => !!t.slot);
        chart.setOption(next, needsGeometry && opts?.lazyUpdate ? { ...opts, lazyUpdate: false } : opts);
        const liveItems = (targets) => targets.filter((t) => t.slot).map((t) => ({ ...t.slot, rule: t.rule, priority: t.priority, params: t.params }));
        const slots = liveItems(prepared.targets);
        overlay.commit(slots);
        last = { option, rules: list };
        previousDatasets = prepared.datasets;
        previousComponents = patches;
        if (watch) {
          const tiles = /* @__PURE__ */ new Set();
          const rows = /* @__PURE__ */ new Set();
          for (const t of prepared.targets) {
            const tile = tileFor(t);
            if (!tile) continue;
            tiles.add(t.slot?.tile ?? tile);
            rows.add([t.params.target, t.params.componentIndex, t.params.dataIndex].join("/"));
          }
          const reserved = {
            rows: rows.size,
            rendered: prepared.result.rendered,
            bytes: [...tiles].reduce((sum, t) => sum + t.bytes, 0)
          };
          let tickPatches = [];
          watcher = watchTicks(chart, axes, async (ticks, signal) => {
            const batch = await prepare(option, axes, signal, ticks, reserved);
            if (signal.aborted || chart.isDisposed?.() || disposed) {
              return { mode: "cancelled", rendered: 0, reused: 0 };
            }
            const update2 = applyComponents(option, batch.targets, tickPatches, ticks);
            if (tickPatches.length || update2.patches.length) {
              chart.setOption(axisPatch(update2.next, axes), { silent: true });
              overlay.commit([...slots, ...liveItems(batch.targets)]);
            }
            tickPatches = update2.patches;
            previousComponents = [...patches, ...tickPatches];
            return batch.result;
          });
          const axis2 = await watcher.refresh();
          if (job.signal.aborted || disposed || chart.isDisposed?.()) return { mode: "cancelled", rendered: 0, reused: 0 };
          if (axis2) {
            const base = prepared.result;
            if (base.mode === "native") return axis2;
            base.rendered += axis2.rendered;
            base.reused += axis2.reused;
            if (axis2.issues) base.issues = [...base.issues ?? [], ...axis2.issues];
          }
        }
        return prepared.result;
      } finally {
        if (active === job) active = void 0;
      }
    }
    function setOption(option, rules = [], opts) {
      staged = void 0;
      return submit(option, rules, opts);
    }
    async function updateData(patches, opts) {
      if (disposed) throw new Error("Disposed");
      if (!last) throw new Error("Call setOption before updateData");
      const next = patchRows(staged ?? last.option, patches);
      staged = next;
      try {
        return await submit(next, last.rules, opts);
      } finally {
        if (staged === next) staged = void 0;
      }
    }
    return {
      setOption,
      updateData,
      clearCache,
      async whenReady() {
        if (disposed || chart.isDisposed?.()) throw new Error("Disposed");
        for (; ; ) {
          if (latest) {
            await latest;
            continue;
          }
          const current = watcher;
          const pending = current?.refresh();
          await pending;
          if (!latest && current === watcher && pending === current?.refresh()) return;
        }
      },
      getDataURL(opts) {
        if (disposed) throw new Error("Disposed");
        return overlay.getDataURL(opts);
      },
      getCacheStats: engine.stats,
      dispose() {
        disposed = true;
        watcher?.stop();
        watcher = void 0;
        overlay.dispose();
        last = void 0;
        previousComponents = [];
        active?.abort();
        staged = void 0;
        engine.dispose();
      }
    };
  }
  return __toCommonJS(index_exports);
})();
