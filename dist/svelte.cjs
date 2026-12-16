"use strict";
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

// src/svelte.ts
var svelte_exports = {};
__export(svelte_exports, {
  svelteLabel: () => svelteLabel
});
module.exports = __toCommonJS(svelte_exports);
var import_svelte = require("svelte");

// src/component.ts
function snapshot(mountBatch2, value) {
  return { kind: "ehl-snapshot", mountBatch: mountBatch2, value };
}

// src/svelte.ts
var mountBatch = (entries, signal) => {
  const instances = [];
  for (const { target, value, fail } of entries) {
    if (signal.aborted) break;
    const { component, props } = value;
    try {
      instances.push((0, import_svelte.mount)(component, { target, props, intro: false }));
    } catch (error) {
      fail(error);
    }
  }
  return {
    ready: (0, import_svelte.tick)(),
    async dispose() {
      await Promise.allSettled(instances.map(async (instance) => (0, import_svelte.unmount)(instance)));
    }
  };
};
function svelteLabel(component, props) {
  return (params) => {
    const input = props(params);
    return input == null ? null : snapshot(mountBatch, { component, props: input });
  };
}
