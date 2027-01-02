'use strict';

const assert = require('node:assert/strict');
const port = require('..');
const compactOptions = {expand: false};
const long = 'ab'.repeat(8200);

function alignment({check}) {
  for (const at of [8192, 8192, 8191, 8193, 0, long.length - 1]) {
    const edited = long.slice(0, at) + 'X' + long.slice(at + 1);
    check('diffStringsRaw', long, edited, true);
    check('diffStringsRaw', long, edited + '!', false);
  }

  // Reusing an alignment must never expose a previous caller's edits.
  for (const prefix of ['a', 'b', 'c', 'b', 'a']) {
    const left = prefix + long + 'old' + long;
    const right = prefix + long + 'new' + long;
    const parts = port.diffStringsRaw(left, right, false);
    assert.deepEqual(
      Object.getOwnPropertyDescriptors(parts[0]),
      Object.getOwnPropertyDescriptors(new port.Diff(0, prefix + long)),
    );
    parts[0][1] = 'mutated';
    check('diffStringsRaw', left, right, false);
    check('diffStringsRaw', left, right, true);
  }
  check('diffStringsRaw', 'a' + long + 'old' + long, 'b' + long + 'new' + long, true);
}

function lineMutations({check, random}) {
  // A change outside the visible context can invalidate cached line IDs.
  for (const p of [4, 7, 19]) {
    const a = Array.from({length: 140}, (_, i) => 'line ' + (i % p));
    const b = a.map((s, i) => (i % 5 === 0 ? a[i + 1] : s));
    for (let t = 0; t < 48; t++) {
      const opts = {expand: false, contextLines: t % 8, includeChangeCounts: t % 2 === 0};
      check('diffLinesUnified', a, b, opts);
      check('diffLinesUnified', b, a, opts);
      const j = random(a.length);
      if (t === 6) {
        a.push('new');
        b.push('other');
      }
      if (t === 9) {
        a.pop();
        b.pop();
      }
      if (t % 3) a[j] = b[j] = t % 2 ? 'ctrl\x01' : 'literal\\x01';
      else b[j] = 'new' + t;
    }
  }
  const expected = Array.from({length: 160}, (_, i) => 'item' + i);
  const actual = expected.slice();
  for (let i = 0; i < 40; i++) {
    actual[20] = i % 2 ? 'changed' : 'a\0';
    expected[21] = actual[21] = i % 3 ? 'v' + i : 'a\\x00';
    check('diffLinesUnified', expected, actual, {expand: false});
  }
  actual[100] = 'another edit';
  for (const contextLines of [2, 2, 2, 8, 0]) {
    const options = {expand: false, contextLines};
    check('diffLinesUnified', expected, actual, options);
    check('diffLinesUnified', expected, actual, {...options, includeChangeCounts: true});
    check('diffLinesUnified', expected.slice(), actual.slice(), {
      ...options,
      omitAnnotationLines: true,
    });
  }
  expected[159] = 'hidden edit';
  check('diffLinesUnified', expected, actual, {expand: false, contextLines: 0});
  actual[159] = 'different edit';
  check('diffLinesUnified', expected, actual, {expand: false, contextLines: 0});

  const alternate = actual.slice();
  alternate[80] = 'third edit';
  for (const received of [actual, alternate, actual, alternate]) {
    check('diffLinesUnified', expected, received, compactOptions);
  }
  const otherExpected = expected.slice();
  otherExpected[78] = 'different source';
  check('diffLinesUnified', otherExpected, actual, compactOptions);

  for (let length = 65; length <= 72; length++) {
    const left = Array.from({length}, (_, i) => 'row ' + i);
    const right = left.slice();
    right[3] = 'different';
    for (let i = 0; i < 4; i++) check('diffLinesUnified', left, right, compactOptions);
    right[length - 1] = 'tail';
    check('diffLinesUnified', left, right, compactOptions);
    let reads = 0;
    Object.defineProperty(right, 3, {
      get() {
        reads++;
        return 'different';
      },
    });
    check('diffLinesUnified', left, right, compactOptions);
    assert.equal(reads, 2);
  }
}

