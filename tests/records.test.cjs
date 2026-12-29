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

module.exports = {sharedRows, replacements, unusualShapes, partialFormatting, fieldCounts};
