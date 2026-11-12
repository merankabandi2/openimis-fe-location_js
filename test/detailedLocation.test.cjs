const { test } = require("node:test");
const assert = require("node:assert/strict");
const { isDeepStrictEqual } = require("node:util");

const { src, mock } = require("./harness.cjs");

// Minimal React: elements are plain objects and setState applies synchronously,
// so a class component can be mounted and its render() output inspected.
class Component {
  constructor(props) {
    this.props = props;
  }

  setState(update, callback) {
    const next = typeof update === "function" ? update(this.state, this.props) : update;
    this.state = { ...this.state, ...next };
    if (callback) callback();
  }
}
const createElement = (type, props, ...children) => ({ type, props: { ...props, children } });
const React = { Component, createElement };
const identity = (component) => component;

mock("react", { __esModule: true, default: React, ...React });
mock("react-redux", { connect: () => identity });
mock("redux", { bindActionCreators: (actions) => actions });
mock("react-intl", { injectIntl: identity });
mock("@mui/material", { Grid: "Grid" });
mock("@mui/material/styles", { styled: () => () => "StyledDiv" });
mock("lodash", {
  __esModule: true,
  default: {
    isEqual: isDeepStrictEqual,
    times: (n, fn) => Array.from({ length: Math.max(0, n) }, (_, i) => fn(i)),
  },
});
mock("lodash/debounce", { __esModule: true, default: identity });
mock("@openimis/fe-core", {
  withModulesManager: identity,
  ControlledField: "ControlledField",
  PublishedComponent: "PublishedComponent",
  formatMessage: (intl, module, key) => intl.messages[`${module}.${key}`] ?? `${module}.${key}`,
});

const DetailedLocation = src("components/DetailedLocation.jsx").default;
const CoarseLocation = src("components/CoarseLocation.jsx").default;

const MAX_LEVELS = "location.Location.MaxLevels";

// Labels of a 3-level deployment: types D/W/V are labelled Region/District/Village.
const intl = {
  messages: {
    "location.locationType.0": "Region",
    "location.locationType.1": "District",
    "location.locationType.2": "Village",
  },
};

const country = { id: "3500", uuid: "u-country", code: "BUR", name: "Country", type: "R" };
const alpha = { id: "108", uuid: "u-08", code: "08", name: "Alpha", type: "D" };
const beta = { id: "168", uuid: "u-0801", code: "0801", name: "Beta North", type: "W" };
const gamma = { id: "1238", uuid: "u-080101", code: "080101", name: "Gamma", type: "V" };

const chain = (...locations) =>
  locations.reduceRight((parent, location) => ({ ...location, parent }), null);

const modulesManager = ({ maxLevels, types }) => ({
  getConf: (module, key, defaultValue = null) => {
    if (module !== "fe-location") return defaultValue;
    if (key === MAX_LEVELS && maxLevels !== undefined) return maxLevels;
    if (key === "Location.types" && types !== undefined) return types;
    return defaultValue;
  },
  getRef: (key) => (key === MAX_LEVELS ? "4" : undefined),
});

const mount = ({ maxLevels, types, value, onChange = () => {}, selectLocation = () => {} }) => {
  const props = {
    modulesManager: modulesManager({ maxLevels, types }),
    classes: {},
    intl,
    value,
    onChange,
    selectLocation,
  };
  const component = new DetailedLocation(props);
  component.state = component.state || {};
  component.componentDidMount();
  return component;
};

// Region/district block and location pickers of a render, in display order.
const fields = (element) => {
  if (Array.isArray(element)) return element.flatMap(fields);
  if (!element || typeof element !== "object" || !element.props) return [];
  if (element.type === CoarseLocation) return [{ coarse: true, ...element.props }];
  if (element.type === "PublishedComponent") return [element.props];
  return [...fields(element.props.field), ...fields(element.props.children)];
};

const name = (location) => (location ? location.name : null);

