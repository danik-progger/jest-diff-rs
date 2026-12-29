'use strict';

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

function repeatedUnits({check}) {
  for (const unit of ['a', '\ud800', '\0', '界']) {
    for (const n of [63, 64, 65, 127, 128, 129]) {
      check('diffStringsRaw', unit.repeat(n), 'xyz'.repeat(23), false);
      check('diffStringsRaw', unit.repeat(n) + 'b', 'abc'.repeat(23), false);
    }
  }
}

function singleLine({check}) {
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

module.exports = {nativeRanges, unicode, repeatedUnits, singleLine, controlCharacters};
