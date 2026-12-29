'use strict';

const {standard} = require('./compare.cjs');
const compact = require('./compact.cjs');
const {packedPair} = require('../shapes.cjs');
const {snapshot} = require('./cache.cjs');
const formatRecords = require('../records.cjs');

const MIN_COMPACT_LINES = 64;

module.exports = function lineDiff({
  normalize,
  escape,
  isEmptyString,
  printAnnotation,
  printDiffLines,
  compareLines,
}) {
  const defaults = normalize();
  const renderer = {defaults, annotation: printAnnotation};

  function diffRecords(a, b, options) {
    const records = formatRecords(a, b, options, defaults.contextLines);
    if (!records) return;
    const {left, right, positions} = records;
    if (!positions && left.every((line, i) => line === right[i])) return null;
    const normalized = normalize(options);
    const result = compact(left, right, normalized, renderer, {positions});
    // Partial records omit hidden rows. Let Jest serialize the originals on fallback.
    if (result !== undefined || positions) return result;
    return printDiffLines(compareLines(left, right, true), normalized);
  }

  function diffLinesUnified(a, b, options) {
    if (standard(a) && standard(b) && a.length >= MIN_COMPACT_LINES && a.length === b.length) {
      const packed = packedPair(a, b);
      const saved = packed && snapshot(a, b);
      const left = saved ? saved.a : a.slice();
      // An indexed getter on the left can replace the right array's methods.
      if (!saved && !standard(b)) {
        const x = left.map(escape);
        const y = isEmptyString(b) ? [] : b.map(escape);
        return printDiffLines(compareLines(x, y, false), normalize(options));
      }
      const right = saved ? saved.b : isEmptyString(b) ? [] : b.slice();
      const normalized = normalize(options);
      if (left.length === right.length) {
        const result = compact(left, right, normalized, renderer, {
          escape,
          received: b,
          saved: packed ? saved : snapshot(left, right, b),
        });
        if (result !== undefined) return result;
      }
      const x = left.map(escape);
      const y = right.map((v, i) => (typeof v === 'string' && v === x[i] ? v : escape(v)));
      return printDiffLines(compareLines(x, y, true), normalized);
    }
    const left = isEmptyString(a) ? [] : a.map(escape);
    const right = isEmptyString(b) ? [] : b.map(escape);
    return printDiffLines(compareLines(left, right, false), normalize(options));
  }

  return {diffLinesUnified, diffRecords};
};
