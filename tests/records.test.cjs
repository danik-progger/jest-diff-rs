'use strict';

const assert = require('node:assert/strict');
const jest = require('jest-diff');
const port = require('..');
const {options} = require('./helpers.cjs');
const formatRecords = require('../js/records.cjs');
const lineDiff = require('../js/lines/index.cjs');

function sharedRows({check}) {
  for (const opts of options) {
    const rows = [{x: 1}, {x: 2}, {x: 1}];
    check('diff', rows, rows.slice(1), opts);
    check('diff', rows, [{x: 2}, {y: 'abc', z: false}], opts);
    check('diffLinesUnified', ['a', 'a', 'b', 'c'], ['b', 'a', 'a', 'c'], opts);
  }

  // Shared records can move, change shape, or be edited between calls.
  const shared = [{z: 0, a: 2}, {z: 1, a: 3}, {foo: true}];
  const cloned = shared.map(v => ({...v}));
  for (const opts of options) {
    check('diff', shared, [shared[0], {q: 'new'}, shared[2]], opts);
    check('diff', shared, cloned, opts);
    shared[0].z++;
    shared[1].extra = 'next';
    check('diff', shared, cloned, opts);
    delete shared[1].extra;
    check('diff', shared, shared.slice().reverse(), opts);
    check('diffLinesUnified', ['a\0', 'b', 'c\v'], ['a\\x00', 'b', 'c\v'], opts);
  }
}

function replacements({check, random}) {
  check('diff', [{z: 0, a: -0}, {x: true}], [{z: 0, a: 0}, {x: false}], {expand: false});
  for (let t = 0; t < 50; t++) {
    const a = Array.from({length: 40}, (_, i) => ({id: i, value: random(7), flag: !!random(2)}));
    const b = a.map(v => ({...v, value: random(7)}));
    check('diff', a, b, {expand: false, contextLines: t % 7, includeChangeCounts: true});
    const source = Array.from({length: 100}, (_, i) => 'value' + i + ' = input;').join('\n');
    check(
      'diffStringsRaw',
      source,
      source.replaceAll('value', t % 2 ? 'name' + t : 'val' + t),
      true,
    );
  }
}

function unusualShapes() {
  const date = Object.assign(Object.setPrototypeOf(new Date(0), Object.prototype), {id: 1});
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  try {
    const mock = {id: 1};
    Object.defineProperty(globalThis, 'window', {value: mock, configurable: true});
    for (const n of [1, 80]) {
      const a = Array.from({length: n}, () => ({id: 1}));
      a[n - 1] = mock;
      const b = a.slice();
      b[n - 1] = {id: 2};
      assert.equal(port.diff(a, b, {expand: false}), jest.diff(a, b, {expand: false}));
    }
    Object.defineProperty(globalThis, 'window', {value: new EventTarget()});
    assert.ok(formatRecords([{id: 1}], [{id: 2}]));
  } finally {
    if (original) Object.defineProperty(globalThis, 'window', original);
    else delete globalThis.window;
  }
  assert.equal(port.diff([date], [{id: 2}]), jest.diff([date], [{id: 2}]));

  function shapeCase(api, mutate) {
    let reads = 0;
    const value = () => {
      reads++;
      return true;
    };
    const a = Array.from({length: 100}, (_, id) => ({id, active: true, name: 'item' + id}));
    const b = a.map(row => ({...row, active: row.id !== 50}));
    mutate(b, value);
    const output = api.diff(a, b, {expand: false});
    return {output, reads};
  }

  for (const mutate of [
    rows => {
      rows[49][0] = 'indexed';
    },
    rows => {
      rows[49][Symbol.for('extra')] = true;
    },
    rows => {
      delete rows[49].active;
      rows[49].active = false;
    },
    rows => {
      delete rows[49];
    },
    rows => {
      Object.defineProperty(rows[49], 'active', {enumerable: false});
    },
    (rows, get) => {
      Object.defineProperty(rows[49], 'active', {get});
    },
    (rows, get) => {
      const saved = rows[49];
      Object.defineProperty(rows, 49, {
        get() {
          get();
          return saved;
        },
      });
    },
    rows => {
      rows[49] = new Proxy(rows[49], {});
    },
    rows => {
      rows[49] = null;
    },
    rows => {
      rows[49] = 42;
    },
  ]) {
    assert.deepEqual(shapeCase(port, mutate), shapeCase(jest, mutate));
  }
}

