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

// src/vue.ts
var vue_exports = {};
__export(vue_exports, {
  vueLabel: () => vueLabel
});
module.exports = __toCommonJS(vue_exports);
var import_vue = require("vue");

// src/component.ts
function snapshot(mountBatch2, value) {
  return { kind: "ehl-snapshot", mountBatch: mountBatch2, value };
}

// src/vue.ts
var mountBatch = (entries) => {
  const Boundary = (0, import_vue.defineComponent)({
    props: { index: { type: Number, required: true } },
    setup(props) {
      const entry = entries[props.index];
      (0, import_vue.onErrorCaptured)((error) => {
        entry.fail(error);
        return false;
      });
      return () => entry.value;
    }
  });
  const app = (0, import_vue.createApp)({
    render: () => entries.map(({ target }, index) => (0, import_vue.h)(import_vue.Teleport, { to: target, key: index }, [(0, import_vue.h)(Boundary, { index })]))
  });
  const host = entries[0].target.ownerDocument.createElement("div");
  const ready = new Promise((resolve, reject) => {
    app.config.errorHandler = reject;
    app.mount(host);
    (0, import_vue.nextTick)().then(resolve, reject);
  });
  return { ready, dispose: () => app.unmount() };
};
function vueLabel(component, props) {
  return (params) => {
    const input = props(params);
    return input == null ? null : snapshot(mountBatch, (0, import_vue.h)(component, input));
  };
}
