'use strict';

const {stringRanges} = require('../../native.node');
const JS_STRING_LIMIT = 64;
const LONG_STRING_UNITS = 8192;
const MIN_TRIM_BLOCK = 32;
const MAX_PAIR_UNITS = 262_144;
const MAX_CACHED_PAIRS = 16;
const MAX_CACHED_UNITS = 1_048_576;
const MAX_RUN_WORDS = 1024 * 3;

// A raw diff and its highlighted version can share runs, never mutable Diff objects.
let recentStrings;

// Identical outer spans may change together without affecting the alignment inside.
function sameWindow(a, b, {runs, pairs}) {
  const previous = pairs[0];
  if (a.length !== previous.a.length || b.length !== previous.b.length) return false;
  for (const pair of pairs) {
    if (a === pair.a && b === pair.b) return true;
  }
  const last = runs.length - 3;
  if (last < 3 || runs[1] !== 0 || runs[2] !== 0) return false;
  const start = runs[0];
  const x = runs[last + 1],
    y = runs[last + 2];
  if (start >= x || start >= y) return false;
  if (x + runs[last] !== a.length || y + runs[last] !== b.length) return false;
  const matches =
    a.slice(start, x) === previous.a.slice(start, x) &&
    b.slice(start, y) === previous.b.slice(start, y) &&
    a.slice(0, start) === b.slice(0, start) &&
    a.slice(x) === b.slice(y);
  if (
    matches &&
    pairs.length < MAX_CACHED_PAIRS &&
    (pairs.length + 1) * (a.length + b.length) <= MAX_CACHED_UNITS
  ) {
    pairs.push({a, b});
  }
  return matches;
}

function compareLongStrings(a, b, found) {
  if (a.length + b.length > MAX_PAIR_UNITS) return longStrings(a, b, found);
  const previous = recentStrings?.deref();
  if (previous && sameWindow(a, b, previous)) {
    const {runs} = previous;
    for (let i = 0; i < runs.length; i += 3) found(runs[i], runs[i + 1], runs[i + 2]);
    return true;
  }
  const runs = [];
  longStrings(a, b, (length, x, y) => {
    if (runs.length <= MAX_RUN_WORDS) runs.push(length, x, y);
    found(length, x, y);
  });
  if (runs.length <= MAX_RUN_WORDS) {
    const entry = {runs, pairs: [{a, b}]};
    if (previous) Object.assign(previous, entry);
    else recentStrings = new WeakRef(entry);
  }
  return true;
}

// Trimming reduces the Node-API copy. Partial matches would split a common run.
function longStrings(a, b, found) {
  let start = 0,
    x = a.length,
    y = b.length;
  for (let size = LONG_STRING_UNITS; size >= MIN_TRIM_BLOCK; size /= 2) {
    while (
      start + size <= Math.min(x, y) &&
      (x === y || a.charCodeAt(start + size - 1) === b.charCodeAt(start + size - 1)) &&
      a.slice(start, start + size) === b.slice(start, start + size)
    )
      start += size;
  }
  while (start < x && start < y && a.charCodeAt(start) === b.charCodeAt(start)) start++;
  // After the first unequal unit, a single substitution needs no search.
  if (x === y && start < x && a.slice(start + 1) === b.slice(start + 1)) {
    if (start) found(start, 0, 0);
    if (++start < x) found(x - start, start, start);
    return true;
  }
  for (let size = LONG_STRING_UNITS; size >= MIN_TRIM_BLOCK; size /= 2) {
    while (
      start + size <= Math.min(x, y) &&
      a.charCodeAt(x - size) === b.charCodeAt(y - size) &&
      a.slice(x - size, x) === b.slice(y - size, y)
    ) {
      x -= size;
      y -= size;
    }
  }
  while (x > start && y > start && a.charCodeAt(x - 1) === b.charCodeAt(y - 1)) {
    x--;
    y--;
  }
  if (start) found(start, 0, 0);
  if (x > start && y > start && (x - start > 1 || y - start > 1)) {
    const runs = stringRanges(a.slice(start, x), b.slice(start, y));
    for (let i = 0; i < runs.length; i += 3)
      found(runs[i], start + runs[i + 1], start + runs[i + 2]);
  }
  if (x < a.length) found(a.length - x, x, y);
  return true;
}

module.exports = function compareStrings(a, b, found) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  // Tiny comparisons cost less in JS than a round trip through Node-API.
  if (a.length + b.length <= JS_STRING_LIMIT) return false;
  if (Math.min(a.length, b.length) >= LONG_STRING_UNITS) return compareLongStrings(a, b, found);
  // A repeated UTF-16 unit absent from the other side cannot match.
  if (
    a.length >= JS_STRING_LIMIT &&
    a[0] === a[1] &&
    !b.includes(a[0]) &&
    a.slice(1) === a.slice(0, -1)
  )
    return true;
  const matches = stringRanges(a, b);
  for (let i = 0; i < matches.length; i += 3) found(matches[i], matches[i + 1], matches[i + 2]);
  return true;
};
