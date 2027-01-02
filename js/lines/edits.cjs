'use strict';

const {rememberPeriod} = require('./periodic.cjs');
const {ranges} = require('../../native.node');
const {plainLines, disjointBlocks} = require('../shapes.cjs');
const {lines} = require('./compare.cjs');

// Escaped controls always introduce a backslash.
const unsafeLine = /[\\\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/;

function safeEdits(a, b, edits) {
  for (const i of edits) {
    if (unsafeLine.test(a[i]) || unsafeLine.test(b[i])) return false;
  }
  return true;
}

// Without literal backslashes, escaping controls is injective.
function unambiguousControls(a, b, edits) {
  const k = edits.length;
  for (const i of edits) if (b[i].includes('\\')) return false;
  if (k * (2 * k + 1) < a.length) {
    for (const at of edits) {
      const x = a[at];
      if (x.includes('\\')) return false;
      // A literal escape is longer than the control it replaces. Only longer
      // lines can collide with a backslash-free insertion or its deleted neighbor.
      const start = Math.max(0, at - k);
      const end = Math.min(a.length, at + k + 1);
      const length = b[at].length;
      for (let j = start; j < end; j++) {
        const limit = Math.abs(j - at) === 1 ? Math.min(length, x.length) : length;
        if (a[j].length > limit && a[j].includes('\\')) return false;
      }
    }
    return true;
  }
  return plainLines?.(a, true) || a.every(line => !line.includes('\\'));
}

// A subsequence has one alignment when greedy matches from both ends coincide.
// A skipped line matching the previous token would let the reverse scan shift it.
function subsequence(a, b) {
  const swapped = a.length > b.length;
  const short = swapped ? b : a;
  const long = swapped ? a : b;
  const matches = [];
  let start = 0;
  while (start < short.length && long[start] === short[start]) {
    if (typeof long[start] !== 'string') return;
    start++;
  }
  const extra = long.length - short.length;
  let end = short.length;
  while (end > start && short[end - 1] === long[end + extra - 1]) {
    end--;
    if (typeof short[end] !== 'string') return;
  }
  if (start) matches.push(start, 0, 0);
  if (start === end) {
    // Jest trims both ends before resolving ties, leaving a single forced gap.
    if (extra < 16 || !plainLines?.(long.slice(start, start + extra))) {
      for (let i = start; i < start + extra; i++) {
        if (typeof long[i] !== 'string' || unsafeLine.test(long[i])) return;
      }
    }
  } else {
    let i = start;
    let j = start;
    while (j < end + extra) {
      const line = long[j++];
      if (typeof line !== 'string' || unsafeLine.test(line) || (i > start && line === short[i - 1]))
        return;
      if (j - i > extra) return;
      const from = i;
      while (i < end && long[j] === short[i]) {
        if (typeof short[i] !== 'string') return;
        i++;
        j++;
      }
      const n = i - from;
      if (n) matches.push(n, swapped ? j - n : from, swapped ? from : j - n);
    }
    if (i !== end) return;
  }
  if (end < short.length) {
    const n = short.length - end;
    matches.push(n, a.length - n, b.length - n);
  }
  return matches;
}

// Jest consumes the identical prefix and suffix before searching the interior.
function singleEdit(a, b) {
  let at = -1;
  for (let i = 0; i < a.length; i++) {
    if (typeof a[i] !== 'string') return -1;
    if (a[i] === b[i]) continue;
    if (at !== -1 || typeof b[i] !== 'string') return -1;
    at = i;
  }
  return at;
}

// If inserted lines never occur in A, every unchanged line must match.
// Reject neighboring duplicates that could shift a match onto a deletion.
function isolatedEdits(a, b, validateNeighbors) {
  const edits = [];
  let insertedLengths = 0,
    originalLengths = 0;
  // A candidate has a possible length match in one of its two adjoining spans.
  let candidates;
  let block = 0, previousBlock = 0, previousBit = 0;
  let minGap = a.length, previous = -1;
  for (let i = 0; i < a.length; i++) {
    while (i < a.length && a[i] === b[i]) {
      const line = a[i++];
      if (typeof line !== 'string') return;
      block |= 1 << line.length;
    }
    if (i === a.length) break;
    const x = a[i],
      y = b[i];
    if (typeof x !== 'string' || typeof y !== 'string') return;
    if (previous >= 0) {
      const gap = i - previous;
      if (gap === 1) return;
      minGap = Math.min(minGap, gap);
    }
    const bit = 1 << y.length;
    // Include each deletion in both spans so the search can touch a boundary.
    const boundary = 1 << x.length;
    block |= boundary;
    if ((block | previousBlock) & previousBit) (candidates ??= []).push(previous);
    previous = i;
    previousBlock = block;
    previousBit = bit;
    originalLengths |= block;
    block = boundary;
    edits.push(i);
    insertedLengths |= bit;
  }
  if (!edits.length) return;
  originalLengths |= block;
  if ((block | previousBlock) & previousBit) (candidates ??= []).push(previous);
  if (!validateNeighbors?.(edits)) {
    for (const i of edits) {
      if ((i && a[i] === a[i - 1]) || (i + 1 < a.length && a[i] === a[i + 1])) return;
    }
  }
  // Lengths share a bit modulo 32, so collisions need an exact lookup.
  const k = edits.length;
  if ((minGap >= k && !candidates) || !(originalLengths & insertedLengths)) return edits;
  // Matching the unchanged positions skips k lines per side. Any equally good
  // alignment can shift by at most k, so sparse edits need only a local search.
  if (k * k <= a.length) {
    let next = 0;
    for (let j = 0; j < k; j++) {
      const at = edits[j];
      // A shorter gap can put a match beyond the two spans we checked.
      if (at === candidates?.[next]) next++;
      else if ((!j || at - edits[j - 1] >= k) && (j + 1 === k || edits[j + 1] - at >= k)) continue;
      const line = b[at];
      if (!(originalLengths & (1 << line.length))) continue;
      const start = Math.max(0, at - k);
      const end = Math.min(a.length, at + k + 1);
      for (let i = start; i < end; i++) if (a[i] === line) return;
    }
    return edits;
  }
  const inserted = new Set();
  for (const i of edits) {
    if (originalLengths & (1 << b[i].length)) inserted.add(b[i]);
  }
  for (let i = 0; i < a.length; i++) {
    if (insertedLengths & (1 << a[i].length) && inserted.has(a[i])) return;
  }
  return edits;
}

let move;

function equalSpan(a, b, x, y, n) {
  let i = 0;
  for (; i + 4 <= n; i += 4) {
    if (a[x + i] !== b[y + i] || a[x + i + 1] !== b[y + i + 1] ||
        a[x + i + 2] !== b[y + i + 2] || a[x + i + 3] !== b[y + i + 3] ||
        typeof a[x + i] !== 'string' || typeof a[x + i + 1] !== 'string' ||
        typeof a[x + i + 2] !== 'string' || typeof a[x + i + 3] !== 'string') return false;
  }
  for (; i < n; i++) {
    if (typeof a[x + i] !== 'string' || a[x + i] !== b[y + i]) return false;
  }
  return true;
}

// For AB → BA with k = |A| < |B|, A cannot match beyond the first k+1
// positions of BA. Once A is skipped, the final unit of B must stay in B.
function repeatMove(a, b, context) {
  if (!move || move.length !== a.length) return;
  const {start, split, end} = move;
  const k = split - start;
  const n = end - split;
  const radius = Math.max(context, 1);
  const stop = split + Math.max(k + 1, radius);
  if (stop >= end - radius || !equalSpan(a, b, start, start + n, k) ||
      !equalSpan(a, b, split, start, n) || !equalSpan(a, b, 0, 0, start) ||
      !equalSpan(a, b, end, end, a.length - end)) return;
  const from = Math.max(0, start - context);
  const tail = Math.min(a.length, end + context);
  const sample = a.slice(from, stop + radius + (tail - end));
  for (let i = end - radius, j = stop - from; i < tail; i++, j++) sample[j] = a[i];
  if (disjointBlocks(sample, start - from, split - from, stop - from + radius))
    return move;
}

// After trimming equal ends, swapping two disjoint blocks can keep only one.
// When lengths differ the longer block is the unique longest common subsequence.
function movedBlock(a, b) {
  let start = 0,
    end = a.length;
  while (start < end && a[start] === b[start]) start++;
  while (end > start && a[end - 1] === b[end - 1]) end--;
  const split = a.indexOf(b[start], start + 1);
  if (split < 0 || split >= end) return;
  const left = split - start,
    right = end - split;
  if (left === right) return;
  for (let i = start; i < end; i++) {
    if (a[i] !== b[i < split ? i + right : i - left]) return;
  }
  if (!disjointBlocks?.(a, start, split, end)) {
    if (!plainLines(a)) return;
    const tokens = new Set(a.slice(start, split));
    for (let i = split; i < end; i++) if (tokens.has(a[i])) return;
  }
  const runs = [];
  if (start) runs.push(start, 0, 0);
  if (left > right) runs.push(left, start, start + right);
  else runs.push(right, split, start);
  if (end < a.length) runs.push(a.length - end, end, end);
  // shortcut: keep one small layout and use regular rendering for larger moves.
  if (left < right && a.length <= 65536 && left <= 1024 && disjointBlocks)
    move = {length: a.length, start, split, end, runs};
  return runs;
}

// Comparing one joined string avoids flattening every concatenated line separately.
function repeatedLines(a) {
  // shortcut: bound the temporary string and use ordinary tokenization for long periods.
  if (a.length < 256 || a.length > 65536) return a;
  let period = 1;
  while (period < 16 && a[period] !== a[0]) period++;
  if (period === 16 || a[period + 1] !== a[1]) return a;
  let width = 0;
  for (let i = 0; i < period; i++) {
    if (typeof a[i] !== 'string') return a;
    width += a[i].length;
  }
  // V8 already stores short concatenations flat, so joining those adds work.
  if (width < 13 * period || width * Math.ceil(a.length / period) > 65536) return a;
  // Equal lengths at every offset preserve boundaries even for empty lines.
  for (let i = period; i < a.length; i++) {
    if (typeof a[i] !== 'string' || a[i].length !== a[i - period].length) return a;
  }
  const text = Array.prototype.join.call(a, '');
  if (text.slice(width) !== text.slice(0, text.length - width)) return a;
  const repeated = a.slice();
  for (let i = period; i < a.length; i++) repeated[i] = repeated[i - period];
  return repeated;
}

// Jest can map a control character and a literal escape to the same line ID.
function alignLines(a, b, escape, cache, options, color) {
  if (plainLines && escape && a.length >= 64) {
    const moved = movedBlock(a, b);
    if (moved) return {matches: moved, left: a};
  }
  // Callers can edit the expected array in place.
  const previous = cache?.ids;
  let table = previous?.table;
  let x = previous?.x;
  if (previous) {
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== previous.lines[i]) {
        table = undefined;
        break;
      }
    }
  }
  const left = table ? previous.lines : repeatedLines(a);
  if (!table) {
    table = new Map();
    x = lines(left, table, true);
    if (!x) return;
    if (escape && (table.size < a.length / 8 || !plainLines?.(a))) {
      for (const line of table.keys()) if (escape(line) !== line) return;
    }
    if (cache) cache.ids = {lines: left, x, table};
  }
  const y = x.slice();
  for (let i = 0; i < a.length; i++) {
    const right = b[i];
    if (a[i] === right) continue;
    let id = table.get(right);
    if (id === undefined) {
      if (typeof right !== 'string' || (escape && escape(right) !== right)) return;
      if (table === cache?.ids?.table) table = new Map(table);
      table.set(right, (id = table.size));
    }
    y[i] = id;
  }
  const matches = ranges(x, y);
  if (options && left !== a && !previous) rememberPeriod(x, y, table.size, matches, options, color);
  return {left, matches};
}

module.exports = {
  singleEdit,
  isolatedEdits,
  safeEdits,
  unambiguousControls,
  subsequence,
  repeatMove,
  alignLines,
};
