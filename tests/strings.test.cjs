'use strict';

const assert = require('node:assert/strict');
const {words} = require('./helpers.cjs');
const {stringRanges} = require('../native.node');

function nativeRanges({checkRanges}) {
  // The public API can bypass Rust for short strings.
  for (const a of words) {
    for (const b of words) checkRanges(stringRanges, a, b);
  }
}

function unicode({check, random}) {
  for (let i = 0; i < 500; i++) {
    const plain = () =>
      Array.from({length: 1 + random(80)}, () => ' abcXYZ😀 '[random(10)]).join('');
    check('diffStringsUnified', plain(), plain());
  }

  // An 8,192-unit chunk can end between the halves of a surrogate pair.
  for (const length of [8191, 8192, 8193, 16384, 100000]) {
    const base = '😀'.repeat(length).slice(0, length);
    for (const at of [0, 1, 31, 32, 8191, length - 1, length]) {
      for (const edit of ['', 'X', '😀', '\ud800\nX\udfff']) {
        const other = base.slice(0, at) + edit + base.slice(at + 1);
        check('diffStringsRaw', base, other, false);
        check('diffStringsRaw', other, base, true);
      }
    }
  }
}

function longEdits({check}) {
  for (const width of [4096, 4097, 65535]) {
    const left = 'L'.repeat(width);
    const right = 'R'.repeat(width);
    const a = left + right;
    const b = left + 'new' + right;
    check('diffStringsRaw', a, b, true);
    check('diffStringsRaw', a, b, true);
    check('diffStringsRaw', a, left.slice(1) + 'xnew' + right, true);
    check('diffStringsRaw', a, left + 'newx' + right.slice(1), true);
  }
  for (const unit of ['a', 'b', '界', 'c']) {
    const half = unit.repeat(4600);
    const full = half + half;
    const inserted = half + 'XY' + half;
    check('diffStringsRaw', full, inserted, true);
    check('diffStringsRaw', full, '!' + inserted.slice(1), true);
    check('diffStringsRaw', full, inserted, true);
    check('diffStringsRaw', full, inserted.slice(0, -1) + '!', true);
  }
  for (const reverse of [false, true]) {
    for (const cleanup of [false, true]) {
      for (const at of [4000, 4000, 4001, 4001, 4001, 4000]) {
        const left = 'x'.repeat(at);
        const right = 'y'.repeat(9000 - at);
        const a = left + right;
        for (const edit of ['az', 'ax', 'yx', 'az']) {
          const b = left + edit + right;
          if (reverse) check('diffStringsRaw', b, a, cleanup);
          else check('diffStringsRaw', a, b, cleanup);
        }
      }
    }
  }
}

function repeatedUnits({check}) {
  for (const unit of ['a', '\ud800', '\0', '界']) {
    for (const n of [63, 64, 65, 127, 128, 129]) {
      check('diffStringsRaw', unit.repeat(n), 'xyz'.repeat(23), false);
      check('diffStringsRaw', unit.repeat(n) + 'b', 'abc'.repeat(23), false);
    }
  }
}

function boundFormats() {
  const {createHighlight, patchFormat} = require('../js/shapes.cjs');
  if (!createHighlight) return;
  const template = tail => patchFormat('x'.repeat(254) + '\0' + 'y'.repeat(253) + '\0\0\0' + tail);
  const render = createHighlight(template(''), true);
  for (const text of ['acb', 'adb']) {
    assert.equal(render('ab', text), 'x'.repeat(254) + 'ab' + 'y'.repeat(253) + text);
  }
  const short = 'a'.repeat(255);
  const long = short + '!';
  const format = patchFormat('left\0right\0[\0]\0');
  assert.equal(createHighlight(format, true)(short, long), 'left' + short + 'right' + short + '[!]');
  for (const format of [template('!'), patchFormat('界\0\0\0\0'), '']) {
    assert.equal(createHighlight(format, true)('ab', 'acb'), undefined);
  }
}

