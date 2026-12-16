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

// src/react.ts
var react_exports = {};
__export(react_exports, {
  reactLabel: () => reactLabel
});
module.exports = __toCommonJS(react_exports);
var import_react = require("react");
var import_react_dom = require("react-dom");
var import_client = require("react-dom/client");

// src/component.ts
function snapshot(mountBatch2, value) {
  return { kind: "ehl-snapshot", mountBatch: mountBatch2, value };
}

// src/react.ts
var Boundary = class extends import_react.Component {
  constructor() {
    super(...arguments);
    this.state = { failed: false };
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error) {
    this.props.entry.fail(error);
  }
  render() {
    return this.state.failed ? null : this.props.entry.value;
  }
};
function Batch({ entries, done }) {
  (0, import_react.useLayoutEffect)(() => {
    done();
  }, [done]);
  return (0, import_react.createElement)(import_react.Fragment, null, entries.map((entry, i) => (0, import_react_dom.createPortal)((0, import_react.createElement)(Boundary, { entry }), entry.target, String(i))));
}
var mountBatch = (entries) => {
  const root = (0, import_client.createRoot)(entries[0].target.ownerDocument.createElement("div"));
  const ready = new Promise((done) => root.render((0, import_react.createElement)(Batch, { entries, done })));
  return { ready, dispose: () => root.unmount() };
};
function reactLabel(render) {
  return (params) => {
    const node = render(params);
    return node == null || typeof node === "boolean" ? null : snapshot(mountBatch, node);
  };
}
