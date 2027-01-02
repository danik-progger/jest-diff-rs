'use strict';

const assert = require('node:assert/strict');
const jest = require('jest-diff');
const port = require('..');
const {ranges} = require('../native.node');
const {isolatedEdits} = require('../js/lines/edits.cjs');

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
  function inheritedLine(api) {
    const left = Array.from({length: 80}, (_, i) => String(i));
    const right = left.flatMap((line, i) => i % 24 ? [line] : [line, 'extra']);
    delete right[71];
    let reads = 0;
    const length = Array.prototype.length;
    try {
      Object.defineProperty(Array.prototype, 71, {
        configurable: true,
        get() {
          reads++;
          delete Array.prototype[71];
          left[0] = 'mutated';
          return 'inherited';
        },
      });
      return {text: api.diffLinesUnified(left, right, {expand: false}), reads};
    } finally {
      delete Array.prototype[71];
      Array.prototype.length = length;
    }
  }
  assert.deepEqual(inheritedLine(port), inheritedLine(jest));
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

function editShapes({check}) {
  for (const length of [16, 30, 63, 64, 100]) {
    const a = Array.from({length}, (_, i) => 'row ' + i);
    for (const contextLines of [0, 1, 5, 80]) {
      for (const expand of [false, true]) {
        const options = {expand, contextLines, includeChangeCounts: true};
        for (const at of [0, 4, length - 1, length]) {
          const b = a.slice();
          b.splice(at, 0, 'new', 'next');
          check('diffLinesUnified', a, b, options);
          check('diffLinesUnified', b, a, options);
          b[at] = a[Math.max(0, at - 1)];
          check('diffLinesUnified', a, b, options);
        }
        const moved = a.slice();
        moved.splice(length - 5, 0, ...moved.splice(1, 3));
        check('diffLinesUnified', a, moved, options);
        check('diffLinesUnified', moved, a, options);
        for (const text of ['\x01', '\\x01', '', a[4], '\n', '\x1b[32m']) {
          const b = a.slice();
          b[5] = text;
          check('diffLinesUnified', a, b, options);
        }
      }
    }
  }
}

function singlePatches({check}) {
  const chalk = require('chalk');
  const level = chalk.level;
  try {
    for (const color of [0, 1, 1, 0]) {
      chalk.level = color;
      const a = Array.from({length: 24}, (_, i) => 'line ' + i + color);
      const b = a.slice();
      b[10] = 'changed';
      check('diffLinesUnified', a, b, {expand: false});
      a[5] = b[5] = 'new context';
      check('diffLinesUnified', a, b, {expand: false});
    }
  } finally {
    chalk.level = level;
  }

  for (const length of [32, 19, 32]) {
    const a = Array.from({length}, (_, i) => 'line ' + i);
    for (const at of [15, 3, 15]) {
      const b = a.slice();
      b[at] = 'replacement ' + length;
      check('diffLinesUnified', a, b, {expand: false});
    }
  }

  const left = Array.from({length: 32}, (_, i) => 'old value ' + i);
  const right = left.slice();
  right[16] = 'changed';
  for (const hidden of [0, 31]) {
    check('diffLinesUnified', left, right, {expand: false});
    right[hidden] = 'another change';
    check('diffLinesUnified', left, right, {expand: false});
    right[hidden] = ['old value', hidden].join(' ');
    check('diffLinesUnified', left, right, {expand: false});
    right[hidden] = left[hidden];
  }
  for (const width of [15, 16, 17, 31, 32, 33, 4000]) {
    right[16] = 'x'.repeat(width);
    check('diffLinesUnified', left, right, {expand: false});
    right[16] += '\x01';
    check('diffLinesUnified', left, right, {expand: false});
  }
  // A control at either edge of the overlapping final block must trigger escaping.
  for (const width of [17, 23, 31, 33]) {
    for (const at of [width - 16, 15, 16, width - 1]) {
      right[16] = 'a'.repeat(at) + '\x01' + 'b'.repeat(width - at - 1);
      check('diffLinesUnified', left, right, {expand: false});
    }
  }
  for (const n of [16, 31, 63]) {
    for (const at of [0, 5, 6, n - 6, n - 1]) {
      for (const value of ['a', 'b', '', '🌈', '\0', '\\x00', '\n', 'x'.repeat(4096)]) {
        const a = Array.from({length: n}, (_, i) => 'line ' + i);
        const b = a.slice();
        b[at] = value;
        check('diffLinesUnified', a, b, {expand: false});
        a[at] = '\0';
        check('diffLinesUnified', a, b, {expand: false});
      }
    }
  }
}

