'use strict';

const assert = require('node:assert/strict');
const jest = require('jest-diff');
const port = require('..');
const {ranges} = require('../native.node');

function nativeRanges({checkRanges, random}) {
  for (let t = 0; t < 500; t++) {
    const ids = Uint32Array.from({length: 64 + random(180)}, () => random(300));
    const other = ids.map(v => (random(3) ? v : v + 1000));
    if (t % 2) other.reverse();
    if (t % 3) other[0] = ids[ids.length - 1];
    checkRanges(ranges, ids, other);
  }
}

function compactDiffs({check, random}) {
  // A literal escape and a control character can become identical after formatting.
  for (let t = 0; t < 800; t++) {
    const opts = {
      expand: false,
      contextLines: t % 13,
      includeChangeCounts: !!(t % 2),
      omitAnnotationLines: t % 3 === 0,
    };
    const period = 4 + random(11);
    const a = Array.from({length: 64 + random(128)}, (_, i) =>
      t % 4 === 0 ? ['x', 'x ', '', 'a\0', 'a\\x00'][random(5)] : 'row ' + (i % period),
    );
    const b = a.map((v, i) => {
      if (t % 17 === 0 || random(5)) return v;
      if (t % 4 === 1) return a[i + 1] ?? v;
      if (t % 4 === 2) return 'changed ' + i;
      return a[random(a.length)];
    });
    check('diffLinesUnified', a, b, opts);
    check('diffLinesUnified', b, a, opts);
  }
  for (const contextLines of [0, 1, 5, 32, 100]) {
    const a = Array.from({length: 100}, (_, i) => (i % 3 === 1 ? '' : 'line ' + i));
    const b = a.slice();
    for (const i of [0, 11, 23, 24, 63, 99]) {
      b[i] = 'new' + i;
      check('diffLinesUnified', a, b, {expand: false, contextLines});
    }
  }
}

function arrayGetters({check}) {
  const controls = Array.from({length: 90}, (_, i) => i + ' \n\x1b[22m\r');
  check(
    'diffLinesUnified',
    controls,
    controls.map((v, i) => (i === 5 ? 'new' : v)),
    {expand: false},
  );
  function mutateDuringRead(api) {
    const left = Array(70).fill('a'),
      right = left.slice();
    Object.defineProperty(left, 2, {
      get() {
        right.length = 1;
        right[0] = '';
        return 'x';
      },
    });
    return api.diffLinesUnified(left, right, {expand: false});
  }
  assert.equal(mutateDuringRead(port), mutateDuringRead(jest));
  function replaceRightMap(api, length) {
    const left = Array(length).fill('ok');
    const right = left.slice();
    let reads = 0;
    Object.defineProperty(left, 0, {
      get() {
        reads++;
        right.map = () => ['changed'];
        return 'ok';
      },
    });
    const output = api.diffLinesUnified(left, right, {expand: false});
    return {output, reads};
  }
  for (const length of [63, 64, 65]) {
    assert.deepEqual(replaceRightMap(port, length), replaceRightMap(jest, length));
  }
}

function contextWidths({check}) {
  for (const contextLines of [0, 1, 5, 8, 9]) {
    for (let t = 0; t < 12; t++) {
      const left = Array.from({length: 96}, (_, i) => 'row ' + i);
      left[4] = t % 2 ? '\x01' : '';
      left[41] = 'different context ' + t;
      const right = left.slice();
      right[0] = 'first ' + t;
      right[42] = t % 3 ? 'new' : '';
      right[95] = 'last';
      const opts = {expand: false, contextLines, omitAnnotationLines: t % 2 === 0};
      check('diffLinesUnified', left, right, opts);
      if (t % 2) right[90] = right[42];
      else right[42] = '\x01';
      check('diffLinesUnified', left, right, opts);
    }
  }
}

module.exports = {nativeRanges, compactDiffs, arrayGetters, contextWidths};
