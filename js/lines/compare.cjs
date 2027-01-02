'use strict';

const {packedPair} = require('../shapes.cjs');
const {ranges} = require('../../native.node');
const {isProxy} = require('node:util').types;

function lines(values, table, mapped) {
  const ids = new Uint32Array(values.length);
  for (let i = 0; i < values.length; i++) {
    // Reading a getter here would add a call that Jest never makes.
    const line = mapped ? values[i] : Object.getOwnPropertyDescriptor(values, i)?.value;
    if (typeof line !== 'string') return null;
    let id = table.get(line);
    if (id === undefined) table.set(line, (id = table.size));
    ids[i] = id;
    // Verify a repeating prefix without hashing every copy.
    if (mapped && i && id === ids[0]) {
      const period = i;
      while (i + 1 < values.length && values[i + 1] === values[i + 1 - period]) {
        i++;
        ids[i] = ids[i - period];
      }
    }
  }
  return ids;
}

// When each changed line occurs on only one side, every equal position must match.
function aligned(a, b, found) {
  const changed = new Map();
  for (let i = 0; i < a.length; i++) {
    const x = a[i],
      y = b[i];
    if (typeof x !== 'string' || typeof y !== 'string') return false;
    if (x === y) continue;
    if (changed.get(x) === 1 || changed.get(y) === -1) return false;
    changed.set(x, -1);
    changed.set(y, 1);
  }
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i] && changed.has(a[i])) return false;
  }
  for (let i = 0; i < a.length; ) {
    if (a[i] !== b[i]) {
      i++;
      continue;
    }
    const start = i++;
    while (i < a.length && a[i] === b[i]) i++;
    found(i - start, start, start);
  }
  return true;
}

// Disjoint length masks prove no line can match. Collisions need an exact comparison.
function lengthMask(values) {
  let mask = 0;
  for (let i = 0; i < values.length; i++) {
    if (typeof values[i] !== 'string') return -1;
    mask |= 1 << values[i].length;
  }
  return mask;
}

module.exports = function compareLines(a, b, found, mapped) {
  if (isProxy(a) || isProxy(b) || !Array.isArray(a) || !Array.isArray(b)) return false;
  if (!mapped && packedPair(a, b)) {
    if (!(lengthMask(a) & lengthMask(b))) return true;
    mapped = true;
  }
  if (mapped && a.length === b.length && aligned(a, b, found)) return true;
  const table = new Map();
  const x = lines(a, table, mapped);
  const y = lines(b, table, mapped);
  if (!x || !y) return false;
  const matches = ranges(x, y);
  for (let i = 0; i < matches.length; i += 3) found(matches[i], matches[i + 1], matches[i + 2]);
  return true;
};

module.exports.standard = a =>
  !isProxy(a) &&
  Array.isArray(a) &&
  Object.getPrototypeOf(a) === Array.prototype &&
  !Object.hasOwn(a, 'constructor') &&
  !Object.hasOwn(a, 'map') &&
  !Object.hasOwn(a, 'slice');

module.exports.lines = lines;