function escapedWindows({check}) {
  const controls = Array.from({length: 160}, (_, i) => String.fromCharCode(i)).join('');
  for (const value of [controls, controls.replace(/[\r\n]/g, ''), '\b', '\v', '\f', '\0', '\x9f', '✨']) {
    const a = Array.from({length: 180}, (_, i) => i + value);
    const b = a.map((line, i) => i % 40 ? line : line + value);
    for (const contextLines of [0, 2, 5, 9]) {
      check('diffLinesUnified', a, b, {expand: false, contextLines});
      check('diffLinesUnified', b, a, {expand: false, contextLines});
    }
  }
  // Identical patch positions can hide different matches after escaping.
  for (const value of ['first', 'second', 'left', 'right', 'literal', 'hidden']) {
    const a = Array.from({length: 512}, (_, i) => i + value + '\x01');
    const b = a.map((line, i) => i % 64 ? line : line + '\x02');
    if (value === 'left') a[63] = b[63] = '64left\\x01';
    if (value === 'right') a[65] = b[65] = '64right\\x01';
    if (value === 'literal') b[64] = '64literal\\x01';
    if (value === 'hidden') a[71] = b[71] = '64hidden\\x01\\x02';
    check('diffLinesUnified', a, b, {expand: false});
  }
  for (const length of [1024, 4000, 4096]) {
    const a = Array.from({length: 180}, (_, i) => 'line ' + i);
    a[40] = 'a'.repeat(length) + '\x01';
    a[80] = 'b'.repeat(length) + '\x02'.repeat(32);
    const b = a.map((line, i) => i === 40 || i === 80 ? 'changed ' + i : line);
    check('diffLinesUnified', a, b, {expand: false});
  }
  for (const [raw, literal] of [['\x01', '\\x01'], ['\b', '\\b'], ['\x01\b', '\x01\\b']]) {
    const a = Array.from({length: 180}, (_, i) => 'row ' + i);
    a[40] = raw;
    a[41] = literal;
    const b = a.slice();
    b[40] = 'removed';
    b[80] = 'second';
    check('diffLinesUnified', a, b, {expand: false});
  }
}

function sparseWindows({check}) {
  // Both the local search and the dense set lookup must catch a one-line shift.
  for (const stride of [3, 16]) {
    const a = Array.from({length: 96}, (_, i) => 'row ' + i);
    const b = a.map((line, i) => i % stride ? line : a[i + 1]);
    assert.equal(isolatedEdits(a, b), undefined);
    check('diffLinesUnified', a, b, {expand: false});
  }

  for (const at of [0, 4, 5, 6, 30, 31, 32, 95]) {
    const a = Array.from({length: 96}, (_, i) => i === at ? '' : 'line ' + i);
    const b = a.slice();
    b[5] = 'first';
    b[31] = 'second';
    b[90] = 'last';
    check('diffLinesUnified', a, b, {expand: false});
    check('diffLinesUnified', b, a, {expand: false});
  }

  for (const width of [15, 16, 17, 32, 511]) {
    const line = 'a'.repeat(width);
    for (const at of [0, Math.floor(width / 2), width - 1, -1]) {
      const a = Array.from({length: 96}, (_, i) => 'row ' + i);
      a[14] = line;
      a[15] = at < 0 ? line : line.slice(0, at) + 'b' + line.slice(at + 1);
      const b = a.slice();
      b[15] = 'first edit';
      b[80] = 'second edit';
      for (const expand of [false, true]) check('diffLinesUnified', a, b, {expand});
    }
  }

  // The two identical neighbors straddle the native scan's 4096-byte buffer.
  for (const offset of [-1, 1]) {
    const a = Array.from({length: 128}, (_, i) => String(i).padEnd(512, '.'));
    a[20 + offset] = a[20];
    const b = a.slice();
    b[20] = 'x'.repeat(offset < 0 ? 1536 : 1024);
    b[80] = 'changed';
    check('diffLinesUnified', a, b, {expand: false});
  }
  // Four edits allow a shift of four, even past a closer intervening edit.
  for (const [positions, at, match] of [
    [[0, 3, 12, 19], 0, 4],
    [[0, 7, 16, 19], 19, 15],
    [[0, 4, 8, 12], 12, 16],
    [[7, 11, 15, 19], 7, 3],
  ]) {
    const a = Array.from({length: 20}, (_, i) => 'line ' + i);
    a[match] = 'x';
    const b = a.map((line, i) => positions.includes(i) ? 'replacement ' + i : line);
    b[at] = a[match];
    assert.equal(isolatedEdits(a, b), undefined);
    check('diffLinesUnified', a, b, {expand: false});
  }

  // A short gap needs a wider search even when another edit is a length candidate.
  const positions = [0, 3, 12, 19];
  const left = Array.from({length: 20}, (_, i) => 'row ' + i);
  left[4] = 'x';
  left[18] = 'zz';
  const right = left.map((line, i) => positions.includes(i) ? 'replacement ' + i : line);
  right[0] = 'x';
  right[19] = 'yy';
  assert.equal(isolatedEdits(left, right), undefined);
  right[0] = 'y';
  assert.deepEqual(isolatedEdits(left, right), positions);
  right[19] = 'zz';
  assert.equal(isolatedEdits(left, right), undefined);
  check('diffLinesUnified', left, right, {expand: false});

  // Four edits spaced four apart put the neighboring edit at the search limit.
  for (const length of [15, 16, 17]) {
    for (const boundary of [0, 8]) {
      const a = Array.from({length}, (_, i) => i === boundary ? 'x' : 'row ' + i);
      const b = a.map((line, i) => (i < 16 && i % 4 === 0 ? 'replacement ' + i : line));
      b[4] = a[boundary];
      assert.equal(isolatedEdits(a, b), undefined);
      check('diffLinesUnified', a, b, {expand: false});
    }
  }
  for (const length of [71, 72, 73]) {
    const a = Array.from({length}, (_, i) => 'row ' + i);
    const b = a.map((line, i) => (i % 13 === 0 ? 'new ' + i : line));
    check('diffLinesUnified', a, b, {expand: false});
  }
  for (const distance of [-4, -3, -2, 2, 3, 4]) {
    const a = Array.from({length: 128}, (_, i) => 'item ' + i);
    const b = a.slice();
    for (const i of [20, 61, 90]) b[i] = a[i + distance];
    for (const expand of [false, true]) check('diffLinesUnified', a, b, {expand});
  }
}