test("with 3 levels the panel shows one picker per level, labelled by level", () => {
  const rendered = fields(mount({ maxLevels: 3, types: ["D", "W", "V"], value: chain(gamma, beta, alpha) }).render());

  assert.deepEqual(
    rendered.map((f) => [f.pubRef, f.locationLevel, f.label, name(f.value), name(f.parentLocation)]),
    [
      ["location.LocationPicker", 0, "Region", "Alpha", null],
      ["location.LocationPicker", 1, "District", "Beta North", "Alpha"],
      ["location.LocationPicker", 2, "Village", "Gamma", "Beta North"],
    ],
  );
});

test("with 3 levels a parent of an unconfigured type is left out", () => {
  const rendered = fields(
    mount({ maxLevels: 3, types: ["D", "W", "V"], value: chain(gamma, beta, alpha, country) }).render(),
  );

  assert.deepEqual(rendered.map((f) => name(f.value)), ["Alpha", "Beta North", "Gamma"]);
});

test("with 3 levels a location of an upper level leaves the lower pickers empty", () => {
  const rendered = fields(mount({ maxLevels: 3, types: ["D", "W", "V"], value: chain(beta, alpha) }).render());

  assert.deepEqual(rendered.map((f) => name(f.value)), ["Alpha", "Beta North", null]);
});

test("with 3 levels the value is the deepest chosen location, an upper level clears the levels below", () => {
  const changes = [];
  const selections = [];
  const component = mount({
    maxLevels: 3,
    types: ["D", "W", "V"],
    value: chain(gamma, beta, alpha),
    onChange: (v) => changes.push(name(v)),
    selectLocation: (v, level, count) => selections.push([name(v), level, count]),
  });
  const picker = (level) => fields(component.render()).find((f) => f.locationLevel === level);

  const delta = chain({ id: "9", uuid: "u-080102", code: "080102", name: "Delta", type: "V" }, beta, alpha);
  picker(2).onChange(delta);
  assert.deepEqual(changes, ["Delta"]);
  assert.deepEqual(fields(component.render()).map((f) => name(f.value)), ["Alpha", "Beta North", "Delta"]);

  const ngozi = { id: "200", uuid: "u-09", code: "09", name: "Ngozi", type: "D" };
  picker(0).onChange(ngozi);
  assert.deepEqual(changes, ["Delta", "Ngozi"]);
  assert.deepEqual(fields(component.render()).map((f) => name(f.value)), ["Ngozi", null, null]);

  const muhanga = { id: "300", uuid: "u-0901", code: "0901", name: "Muhanga", type: "W", parent: ngozi };
  picker(1).onChange(muhanga);
  picker(1).onChange(null);
  assert.deepEqual(changes, ["Delta", "Ngozi", "Muhanga", "Ngozi"]);
  assert.deepEqual(selections, [
    ["Delta", 2, 3],
    ["Ngozi", 0, 3],
    ["Muhanga", 1, 3],
    [null, 1, 3],
  ]);
});

test("without MaxLevels the panel keeps the region and district pickers and their labels", () => {
  const rendered = fields(mount({ value: chain(gamma, beta, alpha, country) }).render());

  assert.equal(rendered.length, 3);
  assert.equal(rendered[0].coarse, true);
  assert.deepEqual([name(rendered[0].region), name(rendered[0].district)], ["Country", "Alpha"]);
  assert.deepEqual(
    rendered.slice(1).map((f) => [f.pubRef, f.locationLevel, f.label, name(f.value)]),
    [
      ["location.LocationPicker", 2, undefined, "Beta North"],
      ["location.LocationPicker", 3, undefined, "Gamma"],
    ],
  );
});

test("without MaxLevels a 3-type configuration renders as before", () => {
  const rendered = fields(mount({ types: ["D", "W", "V"], value: chain(gamma, beta, alpha, country) }).render());

  assert.equal(rendered[0].coarse, true);
  assert.deepEqual([name(rendered[0].region), name(rendered[0].district)], ["Country", "Alpha"]);
  assert.deepEqual(
    rendered.slice(1).map((f) => [f.locationLevel, f.label, name(f.value)]),
    [[1, undefined, "Beta North"]],
  );
});
