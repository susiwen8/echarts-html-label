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

  // src/live.ts
  function interactive(value) {
    if (typeof value === "string") return false;
    if ("mountBatch" in value) return true;
    const selector = 'button,input,select,textarea,a[href],summary,[tabindex],[contenteditable],[role="button"],[data-ehl-live]';
    return value.matches(selector) || !!value.querySelector(selector);
  }
  var LiveLabels = class {
    constructor(api) {
      this.api = api;
      this.entries = /* @__PURE__ */ new Map();
      this.owned = /* @__PURE__ */ new Set();
      this.role = false;
      this.sync = () => {
        if (this.api.isDisposed()) {
          this.clear();
          return;
        }
        for (const e of this.entries.values()) {
          if (!e.active) continue;
          const { surface, layer } = e;
          const text = e.target.text;
          const image = text.childrenRef?.().find((child) => child.style?.image === surface);
          const style = image?.style;
          if (!style || text.ignore || text.invisible || image?.ignore || image?.invisible || style.opacity === 0) {
            if (e.geometry) {
              layer.clearElementGeometry?.(surface);
              surface.inert = true;
              e.geometry = void 0;
            }
            continue;
          }
          const m = text.getComputedTransform?.() || [1, 0, 0, 1, 0, 0];
          const x = style.x, y = style.y;
          const values = [m[0], m[1], m[2], m[3], m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
          const signature = values.join(",");
          if (signature === e.geometry || !values.every(Number.isFinite)) continue;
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
      if (!text?.childrenRef || !this.zr.painter.getLayer) return;
      const layer = this.zr.painter.getLayer(text.zlevel ?? 0)?.dom;
      if (!layer || !this.root.contains(layer) || typeof layer.updateElementGeometry !== "function" || layer.hasAttribute("content") && layer.getAttribute("content") !== "drawable") return;
      return layer;
    }
    previous(target, layer) {
      const old = this.entries.get(target.text);
      if (old && old.layer === layer && old.target.rule.render === target.rule.render && !old.task.component && old.target.params.seriesId === target.params.seriesId && old.target.params.dataIndex === target.params.dataIndex && old.target.rule.width === target.rule.width && old.target.rule.height === target.rule.height && old.task.tile && !old.task.failure) return old.task;
    }
    watch() {
      this.zr.on("rendered", this.sync);
      const win = this.root.ownerDocument.defaultView;
      this.observer = new win.MutationObserver(() => {
        if (this.api.isDisposed()) this.clear();
        else for (const e of this.entries.values()) {
          if (!this.root.contains(e.layer) || e.surface.parentNode !== e.layer) this.drop(e);
        }
      });
      this.observer.observe(this.root, { childList: true, subtree: true });
      if (this.root.tagName === "CANVAS") this.timer = setInterval(() => {
        if (this.api.isDisposed()) this.clear();
      }, 500);
    }
    drop(entry) {
      this.entries.delete(entry.target.text);
      entry.controller.abort();
      entry.surface.removeEventListener("paint", entry.update);
      for (const m of entry.mounted.splice(0)) void Promise.resolve().then(() => m.dispose()).catch(() => {
      });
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
        old.surface.removeEventListener("paint", old.update);
        return;
      }
      if (old) this.drop(old);
      const doc = layer.ownerDocument;
      if (!layer.hasAttribute("content")) {
        layer.setAttribute("content", "drawable");
        this.owned.add(layer);
      }
      const surface = doc.createElement("canvas");
      surface.setAttribute("content", "drawable");
      surface.setAttribute("drawable", "");
      surface.setAttribute("data-ehl-live", "");
      surface.style.cssText = "position:absolute;left:0;top:0;pointer-events:auto;user-select:text;width:1px;height:1px";
      task.box.style.userSelect = "text";
      surface.inert = true;
      surface.append(task.box);
      if (!this.entries.size && !this.observer) this.watch();
      const controller = new AbortController();
      const entry = { target, layer, surface, task, batch, controller, mounted: [], active: false, update: () => {
      } };
      this.entries.set(text, entry);
      layer.append(surface);
      const cancel = () => controller.abort();
      batch.addEventListener("abort", cancel, { once: true });
      try {
        if (task.component) await mountComponents([task], entry.mounted, controller.signal, timeout);
        if (assets && !controller.signal.aborted) await waitForAssets(doc, [task], controller.signal, timeout);
        if (task.failure) throw task.failure;
      } finally {
        batch.removeEventListener("abort", cancel);
      }
    }
    draw(target, task, ratio, remaining, signal, timeout) {
      const entry = this.entries.get(target.text);
      const { surface } = entry;
      const width = task.width = target.rule.width ?? task.box.offsetWidth;
      const height = task.height = target.rule.height ?? task.box.offsetHeight;
      const w = Math.ceil(width * ratio), h = Math.ceil(height * ratio);
      if (!w || !h || Math.max(w, h) > 8192 || w * h * 4 > remaining) throw new Limit("Live label budget");
      surface.style.width = width + "px";
      surface.style.height = height + "px";
      if (surface.width !== w) surface.width = w;
      if (surface.height !== h) surface.height = h;
      const ctx = surface.getContext("2d");
      const draw = () => {
        ctx.clearRect(0, 0, w, h);
        ctx.drawElementImage(task.box, 0, 0, w, h);
      };
      const ready = paint(surface, signal, timeout, draw).then(() => {
        if (signal.aborted || entry.batch !== signal) return;
        task.tile = { image: surface, width, height, bytes: w * h * 4 };
        entry.update = () => {
          if (entry.controller.signal.aborted || !entry.active) return;
          draw();
          target.text?.markRedraw?.();
          this.zr.refresh();
        };
        surface.addEventListener("paint", entry.update);
      });
      return { ready, bytes: w * h * 4 };
    }
    pause() {
      for (const entry of this.entries.values()) entry.active = false;
    }
    commit(batch) {
      for (const entry of this.entries.values()) {
        if (entry.batch !== batch || !entry.task.tile || entry.task.failure) this.drop(entry);
        else entry.active = true;
      }
      for (const layer of this.owned) {
        if (!layer.querySelector("[drawable]")) {
          layer.removeAttribute("content");
          this.owned.delete(layer);
        }
      }
      if (!this.entries.size) this.clear();
      else {
        if (this.root.getAttribute("role") === "img") {
          this.root.setAttribute("role", "group");
          this.role = true;
        }
        this.sync();
      }
    }
    clear() {
      for (const entry of this.entries.values()) this.drop(entry);
      if (this.observer) {
        this.observer.disconnect();
        this.observer = void 0;
        if (!this.api.isDisposed()) this.zr.off("rendered", this.sync);
      }
      clearInterval(this.timer);
      for (const layer of this.owned) {
        if (!layer.querySelector("[drawable]")) layer.removeAttribute("content");
      }
      this.owned.clear();
      if (this.role && this.root.getAttribute("role") === "group") this.root.setAttribute("role", "img");
      this.role = false;
    }
  };

  // src/layout.ts
  var identity = [1, 0, 0, 1, 0, 0];
  var defaults = ["current", "top", "bottom", "right", "left"];
  function bounds(el, m) {
    const r = el.getBoundingRect?.();
    if (!r) return;
    const w = r.width, h = r.height;
    const width = Math.abs(m[0] * w) + Math.abs(m[2] * h);
    const height = Math.abs(m[1] * w) + Math.abs(m[3] * h);
    const cx = r.x + w / 2, cy = r.y + h / 2;
    const x = m[0] * cx + m[2] * cy + m[4] - width / 2;
    const y = m[1] * cx + m[3] * cy + m[5] - height / 2;
    if (width > 0 && height > 0 && Number.isFinite(x + y + width + height)) return { x, y, width, height };
  }
  function localDelta(m, dx, dy) {
    const det = m[0] * m[3] - m[1] * m[2];
    if (!Number.isFinite(det) || Math.abs(det) < 1e-10) return;
    return [(m[3] * dx - m[2] * dy) / det, (m[0] * dy - m[1] * dx) / det];
  }
  function candidate(pos, box, anchor, gap) {
    const { width, height } = box;
    const x = anchor.x + (anchor.width - width) / 2, y = anchor.y + (anchor.height - height) / 2;
    switch (pos) {
      case "top":
        return { x, y: anchor.y - height - gap, width, height };
      case "bottom":
        return { x, y: anchor.y + anchor.height + gap, width, height };
      case "left":
        return { x: anchor.x - width - gap, y, width, height };
      case "right":
        return { x: anchor.x + anchor.width + gap, y, width, height };
      default:
        return box;
    }
  }
  function occupancy(width, height) {
    const step = 64, cols = Math.ceil(width / step) + 1;
    const cells = /* @__PURE__ */ new Map();
    function visit(rect, gap, insert) {
      const x = rect.x, y = rect.y, right = x + rect.width, bottom = y + rect.height;
      if (!insert && (x < 0 || y < 0 || right > width || bottom > height)) return "outside";
      const endX = Math.floor(Math.min(width, right + gap) / step);
      const endY = Math.floor(Math.min(height, bottom + gap) / step);
      for (let j = Math.max(0, Math.floor((y - gap) / step)); j <= endY; j++) {
        for (let i = Math.max(0, Math.floor((x - gap) / step)); i <= endX; i++) {
          const key = j * cols + i, cell = cells.get(key);
          if (insert) {
            if (cell) cell.push({ rect, gap });
            else cells.set(key, [{ rect, gap }]);
          } else if (cell) for (const other of cell) {
            const b = other.rect, g = Math.max(gap, other.gap);
            if (right + g > b.x && bottom + g > b.y && x < b.x + b.width + g && y < b.y + b.height + g) return { rect: b, gap: g };
          }
        }
      }
      return void 0;
    }
    return visit;
  }
  function hide(el, undo) {
    const old = el.ignore;
    el.ignore = true;
    el.markRedraw?.();
    undo.push(() => {
      el.ignore = old;
      el.markRedraw?.();
    });
  }
  function move(entry, delta, dx, dy, undo) {
    const { text, host } = entry;
    if (host?.setTextConfig) {
      const offset = host.textConfig?.offset;
      host.setTextConfig({ offset: [(offset?.[0] ?? 0) + delta[0], (offset?.[1] ?? 0) + delta[1]] });
      undo.push(() => host.setTextConfig?.({ offset }));
    } else {
      const shift = (dx2, dy2) => {
        const active = text.currentStates?.slice();
        if (active?.length) text.clearStates(true);
        try {
          const style = text.style;
          text.useStyle({ ...style, x: (style.x ?? 0) + dx2, y: (style.y ?? 0) + dy2 });
        } finally {
          if (active?.length) text.useStates(active, true);
        }
      };
      shift(delta[0], delta[1]);
      undo.push(() => shift(-delta[0], -delta[1]));
    }
    const line = host?.getTextGuideLine?.(), points = line?.shape?.points;
    if (!line?.setShape || !points || points.length < 2) return;
    const d = localDelta(line.getComputedTransform?.() ?? identity, dx, dy);
    if (!d) return;
    line.setShape("points", points.map((p, i) => i ? [p[0] + d[0], p[1] + d[1]] : p));
    undo.push(() => line.setShape?.("points", points));
  }
  function placeLabels(entries, zr, undo) {
    const stats = { moved: 0, hidden: 0 };
    const trace = entries.some((e) => e.options?.diagnostics);
    const start = trace ? performance.now() : 0;
    if (trace) stats.diagnostics = { elapsedMs: 0, placements: [] };
    const width = zr.getWidth?.(), height = zr.getHeight?.();
    if (!width || !height) return stats;
    const occupied = occupancy(width, height);
    const moving = [];
    for (const entry of entries) {
      const { text, options } = entry;
      if (text.ignore || text.invisible) continue;
      const matrix = text.getComputedTransform?.() ?? identity;
      const box = bounds(text, matrix);
      if (!box) continue;
      if (!options?.avoidOverlap) {
        occupied(box, 0, true);
        if (options?.diagnostics) stats.diagnostics.placements.push({ componentIndex: entry.componentIndex, dataIndex: entry.dataIndex, original: box, placed: box });
      } else moving.push({ entry, options, box, matrix });
    }
    moving.sort((a, b) => b.entry.priority - a.entry.priority);
    for (const { entry, options, box, matrix } of moving) {
      const { host, text } = entry;
      const gap = Number.isFinite(options.gap) ? Math.max(0, options.gap) : 4;
      const anchor = entry.point && host && !host.getTextGuideLine?.() ? bounds(host, host.getComputedTransform?.() ?? identity) ?? box : box;
      const maxShift = Number.isFinite(options.maxShift) ? Math.max(0, options.maxShift) : 0;
      let placed = false;
      for (const pos of options.candidates ?? defaults) {
        const rect = candidate(pos, box, anchor, gap);
        const startX = rect.x, startY = rect.y;
        let collision = occupied(rect, gap, false);
        while (maxShift && pos !== "current" && collision && collision !== "outside") {
          const b = collision.rect, g = collision.gap;
          if (pos === "top") rect.y = b.y - g - rect.height;
          else if (pos === "bottom") rect.y = b.y + b.height + g;
          else if (pos === "left") rect.x = b.x - g - rect.width;
          else if (pos === "right") rect.x = b.x + b.width + g;
          else break;
          if (Math.abs(rect.x - startX) + Math.abs(rect.y - startY) > maxShift) break;
          const next = occupied(rect, gap, false);
          if (next && next !== "outside" && next.rect === b) break;
          collision = next;
        }
        if (collision) continue;
        const dx = rect.x - box.x, dy = rect.y - box.y;
        if (dx || dy) {
          const config = host?.textConfig;
          const basis = config?.origin != null && config.rotation != null ? config.local && host?.getComputedTransform?.() || identity : matrix;
          const delta = localDelta(basis, dx, dy);
          if (!delta) continue;
          move(entry, delta, dx, dy, undo);
          stats.moved++;
        }
        occupied(rect, gap, true);
        if (options?.diagnostics) stats.diagnostics.placements.push({ componentIndex: entry.componentIndex, dataIndex: entry.dataIndex, original: box, placed: rect });
        placed = true;
        break;
      }
      if (!placed) {
        if (options?.diagnostics) stats.diagnostics.placements.push({ componentIndex: entry.componentIndex, dataIndex: entry.dataIndex, original: box, placed: options.overflow === "keep" ? box : null });
        if (options.overflow === "keep") occupied(box, gap, true);
        else {
          hide(text, undo);
          const line = host?.getTextGuideLine?.();
          if (line) hide(line, undo);
          stats.hidden++;
        }
      }
    }
    if (stats.diagnostics) stats.diagnostics.elapsedMs = performance.now() - start;
    return stats;
  }
  function layoutSnapshots(entries, api, undo, stale) {
    const zr = api.getZr();
    const changes = [];
    function reset() {
      for (const restore of changes.splice(0).reverse()) restore();
    }
    undo.push(reset);
    const stats = placeLabels(entries, zr, changes);
    if (!api.on || !api.off) return stats;
    function reflow() {
      if (stale()) return;
      reset();
      Object.assign(stats, placeLabels(entries, zr, changes));
    }
    if (zr.animation?.isFinished() === false) {
      const finish = () => {
        api.off?.("finished", finish);
        reflow();
      };
      api.on("finished", finish);
      undo.push(() => api.off?.("finished", finish));
    }
    if (entries.some((e) => e.graph)) {
      api.on("graphroam", reflow);
      undo.push(() => api.off?.("graphroam", reflow));
    }
    return stats;
  }

  // src/hosts.ts
  function isText(host) {
    const el = host;
    return host.type === "text" && !!el.style && typeof el.useStyle === "function" && typeof el.ensureState === "function";
  }
  function paramsFor(series, data, index, dataType) {
    const p = series.getDataParams(index, dataType);
    const encoded = /* @__PURE__ */ Object.create(null);
    for (const [key, dims] of Object.entries(p.encode ?? {})) {
      if (!Array.isArray(dims)) continue;
      if (dataType === "edge" && key === "value" && p.value == null) {
        encoded[key] = [];
        continue;
      }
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
  function edgeHosts(series, emit) {
    if (series.subType !== "graph" && series.subType !== "sankey") return;
    const data = series.getEdgeData?.();
    if (!data || data === series.getData()) return;
    const key = series.subType === "graph" ? "label" : "edgeLabel";
    for (let i = 0; i < data.count(); i++) {
      const host = data.getItemGraphicEl?.(i);
      const text = host?.getTextContent?.();
      if (!host || !text || !data.getItemModel(i).get([key, "show"])) continue;
      const p = paramsFor(series, data, i, "edge");
      const link = p.data;
      emit(
        text,
        {
          ...p,
          labelRole: "edgeLabel",
          dataType: "edge",
          edge: link?.source != null && link.target != null ? { source: link.source, target: link.target } : void 0
        },
        () => data.getItemGraphicEl(i) === host && host.getTextContent?.() === text,
        host
      );
    }
  }
  function hosts(series, api, data) {
    const type = series.subType;
    if (type === "gauge") {
      const view = api.getViewOfSeriesModel?.(series);
      const candidates = view?.group?.children?.().map((group) => group.children?.()).filter((rows2) => rows2?.length === data.count() && rows2.every((row) => row.type === "group" && row.children?.().every(isText))) ?? [];
      const rows = candidates.length === 1 ? candidates[0] : void 0;
      return (i, emit) => {
        const row = rows?.[i];
        const children = row?.children?.();
        if (!children) return;
        const item = data.getItemModel(i);
        const roles = ["title", "detail"].filter((role) => item.get([role, "show"]));
        if (roles.length !== children.length) return;
        roles.forEach((role, j) => {
          const host = children[j];
          if (!isText(host) || role === "detail" && series.isAnimationEnabled?.() && item.get(["detail", "valueAnimation"])) return;
          emit(host, role, () => row?.children?.()[j] === host);
        });
      };
    }
    const axes = type === "radar" ? series.coordinateSystem?.getIndicatorAxes?.() : void 0;
    return (i, emit) => {
      if (type === "treemap" && data.tree?.root?.dataIndex === i) return;
      const root = data.getItemGraphicEl?.(i);
      if (!root) return;
      const vertices = [];
      function visit(host, dim) {
        const text = host.getTextContent?.();
        if (!text) return;
        const current = () => data.getItemGraphicEl(i) === root && host.getTextContent?.() === text;
        if (type === "radar") {
          if (dim === void 0) return;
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
        } else emit(text, "label", current, void 0, host);
      }
      if (type === "radar") {
        root.traverse?.((child) => {
          if (child.getTextContent?.()) vertices.push(child);
        });
        if (vertices.length === axes?.length) vertices.forEach(visit);
      } else if (type === "map" || type === "effectScatter" || type === "pictorialBar" || type === "treemap") {
        visit(root);
        root.traverse?.((child) => {
          if (child !== root) visit(child);
        });
      } else visit(root.getTextContent?.() ? root : root.getSymbolPath?.() ?? root);
    };
  }
  function componentHosts(model, api, target, index, emit) {
    if (target === "series") return;
    if (target === "markPoint" || target === "markLine") {
      const component2 = model.getComponent?.(target);
      const marker = component2?.constructor;
      if (!marker?.getMarkerModelFromSeries) return;
      model.eachSeries((series) => {
        if (series.seriesIndex !== index) return;
        const source = marker.getMarkerModelFromSeries?.(series, target);
        const data = source?.getData?.();
        if (!source || !data) return;
        for (let i = 0; i < data.count(); i++) {
          const root = data.getItemGraphicEl?.(i);
          const host = root?.getTextContent?.() ? root : root?.getSymbolPath?.();
          const text = host?.getTextContent?.();
          if (!text || data.getItemModel(i).get(["label", "show"]) === false) continue;
          const p = source.getDataParams(i);
          emit(
            text,
            {
              ...p,
              target,
              seriesIndex: index,
              componentIndex: index,
              state: "normal",
              dataIndex: p.dataIndex,
              name: String(p.name ?? ""),
              data: p.data,
              value: p.value,
              dimensionNames: [],
              encoded: {}
            },
            () => data.getItemGraphicEl(i) === root && host?.getTextContent?.() === text
          );
        }
      });
      return;
    }
    const component = model.getComponent?.(target === "subtext" ? "title" : target, index);
    if (!component || component.option.show === false) return;
    const group = api.getViewOfComponentModel?.(component)?.group;
    if (!group?.traverse) return;
    const texts = [];
    group.traverse((el) => {
      if (isText(el)) texts.push(el);
    });
    const add = (text, dataIndex, value, data = value) => {
      emit(text, {
        target,
        componentIndex: index,
        seriesIndex: -1,
        dataIndex,
        value,
        data,
        name: String(value),
        state: "normal",
        dimensionNames: [],
        encoded: {}
      }, () => api.getViewOfComponentModel?.(component)?.group === group);
    };
    if (target === "title" || target === "subtext") {
      const value = component.option[target === "title" ? "text" : "subtext"];
      const text = texts[target === "title" ? 0 : 1];
      if (value && text && text.style.text === value) add(text, 0, value);
    } else if (target === "legend") {
      const names = component.getData?.().map((item) => item.get("name")).filter(Boolean);
      if (names?.length === texts.length) texts.forEach((text, i) => add(text, i, names[i]));
    } else {
      const axis2 = component.axis;
      if (!axis2 || !["category", "value"].includes(axis2.type)) return;
      const ticks = axis2.getViewLabels?.();
      if (!ticks) return;
      let cursor = 0;
      ticks.forEach((tick, i) => {
        const n = tick.tick?.value ?? tick.tickValue;
        if (n === void 0) return;
        const text = texts[cursor];
        if (!text || String(text.style.text) !== String(tick.formattedLabel)) return;
        cursor++;
        if (axis2.type === "category") {
          const data = component.option.data?.[n] ?? tick.rawLabel;
          add(text, n, data?.value ?? data, data);
        } else add(text, i, n);
      });
    }
  }

  // src/engine.ts
  function tileFor(target) {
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
  function createEngine(chart, options, mode) {
    const maxLive = positive(options.maxLiveLabels ?? 64, "maxLiveLabels", true);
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
      lru.clear();
      bytes = 0;
    }
    function checkEnvironment(doc) {
      if (mode === "controller" && doc.fonts !== fontSet) {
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
        mode === "controller" ? null : fontRevision(doc.fonts),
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
    async function render(collect3, signal, reserved = { rows: 0, bytes: 0, rendered: 0 }, defer = mode === "declarative", liveManager) {
      const issues = [];
      function fail(p, error) {
        const { target, componentIndex, seriesIndex, dataIndex, state } = p;
        issues.push({ target, componentIndex, seriesIndex, dataIndex, state, ...p.labelRole ? { labelRole: p.labelRole } : {}, reason: reason(error), error });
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
      const candidates = collect3();
      if (defer) await Promise.resolve();
      const ranks = /* @__PURE__ */ new Map();
      const targets = [];
      const rank = options.overflowStrategy === "priority";
      let sort = rank;
      for (const target of candidates) {
        if (signal.aborted) break;
        const base = target.base ?? target;
        const { rule, params } = base;
        if (!ranks.has(base)) {
          ranks.set(base, NaN);
          try {
            if (rule.visible?.(params) === false || rule.filter?.(params) === false) continue;
            const value = params.encoded.value?.[0] ?? params.encoded.y?.[0] ?? params.value;
            const priority = rule.priority?.(params) ?? (rank && typeof value === "number" && Number.isFinite(value) ? value : 0);
            if (!Number.isFinite(priority)) throw new TypeError("Invalid priority");
            if (rule.priority) sort = true;
            base.priority = priority;
            ranks.set(base, priority);
          } catch (error) {
            fail(params, error);
          }
        }
        if (Number.isFinite(ranks.get(base))) targets.push(target);
      }
      if (sort) targets.sort((a, b) => ranks.get(b.base ?? b) - ranks.get(a.base ?? a));
      const persistent = /* @__PURE__ */ new Map();
      const mounts = [];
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
          const row = (params.labelRole === "edgeLabel" ? "edge" : params.target) + "/" + params.componentIndex + "/" + params.dataIndex;
          if (admitted.size + reserved.rows >= max && !admitted.has(row)) throw new Limit("maxLabels");
          const render2 = params.state === "normal" ? rule.render : rule.states[params.state];
          const policy = rule.htmlMode ?? options.htmlMode ?? "snapshot";
          if (!["snapshot", "live", "auto"].includes(policy)) throw new TypeError("Invalid htmlMode");
          const eligible = policy !== "snapshot" && params.state === "normal" && !!liveManager;
          if (eligible && policy === "live" && persistent.size >= maxLive) throw new Limit("maxLiveLabels");
          const manager = eligible && persistent.size < maxLive ? liveManager() : void 0;
          const layer = manager?.layer(target);
          if (rule.width !== void 0) positive(rule.width, "width");
          if (rule.height !== void 0) positive(rule.height, "height");
          let output;
          if (eligible && policy === "live" && !layer) throw new Error("Live canvas geometry unavailable");
          if (layer && manager) {
            const old = manager.previous(target, layer);
            const previous = old?.box.firstElementChild;
            output = render2(params, previous ?? void 0);
            if (output === null) continue;
            if (policy === "live" || interactive(output)) {
              const task2 = old && output === previous ? { ...old } : createTask(doc, rule, output);
              persistent.set(target, task2);
              target.source = task2;
              admitted.add(row);
              mounts.push(manager.prepare(target, task2, layer, signal, timeout, options.waitForAssets !== false).catch((error) => {
                task2.failure = error;
              }));
              continue;
            }
            if (previous && output === previous) output = previous.cloneNode(true);
          }
          const key = cacheKey(rule, params, render2);
          if (key !== void 0) {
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
          const content = output ?? render2(params);
          if (content === null) continue;
          const task = createTask(doc, rule, content, key);
          pending.push(task);
          order.add(task);
          if (key !== void 0) queued.set(key, task);
          admitted.add(row);
          target.source = task;
        } catch (error) {
          fail(params, error);
        }
      }
      if (atomic && issues.length) return native2(issues[0].reason);
      let available = budget - reserved.bytes;
      if (mounts.length) {
        await Promise.all(mounts);
        const draws = [];
        for (const [target, task] of persistent) {
          if (signal.aborted || task.failure) continue;
          try {
            const { ready, bytes: bytes2 } = liveManager().draw(target, task, ratio, available, signal, timeout);
            available -= bytes2;
            draws.push(ready.catch((error) => {
              task.failure = error;
              task.tile = void 0;
            }));
          } catch (error) {
            task.failure = error;
            task.tile = void 0;
          }
        }
        await Promise.all(draws);
      }
      if (!signal.aborted && pending.length) {
        await rasterize(doc, support, pending, order, rejected, ratio, available, timeout, options.waitForAssets !== false, signal);
      }
      if (!pending.length) {
        let remaining = available;
        for (const tile of order) if ("image" in tile) {
          if (tile.bytes > remaining) rejected.add(tile);
          else remaining -= tile.bytes;
        }
      }
      let count = 0;
      for (const target of targets) {
        const task = target.source;
        if (task && "image" in task && rejected.has(task)) {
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
        if (task.key !== void 0) cache(task.key, task.tile);
      }
      const live = [...persistent.values()].filter((task) => task.tile && !task.failure).length;
      rendered += live;
      const result = { mode: "html", rendered, reused: count - rendered, ...live ? { live } : {} };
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
    return supported.has(series.subType) && (enabled(o.label) || (series.subType === "graph" || series.subType === "sankey") && enabled(o.edgeLabel) || series.subType === "treemap" && enabled(o.upperLabel));
  }
  function slot(rule) {
    return {
      renderMode: "html",
      htmlMode: rule.htmlMode,
      htmlFormatter: rule.render,
      htmlWidth: rule.width,
      htmlHeight: rule.height,
      htmlCache: rule.cache,
      htmlKey: rule.key,
      htmlVersion: rule.version,
      htmlPlaceholder: rule.placeholder,
      htmlVisible: rule.visible,
      htmlFilter: rule.filter,
      htmlPriority: rule.priority,
      htmlLayout: rule.htmlLayout
    };
  }
  function addItem(items, targets, text, current, params, label, override, host) {
    const item = { text, host, current, targets: {}, nativeStates: /* @__PURE__ */ new Set(), placeholder: label.htmlPlaceholder };
    const add = (state, config, render) => {
      const rule = {
        render,
        htmlMode: config.htmlMode,
        states: state === "normal" ? void 0 : { [state]: render },
        width: config.htmlWidth,
        height: config.htmlHeight,
        filter: config.htmlFilter,
        visible: config.htmlVisible,
        priority: config.htmlPriority ?? config.htmlLayout?.priority,
        htmlLayout: config.htmlLayout,
        cache: config.htmlCache,
        key: config.htmlKey,
        version: config.htmlVersion
      };
      const target = { text, params: state === "normal" ? params : { ...params, state }, rule, base: item.targets.normal };
      item.targets[state] = target;
      targets.push(target);
    };
    add("normal", label, label.htmlFormatter);
    for (const state of states) {
      const next = override(state);
      if (!next) continue;
      if (next.renderMode === "native" || next.show === false) item.nativeStates.add(state);
      else if (typeof next.htmlFormatter === "function") add(state, { ...label, ...next }, next.htmlFormatter);
      else if (next.formatter != null) item.nativeStates.add(state);
    }
    items.push(item);
  }
  function collect(series, api, items, targets, rules) {
    const option = series.option;
    const data = series.getData();
    const find = hosts(series, api, data);
    const seen = /* @__PURE__ */ new Set();
    const matches = rules.filter((r) => (r.target ?? "series") === "series" && (r.seriesIndex ?? 0) === (series.seriesIndex ?? 0));
    const edgeRule = matches.find((r) => r.labelRole === "edgeLabel");
    const edge = edgeRule ? slot(edgeRule) : option.edgeLabel;
    if (enabled(edge)) edgeHosts(series, (text, p, current, host) => {
      if (seen.has(text)) return;
      seen.add(text);
      addItem(items, targets, text, current, p, edge, (state) => {
        const render = edgeRule?.states?.[state];
        return render ? { htmlFormatter: render } : option[state]?.edgeLabel;
      }, host);
    });
    if (enabled(edge) && !enabled(option.label) && matches.every((r) => r.labelRole === "edgeLabel") && (series.subType === "graph" || series.subType === "sankey")) return;
    for (let i = 0; i < data.count(); i++) {
      let row;
      find(i, (text, role, current, extra, host) => {
        const rule = matches.find((r) => (r.labelRole ?? (series.subType === "gauge" ? "detail" : "label")) === role);
        const label = rule ? slot(rule) : option[role];
        if (!enabled(label) || seen.has(text) || !data.getItemModel(i).get([role, "show"])) return;
        seen.add(text);
        row ?? (row = paramsFor(series, data, i));
        addItem(items, targets, text, current, { ...row, labelRole: role, ...extra }, label, (state) => {
          const render = rule?.states?.[state];
          return render ? { htmlFormatter: render } : option[state]?.[role];
        }, host);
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
  var controllers = /* @__PURE__ */ new WeakMap();
  var sessions = /* @__PURE__ */ new WeakMap();
  function stop(session) {
    session.live?.pause();
    session.controller?.abort();
    session.controller = void 0;
    for (const undo of session.undo.splice(0).reverse()) undo();
  }
  var native = (reason2, error) => ({ mode: "native", rendered: 0, reused: 0, reason: reason2, ...error ? { error } : {} });
  var cancelled = () => ({ mode: "cancelled", rendered: 0, reused: 0 });
  function update(model, api) {
    const zr = api.getZr();
    let session = sessions.get(zr);
    if (session) stop(session);
    const binding = controllers.get(zr);
    const config = model.option?.htmlLabels;
    const { rules: declared = [], ...options } = config ?? {};
    const rules = binding?.rules ?? (Array.isArray(declared) ? declared.filter((r) => r && typeof r.render === "function") : []);
    const components = rules.filter((r) => r?.target && r.target !== "series");
    const series = [];
    model.eachSeries((s) => {
      if (s.pipelineContext?.large || s.pipelineContext?.progressiveRender) return;
      if (optedIn(s) || (supported.has(s.subType) || s.subType === "gauge") && rules.some((rule) => (rule.target ?? "series") === "series" && (rule.seriesIndex ?? 0) === (s.seriesIndex ?? 0))) series.push(s);
    });
    if (!series.length && !components.length || api.isSSR?.()) {
      session?.live?.clear();
      sessions.delete(zr);
      return;
    }
    const signature = binding ? "controller" : JSON.stringify([
      options.pixelRatio,
      options.maxLabels,
      options.maxUniqueLabels,
      options.maxCacheEntries,
      options.maxBytes,
      options.timeoutMs,
      options.waitForAssets,
      options.overflowStrategy,
      options.htmlMode,
      options.maxLiveLabels
    ]);
    if (!session || session.signature !== signature || binding && binding.engine !== session.engine) {
      session?.live?.clear();
      try {
        session = { signature, engine: binding?.engine ?? createEngine(api, options, "declarative"), previous: /* @__PURE__ */ new WeakMap(), undo: [] };
      } catch (error) {
        session = {
          signature: "invalid",
          engine: createEngine(api, {}, "declarative"),
          previous: /* @__PURE__ */ new WeakMap(),
          undo: [],
          ready: Promise.resolve(native("error", error))
        };
        sessions.set(zr, session);
        return;
      }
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
        const keys = /* @__PURE__ */ new Set();
        for (const rule of rules) {
          const target = rule.target ?? "series";
          const index = target === "series" || target === "markLine" || target === "markPoint" ? rule.seriesIndex ?? 0 : rule.componentIndex ?? 0;
          const key = [target, index, target === "series" ? rule.labelRole ?? "label" : ""].join("/");
          if (keys.has(key)) throw new TypeError("Duplicate rule for " + key);
          keys.add(key);
        }
        const targets = [];
        for (const s of series) collect(s, api, items, targets, rules);
        for (const rule of components) {
          const target = rule.target;
          const index = (target === "markPoint" || target === "markLine" ? rule.seriesIndex : rule.componentIndex) ?? 0;
          const label = slot(rule);
          if (!enabled(label)) continue;
          componentHosts(model, api, target, index, (text, params, current) => {
            addItem(items, targets, text, current, params, label, (state) => ({ htmlFormatter: rule.states?.[state] }));
          });
        }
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
      }, job.signal, void 0, true, () => owner.live ?? (owner.live = new LiveLabels(api)));
      if (stale()) return cancelled();
      const hadPlaceholder = placeholders.length > 0;
      restore();
      if (batch.result.mode !== "html") {
        owner.live?.clear();
        owner.previous = /* @__PURE__ */ new WeakMap();
        if (hadPlaceholder) zr.refreshImmediately();
        return batch.result;
      }
      const entries = [];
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
          entries.push({
            componentIndex: params.componentIndex,
            dataIndex: params.dataIndex,
            text: item.text,
            host: item.host,
            point: params.labelRole !== "edgeLabel",
            graph: params.seriesType === "graph",
            options: rule.htmlLayout,
            priority: item.targets.normal.priority ?? 0
          });
          owner.previous.set(item.text, { tile: tiles.normal, render: rule.render, seriesId: params.seriesId });
        }
      }
      api.updateLabelLayout?.();
      if (entries.some((e) => e.options?.avoidOverlap || e.options?.diagnostics)) {
        batch.result.layout = layoutSnapshots(entries, api, owner.undo, stale);
      }
      if (!stale()) {
        zr.refreshImmediately();
        owner.live?.commit(job.signal);
      }
      return stale() ? cancelled() : batch.result;
    })().catch((error) => {
      if (stale()) return cancelled();
      for (const undo of owner.undo.splice(0).reverse()) undo();
      owner.live?.clear();
      return native("error", error);
    }).finally(() => {
      clearInterval(watchdog);
      job.signal.removeEventListener("abort", restore);
      restore();
    });
  }
  function layoutController(chart, engine) {
    const host = chart;
    let bound;
    const available = () => typeof host.getModel === "function" && !!chart.getZr?.();
    function cancel() {
      const session = bound && sessions.get(bound);
      if (session?.engine === engine) {
        session.controller?.abort();
        session.previous = /* @__PURE__ */ new WeakMap();
      }
    }
    function release() {
      if (!bound) return;
      if (controllers.get(bound)?.engine !== engine) {
        bound = void 0;
        return;
      }
      const session = sessions.get(bound);
      if (session) stop(session);
      session?.live?.clear();
      sessions.delete(bound);
      controllers.delete(bound);
      bound = void 0;
    }
    async function ready() {
      while (bound) {
        const pending = sessions.get(bound)?.ready;
        if (!pending) return;
        const result = await pending;
        if (bound && sessions.get(bound)?.ready === pending) return result;
      }
    }
    async function submit(option, rules, opts) {
      const zr = bound = host.getZr();
      const previous = sessions.get(zr);
      if (previous) stop(previous);
      const last = previous?.ready;
      controllers.set(zr, { rules, engine });
      try {
        chart.setOption(option, opts?.lazyUpdate ? { ...opts, lazyUpdate: false } : opts);
        if (sessions.get(zr)?.ready === last) update(host.getModel(), host);
        return await ready() ?? native("disabled");
      } catch (error) {
        release();
        throw error;
      }
    }
    return { available, submit, ready, cancel, release };
  }
  function install(registers) {
    registers.registerUpdateLifecycle("series:beforeupdate", (_model, api) => {
      const session = sessions.get(api.getZr());
      if (session) stop(session);
    });
    registers.registerPostUpdate((model, api) => update(model, api));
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
  function collect2(option, rules, ticks) {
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
      if (rule.width !== void 0) positive(rule.width, "width");
      if (rule.height !== void 0) positive(rule.height, "height");
      if (target !== "series") {
        const axis2 = ticks?.find((t) => t.key === key);
        if (ticks && !axis2) continue;
        for (const params of componentParams(option, target, si, axis2)) {
          targets.push({ params, rule });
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
        if (!inViewport(option, s, params)) continue;
        const base = { params, rule };
        if (show !== false) targets.push(base);
        for (const state of ["emphasis", "select", "blur"]) {
          if (rule.states?.[state] && (item[state]?.label?.show ?? s[state]?.label?.show ?? show) !== false)
            targets.push({ params: { ...params, state }, rule, base });
        }
      }
    }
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
    const engine = createEngine(chart, options, "controller");
    const layout = layoutController(chart, engine);
    let active;
    let latest;
    let disposed = false;
    function clearCache() {
      active?.abort();
      watcher?.cancel();
      layout.cancel();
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
      const batch = await engine.render(() => {
        rows = collect2(option, rules, ticks);
        return rows.targets;
      }, signal, reserved);
      const applied = rows && batch.result.mode === "html" ? applyTiles(option, rows.series, batch.targets, rows.materialized) : original;
      return { ...batch, ...applied };
    }
    function nextOption(option, targets, opts) {
      let { next, patches } = applyComponents(option, targets, opts?.notMerge ? [] : previousComponents);
      if (!opts?.notMerge && previousDatasets.size && next.series) {
        const series = sources(next).map((s, i) => previousDatasets.has(i) ? { data: null, dimensions: null, encode: null, ...s } : s);
        next = { ...next, series: Array.isArray(next.series) ? series : series[0] };
      }
      return { next, patches };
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
        const series = sources(option);
        const useLayout = list.length && (options.afterLayout || list.some((rule) => {
          if ((rule.htmlMode ?? options.htmlMode ?? "snapshot") !== "snapshot") return true;
          if (rule.placeholder || rule.labelRole || rule.htmlLayout?.avoidOverlap || rule.htmlLayout?.diagnostics) return true;
          if (rule.target && rule.target !== "series") return false;
          const s = series[rule.seriesIndex ?? 0];
          if (!s) return false;
          if (!["bar", "line", "scatter", "pie"].includes(s.type)) return true;
          const ds = s.data == null && array(option.dataset)[datasetIndex(option, s)];
          return ds && (ds.transform || ds.fromDatasetIndex != null || ds.fromDatasetId != null);
        }));
        if (useLayout && layout.available()) {
          const { next: next2 } = nextOption(option, [], opts);
          const result = await layout.submit(next2, list, opts);
          if (job.signal.aborted || disposed || chart.isDisposed?.()) return { mode: "cancelled", rendered: 0, reused: 0 };
          last = { option, rules: list };
          previousComponents = [];
          previousDatasets.clear();
          return result;
        }
        layout.release();
        let prepared;
        try {
          prepared = await prepare(option, list, job.signal);
        } catch (error) {
          prepared = { option, targets: [], datasets: /* @__PURE__ */ new Set(), result: { mode: "native", rendered: 0, reused: 0, error, reason: reason(error) } };
        }
        if (job.signal.aborted || disposed || chart.isDisposed?.())
          return { mode: "cancelled", rendered: 0, reused: 0 };
        const { next, patches } = nextOption(prepared.option, prepared.targets, opts);
        const axes = numericRules(option, list);
        const watch = axes.length && (prepared.result.mode === "html" || prepared.result.reason === "empty");
        chart.setOption(next, watch && opts?.lazyUpdate ? { ...opts, lazyUpdate: false } : opts);
        last = { option, rules: list };
        previousDatasets = prepared.datasets;
        previousComponents = patches;
        if (watch) {
          const tiles = /* @__PURE__ */ new Set();
          const rows = /* @__PURE__ */ new Set();
          for (const t of prepared.targets) {
            const tile = tileFor(t);
            if (!tile) continue;
            tiles.add(tile);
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
          await layout.ready();
          const current = watcher;
          const pending = current?.refresh();
          await pending;
          if (!latest && current === watcher && pending === current?.refresh()) return;
        }
      },
      getCacheStats: engine.stats,
      dispose() {
        disposed = true;
        watcher?.stop();
        watcher = void 0;
        last = void 0;
        previousComponents = [];
        active?.abort();
        staged = void 0;
        layout.release();
        engine.dispose();
      }
    };
  }
  return __toCommonJS(index_exports);
})();