function expandedLines({check}) {
  // A and Ł share a low byte. Neither may replace the other in the output.
  for (const suffix of ['', '\x1f', ' ', '~', '\x7f', '\x01', '\\x01', '\n', '\x1b[31m']) {
    const a = Array.from({length: 96}, (_, i) => 'Ł' + i);
    a[24] = 'A23';
    a[73] += suffix;
    const b = a.slice();
    b[24] = 'changed Ł';
    b[72] = 'changed A';
    for (const expand of [false, true]) check('diffLinesUnified', a, b, {expand});
  }

  // An unrelated duplicate must not hide an escaped insertion or a later control.
  for (const duplicate of [false, true]) {
    const a = Array.from({length: 128}, (_, i) => 'row ' + i);
    if (duplicate) a[99] = a[98];
    for (const control of [false, true]) {
      if (control) a[120] += '\x01';
      const b = a.slice();
      b[10] = 'changed';
      b[80] = control ? 'new' : 'new\x02';
      check('diffLinesUnified', a, b, {expand: true});
      check('diffLinesUnified', b, a, {expand: true});
    }
  }

  for (const blank of [0, 1, 16, 30, 31]) {
    const a = Array.from({length: 32}, (_, i) => i === blank ? '' : 'row ' + i);
    for (const edits of [[0], [15], [31], [0, 15, 31], [1, 30]]) {
      const b = a.slice();
      for (const i of edits) b[i] = 'new ' + i;
      check('diffLinesUnified', a, b, {expand: true});
      check('diffLinesUnified', b, a, {expand: true, includeChangeCounts: true});
      check('diffLinesUnified', a, b, {omitAnnotationLines: true});
      check('diffLinesUnified', a, b, {expand: false});
      check('diffLinesUnified', b, a, {expand: false});
    }
  }
}

function patchBoundaries({check}) {
  for (const size of [32, 128, 511]) {
    const a = Array.from({length: size}, (_, i) => 'item ' + i);
    for (const gap of [1, 16, 21]) {
      const b = a.slice();
      b.splice(5, gap);
      for (const marker of ['item 4', 'item ' + (5 + gap), '\x01', '\\x01']) {
        const x = a.slice();
        x[5] = marker;
        check('diffLinesUnified', x, b, {expand: false});
        check('diffLinesUnified', b, x, {expand: false});
      }
    }
    for (const step of [10, 11, 12, 29]) {
      const b = a.map((s, i) => i % step ? s : 'changed ' + i);
      for (const expand of [false, true]) {
        check('diffLinesUnified', a, b, {expand});
        check('diffLinesUnified', b, a, {expand, includeChangeCounts: true});
      }
    }
  }
  for (const offset of [-4, -3, -1, 1, 3, 4]) {
    const a = Array.from({length: 200}, (_, i) => 'a' + i + '\x01');
    a[60 + offset] = 'b\\x01';
    const b = a.slice();
    for (const at of [10, 60, 120]) b[at] = 'b\x01';
    check('diffLinesUnified', a, b, {expand: false});
    check('diffLinesUnified', b, a, {expand: true});
  }
}

module.exports = {expandedLines, escapedWindows, patchBoundaries, singlePatches, sparseWindows, editShapes, nativeRanges, compactDiffs, arrayGetters, contextWidths};