function changingInputs({check}) {
  const padding = 'z'.repeat(8200);
  for (const [a, b] of [
    ['', 'a'],
    ['a', ''],
    ['alpha', 'omega'],
  ]) {
    for (const edge of ['x', 'a', 'x', 'b']) {
      const prefix = edge + padding;
      const suffix = edge + padding + edge;
      check('diffStringsRaw', prefix + a + suffix, prefix + b + suffix, true);
    }
  }
  for (const received of ['x1', 'x2', 'x\n', 'x\x01', 'y\x01', 'x3']) {
    check('diffStringsUnified', 'x0', received);
  }
  const rotatingLines = Array.from({length: 3}, (_, j) =>
    Array.from({length: 96}, (_, i) => j + ' line ' + i),
  );
  for (let t = 0; t < 18; t++) {
    const left = rotatingLines[t % rotatingLines.length];
    left[24] = t % 2 ? '\x01' : 'context ' + t;
    const right = left.slice();
    right[25] = 'changed ' + t;
    check('diffLinesUnified', left, right, {expand: false});
  }

  const modified = long.slice(0, 1000) + 'changed' + long.slice(1010);
  const raw = port.diffStringsRaw(long, modified, false);
  raw[0][1] = 'mutated by caller';
  check('diffStringsRaw', long, modified, true);
  check('diffStringsRaw', long, modified, false);
  check('diffStringsRaw', modified, long, false);
}

function windowTemplate() {
  const {createWindow} = require('../js/shapes.cjs');
  if (!createWindow) return;
  const format = '\x82- \x03\n+ ';
  const render = createWindow(format);
  assert.equal(render(1, 'old', 'new'), '- old\n+ new');
  assert.equal(render(1, 'old'), undefined);
  assert.equal(render(1, 'old', 'new', 'extra'), undefined);
  assert.equal(createWindow(format.slice(0, -1))(1, 'old', 'new'), undefined);
}

function freshWindows({check}) {
  const chalk = require('chalk');
  const level = chalk.level;
  let id = 0;
  try {
    for (const color of [0, 1, 0]) {
      chalk.level = color;
      for (const edits of [[0, 40, 127], [0, 41, 127], [0, 41, 120], [4, 39, 123], [30, 41], [30, 42], [0, 40, 127]]) {
        for (const tail of ['a', 'b', 'c', '', '\x01', 'd', '\u0141', '\ud800', '\\', 'x'.repeat(65536)]) {
          const prefix = ++id + ' ';
          const a = Array.from({length: 128}, (_, i) => prefix + i);
          a[edits[1] + 1] = tail;
          if (tail === 'b') a[edits[1] - 1] = a[edits[1]];
          if (tail === 'c') a[edits[1] + 1] = a[edits[1]];
          const b = a.map((line, i) => edits.includes(i) ? 'replacement ' + prefix + i : line);
          check('diffLinesUnified', a, b, compactOptions);
        }
      }
    }
  } finally {
    chalk.level = level;
  }
}

function largeWindows({check}) {
  // Exercise all 128 disjoint windows, including the maximum argument count.
  for (const suffix of ['warm', 'ready', 'plain', 'duplicate', 'wide', 'again']) {
    const a = Array.from({length: 4096}, (_, i) => suffix + ' common prefix ' + i);
    const at = 2048 + 16;
    if (suffix === 'duplicate') a[at - 1] = a[at];
    if (suffix === 'wide') a[at + 1] += '\u0141';
    const b = a.map((line, i) => i % 32 === 16 ? line + ' changed' : line);
    check('diffLinesUnified', a, b, compactOptions);
  }
}

