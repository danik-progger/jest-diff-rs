'use strict';

function separatedGaps({check}) {
  for (const contextLines of [0, 1, 5, 6, 20]) {
    const options = {expand: false, contextLines, includeChangeCounts: true};
    for (const value of ['x', '', 'x\x01', 'é', 'changed']) {
      const a = Array.from({length: 96}, (_, i) => i === 25 ? value : 'row ' + i);
      const b = a.flatMap((line, i) => i % 12 ? [line] : [line, 'extra', 'second']);
      check('diffLinesUnified', a, b, options);
      check('diffLinesUnified', b, a, options);
    }
  }
}

function repeatedGaps({check}) {
  const options = {expand: false};
  const a = Array.from({length: 192}, (_, i) => 'line ' + i);
  const b = a.flatMap((line, i) => i % 48 ? [line] : [line, 'extra']);
  for (const reverse of [false, true]) {
    const compare = lines => reverse
      ? check('diffLinesUnified', lines, a, options)
      : check('diffLinesUnified', a, lines, options);
    for (const [index, value] of [[50, a[48]], [50, a[49]], [50, '\x01'], [70, 'hidden'], [51, '']]) {
      compare(b);
      const changed = b.slice();
      changed[index] = value;
      compare(changed);
    }
  }
}

function movedBlocks({check}) {
  for (const start of [0, 3, 19]) {
    for (const suffix of [0, 2, 15]) {
      for (const [index, value] of [[0, 'new'], [70, 'row 0'], [94, 'row 1'], [50, '\x01'], [1, '']]) {
        const a = Array.from({length: start + 95 + suffix}, (_, i) => 'row ' + (i - start));
        const b = a.slice();
        b.splice(start + 80, 0, ...b.splice(start, 15));
        check('diffLinesUnified', a, b, {expand: false});
        a[start + index] = b[start + (index + 80) % 95] = value;
        check('diffLinesUnified', a, b, {expand: false});
        b[start + 31] = 'hidden edit';
        check('diffLinesUnified', a, b, {expand: false});
      }
    }
  }
  const options = {expand: false, includeChangeCounts: true};
  for (const overlap of ['different', 'item 240', '', 'a\x01', 'a\\x01', '東京']) {
    const a = Array.from({length: 320}, (_, i) => 'item ' + i);
    a[32] = overlap;
    if (overlap.startsWith('a')) a[203] = 'a\\x01';
    const b = a.slice();
    b.splice(210, 0, ...b.splice(20, 80));
    check('diffLinesUnified', a, b, options);
    check('diffLinesUnified', b, a, options);
  }
}

function repeatedPrefixes({check}) {
  for (const period of [1, 3, 6, 17]) {
    const a = Array.from({length: 173}, (_, i) => 'item ' + (i % period));
    for (const at of [period + 1, 91, 172]) {
      a[at] = 'exception ' + at;
      const b = a.map((s, i) => (i % 11 ? s : a[i + 1]));
      check('diffLinesUnified', a, b, {expand: false});
      check('diffLinesUnified', b, a, {expand: false});
    }
  }
}

function independentParts() {
  const assert = require('node:assert/strict');
  const {Diff, diffLinesRaw} = require('..');
  const left = Array(80).fill('old');
  const right = Array(40).fill('new');
  const parts = diffLinesRaw(left, right);
  assert.equal(new Set(parts).size, 120);
  assert.deepEqual(parts[0], new Diff(-1, 'old'));
  assert.deepEqual(parts[80], new Diff(1, 'new'));
  parts[0][0] = 0;
  delete parts[80][1];
  assert.deepEqual(parts[1], new Diff(-1, 'old'));
  assert.deepEqual(parts[81], new Diff(1, 'new'));
  assert.deepEqual(diffLinesRaw(left, right)[0], new Diff(-1, 'old'));
}

function rawReplacements({check}) {
  const a = Array.from({length: 128}, (_, i) => 'line ' + i);
  for (const prefix of ['old ', 'x'.repeat(32), '🌈']) {
    const b = a.map(line => prefix + line);
    check('diffLinesRaw', a, b);
    b[31] = a[62];
    check('diffLinesRaw', a, b);
    check('diffLinesRaw', b, a);
  }
  check('diffLinesRaw', ['', '', ''], ['xx', 'xx']);
  check('diffLinesRaw', ['a', 'b', 'c'], ['b', 'c', 'a']);
}

module.exports = {repeatedGaps, separatedGaps, independentParts, rawReplacements, movedBlocks, repeatedPrefixes};