function partialFormatting({check}) {
  const rows = Array.from({length: 80}, (_, id) => ({id, active: true}));
  const changedRows = rows.map(row => (row.id % 79 ? row : {...row, active: false}));
  const compactOptions = {expand: false};
  const full = formatRecords(rows, changedRows, compactOptions);
  assert.equal(full.positions, undefined);
  for (const context of [0, 1, 5, 12, 1000]) {
    const partial = formatRecords(rows, changedRows, compactOptions, context);
    assert.equal(partial.positions.length, 2);
    for (const at of partial.positions) {
      const start = Math.max(0, at - context);
      const end = at + context + 1;
      for (const side of ['left', 'right']) {
        assert.deepEqual(partial[side].slice(start, end), full[side].slice(start, end));
      }
    }
    check('diff', rows, changedRows, {expand: false, contextLines: context});
  }
  check('diff', rows, changedRows, compactOptions);
  const forcedFallback = lineDiff({
    normalize: options => ({
      contextLines: 5,
      expand: true,
      ...options,
      aIndicator: options ? '<' : '-',
    }),
    compareLines: () => assert.fail('Partial records reached full comparison'),
  });
  assert.equal(forcedFallback.diffRecords(rows, changedRows, compactOptions), undefined);
}

function nestedRecords({check}) {
  const rows = Array.from({length: 96}, (_, id) => ({
    id,
    data: {values: ['foo', 'bar'], count: id},
  }));
  const changed = rows.map(row => (row.id % 3 ? row : {...row, data: {...row.data, count: -1}}));
  const opts = {expand: false};
  const compact = formatRecords(rows, changed, opts, 5);
  assert.equal(compact.positions.length, 32);
  check('diff', rows, changed, opts);
  check('diff', changed, rows, opts);
  changed[2] = {...rows[2], data: {values: ['foo', 'test'], count: 2}};
  check('diff', rows, changed, opts);

  const cyclic = {};
  cyclic.child = cyclic;
  for (const value of [
    cyclic,
    {toJSON: () => 'custom'},
    {
      get a() {
        return 3;
      },
    },
    [1, , 3],
    new Date(0),
  ]) {
    rows[1].data = value;
    assert.equal(formatRecords(rows, changed, opts, 5), undefined);
    check('diff', rows, changed, opts);
  }
}

function sparseNestedRows({check}) {
  const options = {expand: false};
  const rows = Array.from({length: 100}, (_, i) => ({
    item: {values: Array(i % 4 + 1).fill('tag'), value: i},
  }));
  const other = rows.slice();
  for (const i of [6, 79]) other[i] = {item: {...rows[i].item, value: -1}};
  assert.equal(formatRecords(rows, other, options, 5).positions.length, 2);
  check('diff', rows, other, options);
  rows[7] = other[7] = 'short';
  rows[8] = other[8] = null;
  check('diff', rows, other, options);
  rows[40].item.values = ['a', , 'b'];
  check('diff', rows, other, options);
  rows[40].item.values = ['a', 'b'];
  other[6].item.values = ['tag', 'other', 'tag'];
  check('diff', rows, other, options);
}

