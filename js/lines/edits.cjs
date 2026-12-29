'use strict';

const {ranges} = require('../../native.node');
const {lines} = require('./compare.cjs');

// Escaped controls always introduce a backslash.
const unsafeLine = /[\\\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/;

function safeEdits(a, b, edits) {
  for (const i of edits) {
    if (unsafeLine.test(a[i]) || unsafeLine.test(b[i])) return false;
  }
  return true;
}

// If inserted lines never occur in A, every unchanged line must match.
// Reject neighboring duplicates that could shift a match onto a deletion.
function isolatedEdits(a, b) {
  const edits = [];
  // Track lengths between edits to skip whole spans during the exact lookup.
  const lengths = [];
  let insertedLengths = 0, originalLengths = 0;
  for (let i = 0; i < a.length; i++) {
    let block = 0;
    while (i < a.length && a[i] === b[i]) {
      const line = a[i++];
      if (typeof line !== 'string') return;
      block |= 1 << line.length;
    }
    if (i === a.length) {
      lengths.push(block);
      originalLengths |= block;
      break;
    }
    const x = a[i], y = b[i];
    if (typeof x !== 'string') return;
    block |= 1 << x.length;
    lengths.push(block);
    originalLengths |= block;
    if (typeof y !== 'string') return;
    if (edits.length && edits[edits.length - 1] === i - 1) return;
    if ((i && x === a[i - 1]) || (i + 1 < a.length && (x === a[i + 1] || y === a[i + 1]))) return;
    edits.push(i);
    insertedLengths |= 1 << y.length;
  }
  if (!edits.length) return;
  // Lengths share a bit modulo 32, so collisions need an exact lookup.
  if (!(originalLengths & insertedLengths)) return edits;
  const inserted = new Set();
  for (const i of edits) {
    if (originalLengths & (1 << b[i].length)) inserted.add(b[i]);
  }
  let from = 0;
  for (let k = 0; k < lengths.length; k++) {
    const end = k < edits.length ? edits[k] + 1 : a.length;
    if (lengths[k] & insertedLengths) {
      for (let i = from; i < end; i++) {
        if ((insertedLengths & (1 << a[i].length)) && inserted.has(a[i])) return;
      }
    }
    from = end;
  }
  return edits;
}

// Jest can map a control character and a literal escape to the same line ID.
function alignLines(a, b, escape, cache) {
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
  if (!table) {
    table = new Map();
    x = lines(a, table, true);
    if (!x) return;
    if (escape) {
      for (const line of table.keys()) if (escape(line) !== line) return;
    }
    if (cache) cache.ids = {lines: a, x, table};
  }
  const y = x.slice();
  for (let i = 0; i < a.length; i++) {
    const right = b[i];
    if (a[i] === right) continue;
    let id = table.get(right);
    if (id === undefined) {
      if (typeof right !== 'string' || (escape && escape(right) !== right)) return;
      if (table === cache?.ids?.table) table = new Map(table);
      table.set(right, id = table.size);
    }
    y[i] = id;
  }
  return ranges(x, y);
}

module.exports = {isolatedEdits, safeEdits, alignLines};