function retainedWindows() {
  const jest = require('jest-diff');
  const outputs = [];
  for (let id = 0; id < 12; id++) {
    const a = Array.from({length: 4096}, (_, i) => id + ' common prefix ' + i);
    const b = a.map((line, i) => i % 32 === 16 ? line + ' changed' : line);
    outputs.push([port.diffLinesUnified(a, b, compactOptions), jest.diffLinesUnified(a, b, compactOptions)]);
  }
  // Read earlier strings only after later renders have reused the layout.
  for (const [actual, expected] of outputs) assert.equal(actual, expected);
}

function snapshotBudget({check}) {
  const {snapshot} = require('../js/lines/cache.cjs');
  const left = Array.from({length: 32768}, (_, i) => 'item ' + i);
  const variants = ['first', 'second', 'third'].map(value => {
    const right = left.slice();
    right[0] = value;
    return right;
  });
  // Retry both variants because a budget reset can erase their first visits.
  for (const right of [...variants, ...variants, variants[1], variants[2]]) {
    check('diffLinesUnified', left, right, compactOptions);
  }
  assert.ok(snapshot(left, variants[2]));
  assert.equal(snapshot(left, variants[0]), undefined);
  variants[0][left.length - 1] = 'new last line';
  check('diffLinesUnified', left, variants[0], compactOptions);
}

function snapshotAdmission({check}) {
  const {snapshot} = require('../js/lines/cache.cjs');
  const left = Array.from({length: 195}, (_, i) => 'line ' + i);
  const variant = value => left.map((line, i) => i % 3 ? line : value + i);
  const a = variant('first');
  const b = variant('second');
  const compare = right => check('diffLinesUnified', left, right, compactOptions);
  compare(a);
  compare(b);
  assert.equal(snapshot(left, a), undefined);
  compare(a);
  compare(b);
  const first = snapshot(left, a);
  const second = snapshot(left, b);
  assert.equal(first.a, second.a);
  assert.notEqual(first.a, left);
  assert.notEqual(first.b, second.b);

  const chalk = require('chalk');
  const level = chalk.level;
  try {
    chalk.level = level ? 0 : 1;
    compare(a);
    compare(a);
  } finally {
    chalk.level = level;
  }
  compare(a);
  check('diffLinesUnified', left, a, {...compactOptions, includeChangeCounts: true});
  compare(b);
  a[0] = 'x'.repeat(4_194_305);
  compare(a);
  compare(variant('third'));
  assert.equal(snapshot(left, a), undefined);
  compare(a);
}

function visibleControls({check}) {
  const a = Array.from({length: 256}, (_, i) => 'row ' + i);
  const b = a.slice();
  b[0] = 'first';
  b[255] = 'last';
  for (const text of ['a'.repeat(4096), 'x'.repeat(4097), '☂', '\x9f', '\x00', '\\x00']) {
    a[3] = b[3] = text;
    check('diffLinesUnified', a, b, compactOptions);
    b[255] = text;
    check('diffLinesUnified', a, b, compactOptions);
    b[255] = 'last';
  }
}

function renderedSpans({check}) {
  const left = Array.from({length: 192}, (_, i) => i % 9 ? 'item ' + i : '');
  const moved = left.slice();
  moved.splice(80, 0, ...moved.splice(20, 35));
  const dense = left.map((line, i) => i % 3 ? line : 'new ' + i);
  for (const right of [moved, dense]) {
    for (const contextLines of [0, 1, 5, 8, 10, 100]) {
      const opts = {expand: false, contextLines};
      check('diffLinesUnified', left, right, opts);
      check('diffLinesUnified', left, right, {...opts, includeChangeCounts: true});
      check('diffLinesUnified', left.slice(), right.slice(), {...opts, omitAnnotationLines: true});
      const old = right[191];
      right[191] = 'tail' + contextLines;
      check('diffLinesUnified', left, right, opts);
      right[191] = old;
    }
  }
}

module.exports = {alignment, lineMutations, changingInputs, windowTemplate, freshWindows, largeWindows, retainedWindows, snapshotBudget, snapshotAdmission, visibleControls, renderedSpans};