function singleLine({check}) {
  const left = 'status ' + 'a'.repeat(32);
  const right = left + 'b';
  const chalk = require('chalk');
  const level = chalk.level;
  try {
    for (const color of [0, 0, 1, 2, 0]) {
      chalk.level = color;
      check('diffStringsUnified', left, right);
      check('diffStringsUnified', left, 'status changed');
    }
  } finally {
    chalk.level = level;
  }
  for (const [a, b] of [[left, right], [left, right], [left, right], [left, left + 'c'],
                        [left + 'd', left + 'c'], [left, right], [left, right]]) {
    check('diffStringsUnified', a, b);
  }

  const full = 'p'.repeat(256);
  for (const other of ['p'.repeat(255) + '!', 'p'.repeat(255) + '\n', 'p\n' + 'q'.repeat(254)]) {
    check('diffStringsUnified', full, other);
    check('diffStringsUnified', other, full);
  }
  for (const tail of ['\nleft', 'right\n', '\x01', 'é', '界']) {
    const line = 'p'.repeat(250) + tail;
    check('diffStringsUnified', line, 'prefix');
    check('diffStringsUnified', 'prefix', line);
  }
  for (const length of [255, 256, 257]) {
    const a = 'p' + 'a'.repeat(length - 3);
    for (const extra of ['é!', 'a!', '!a', '\x00!', '\x1b!', '\n!', '界!']) {
      for (const at of [0, 1, a.length - 1, a.length]) {
        const b = a.slice(0, at) + extra + a.slice(at);
        check('diffStringsUnified', a, b);
        check('diffStringsUnified', a, b);
        check('diffStringsUnified', b, a);
      }
    }
  }
  for (const s of ['plain', 'plain', 'plain\n', 'plain', 'plain\x01', 'plain\x01']) {
    check('diffStringsUnified', 'prefix', s);
  }
}

function controlCharacters({check}) {
  for (const first of ['\x01', 'a', '\ud800', '\u2028']) {
    check('diffStringsUnified', first + 'x\x01', first + 'y\x02');
    check('diffStringsUnified', first + 'x\x01', first + '\n\x02');
  }
}

function shifts({check}) {
  for (const length of [32, 33, 257, 8192, 8193]) {
    for (const prefix of ['a', 'abc', 'abcdefgh', 'abcdefghi']) {
      const text = prefix + 'é'.repeat(length - prefix.length);
      const rotated = text.slice(prefix.length) + prefix;
      check('diffStringsRaw', text, rotated, false);
      check('diffStringsRaw', text, rotated.slice(0, -1) + 'é', false);
      check('diffStringsRaw', text, rotated.slice(0, 17) + 'x' + rotated.slice(18), false);
    }
  }
  const middle = 'hello 🌎 '.repeat(12);
  for (const center of [middle, middle + '!', middle + '?', middle]) {
    const a = 'ABC' + center + 'z';
    const b = center + 'zABC';
    check('diffStringsRaw', a, b, false);
    check('diffStringsRaw', a, b.slice(0, 24) + 'X' + b.slice(25), false);
    check('diffStringsRaw', a, b.slice(0, -1) + 'z', false);
  }
  for (const prefix of ['A', 'ABC', 'XYZ12345', 'hello', 'ABA', '😀']) {
    for (const tail of [prefix, 'z'.repeat(prefix.length), ' '.repeat(prefix.length)]) {
      const a = prefix + middle;
      const b = middle + tail;
      check('diffStringsRaw', a, b, false);
      check('diffStringsRaw', b, a, false);
      check('diffStringsRaw', a, b, true);
    }
  }
}

function inlineChanges({check}) {
  for (const [a, b] of [
    ['active', 'inactive'],
    ['a word', 'a new word'],
    ['prefix only', 'prefix only!'],
    ['x\x1b[32mY', 'x!\x1b[32mY'],
    ['a🌎\nb🌎\n', 'a🌍\nb🌍\n'],
    ['a1 b2\n\nx\ny', 'a3 b4\n\nx!\ny'],
    ['foo!\nx\ny', 'foo?\nz\ny'],
    ['one\ntwo', 'one!\ntwo\nthree'],
  ]) {
    check('diffStringsUnified', a, b);
    check('diffStringsUnified', b, a);
    check('diffStringsUnified', a, b, {expand: false, contextLines: 0});
  }
}

function repeatedEdits({check}) {
  for (const head of ['a ', 'a ', 'hello', 'xn', 'n', '', '\n', '\x1b[39m', 'q']) {
    check('diffStringsUnified', head + 'active', head + 'inactive');
    check('diffStringsUnified', head + 'inactive', head + 'active');
    check('diffStringsUnified', head + 'active', 'z' + head.slice(1) + 'inactive');
  }
  for (const [left, right] of [
    ['a🌍', 'a🌎'],
    ['a1\r', 'a2\r'],
    ['x\x1b[39m1', 'x\x1b[39m2'],
    ['xa', 'xx'],
    ['xa', 'yb'],
  ]) {
    const a = (left + '\n').repeat(8);
    const b = (right + '\n').repeat(8);
    check('diffStringsUnified', a, b);
    check('diffStringsUnified', a, b, {expand: false});
    check('diffStringsUnified', a, b, {expand: false, contextLines: 0});
    check('diffStringsUnified', a, b.slice(0, -2) + 'Z\n');
  }
}

module.exports = {
  nativeRanges,
  unicode,
  repeatedUnits,
  longEdits,
  boundFormats,
  singleLine,
  controlCharacters,
  shifts,
  inlineChanges,
  repeatedEdits,
};