function fieldCounts({check}) {
  for (let n = 1; n <= 8; n++) {
    const a = Array.from({length: 92}, (_, i) =>
      Object.fromEntries(Array.from({length: n}, (_, j) => ['field' + j, j === n - 1 ? true : i])),
    );
    const b = a.map(v => ({...v}));
    for (const idx of [0, 1, 2, 9, 49, 91]) {
      b[idx]['field' + (n - 1)] = false;
      check('diff', a, b, {expand: false});
    }
    b[17].added = 1;
    check('diff', a, b, {expand: false});
  }
}

function compactCollections({check}) {
  const opts = {expand: false};
  const keys = [1, 10, 1.1, 1e-8, 1e21, 1e210, 0, -1, -10, NaN, Infinity, -Infinity];
  const map = new Map(keys.map((key, i) => [key, i]));
  for (const key of keys) {
    const other = new Map([...map].reverse()).set(key, -0);
    check('diff', map, other, opts);
    check('diff', other, map, opts);
  }
  check('diff', map, new Map(map).set(1, -1).set(10, -2), opts);
  const set = new Set(keys.map(String));
  for (const key of ['', '1.2', '🙂', '\x01', 'x\ny', 'a"b', '\\']) {
    const other = new Set([key, ...[...set].reverse()]);
    check('diff', set, other, opts);
    check('diff', other, set, opts);
  }
  const replaced = new Set(set);
  replaced.delete('1');
  check('diff', set, replaced.add('x').add('y'), opts);
  const custom = new Set(set);
  custom[Symbol.iterator] = () => ['custom'].values();
  check('diff', custom, new Set(set).add('z'), opts);
}

function collectionWindows({check}) {
  const large = new Set(Array.from({length: 200}, (_, i) => 'x'.repeat(90) + i));
  check('diff', large, new Set(large).add('more'), {expand: false});
  const numbers = new Set([1, 2, 3]);
  check('diff', numbers, new Set(numbers).add('extra'), {expand: false});
  for (const key of ['test\x1b[22m', 'test\x1b[2m', 'test\r', 'test\x01']) {
    const base = new Set(['a', 'b', 'c', 'd', key, 'z']);
    const more = new Set(base).add('test');
    check('diff', base, more, {expand: false});
    check('diff', more, base, {expand: false});
  }
  const mixed = new Set(['', 'é', 'A', 'a', 'ä', 'b', 'a0', 'a1', 'a2', 'ÿ', '¢', 'z']);
  for (const key of ['a3', 'ø', 'a'.repeat(128), 'a'.repeat(129), 'a\nb', '🙂']) {
    const other = new Set(mixed).add(key);
    check('diff', mixed, other, {expand: false});
    check('diff', other, mixed, {expand: false});
  }
  const opts = {expand: false};
  for (const start of [0, 500, 0]) {
    const keys = Array.from({length: 85}, (_, i) => start + (i * 37) % 85);
    const map = new Map(keys.map(k => [k, k]));
    const set = new Set(keys.map(String));
    for (const at of [0, 1, 8, 15, 27, 53, 84]) {
      check('diff', map, new Map(map).set(keys[at], -1), opts);
      const other = new Set(set);
      other.delete(String(keys[at]));
      check('diff', set, other, opts);
      check('diff', other, set, opts);
    }
  }
}

function nestedLayouts({check}) {
  for (const alter of [
    obj => { obj[0] = 'indexed'; },
    obj => Object.defineProperty(obj, 'count', {enumerable: false}),
    obj => Object.defineProperty(obj, 'count', {get: () => 42}),
    obj => { obj[Symbol('s')] = 1; },
  ]) {
    const a = Array.from({length: 90}, (_, id) => ({id, data: {count: id}}));
    const b = a.slice();
    b[20] = {id: 20, data: {count: -1}};
    alter(a[18].data);
    check('diff', a, b, {expand: false});
  }
}

module.exports = {
  collectionWindows,
  nestedLayouts,
  compactCollections,
  sharedRows,
  replacements,
  unusualShapes,
  partialFormatting,
  nestedRecords,
  sparseNestedRows,
  fieldCounts,
};
