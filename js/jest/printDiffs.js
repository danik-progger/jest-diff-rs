'use strict';
/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

const {DIFF_DELETE, DIFF_EQUAL, DIFF_INSERT, Diff, cleanupSemantic} = require('./cleanupSemantic');
const {diffLinesUnified, printDiffLines} = require('./diffLines');
const diffStrings = require('./diffStrings');
const getAlignedDiffs = require('./getAlignedDiffs');
const {normalizeDiffOptions} = require('./normalizeDiffOptions');
const {joinAlignedDiffsExpand} = require('./joinAlignedDiffs');
const compactOptions = require('../lines/options.cjs');
const hasCommonDiff = (diffs, isMultiline) => {
  if (isMultiline) {
    // The appended newline is synthetic and cannot establish a match.
    const iLast = diffs.length - 1;
    return diffs.some((diff, i) => diff[0] === DIFF_EQUAL && (i !== iLast || diff[1] !== '\n'));
  }
  return diffs.some(diff => diff[0] === DIFF_EQUAL);
};

// With every newline in a common run, the two sides stay on the same line.
function inlineChanges(diffs, changeColor) {
  const lines = [];
  let left = '',
    right = '',
    changed = false;
  for (const d of diffs) {
    const value = d[1];
    if (d[0] !== DIFF_EQUAL) {
      if ((!left && !right) || value.includes('\n')) return;
      changed = true;
      if (d[0] === DIFF_DELETE) left += changeColor(value);
      else right += changeColor(value);
      continue;
    }
    let start = 0;
    for (let end = value.indexOf('\n'); end >= 0; end = value.indexOf('\n', start)) {
      const suffix = value.slice(start, end);
      if (changed) lines.push([DIFF_DELETE, left + suffix], [DIFF_INSERT, right + suffix]);
      else lines.push([DIFF_EQUAL, left + suffix]);
      left = right = '';
      changed = false;
      start = end + 1;
    }
    const rest = value.slice(start);
    left += rest;
    right += rest;
  }
  return lines;
}

const defaults = normalizeDiffOptions();

function repeatedLines(a, b) {
  const end = a.indexOf('\n');
  const width = end + 1;
  if (end < 2 || b.indexOf('\n') !== end || a.length < width * 2 || a.length % width) return;
  let i = 0;
  while (i < end && a[i] === b[i]) i++;
  // Units absent from the opposite line must be skipped. Every other match is forced.
  if (!i || i === end || a.includes(b[i]) || b.includes(a[i])) return;
  if (a.slice(i + 1, end) !== b.slice(i + 1, end)) return;
  if (a.slice(width) !== a.slice(0, -width) || b.slice(width) !== b.slice(0, -width)) return;
  const mark = s => s.slice(0, i) + defaults.changeColor(s[i]) + s.slice(i + 1, end);
  const lines = [
    [DIFF_DELETE, mark(a)],
    [DIFF_INSERT, mark(b)],
  ];
  const pair = joinAlignedDiffsExpand(lines, defaults);
  return printDiffLines([], defaults) + (pair + '\n').repeat(a.length / width);
}

const {diffStringsUnified, highlight} = require('../strings/single-line.cjs')(
  defaults,
  formatStrings,
);
function formatStrings(a, b, options) {
  if (a !== b && a.length > 0 && b.length > 0) {
    const isMultiline = a.includes('\n') || b.includes('\n');
    if (
      isMultiline &&
      typeof a === 'string' &&
      typeof b === 'string' &&
      a.length === b.length &&
      (options === undefined || compactOptions(options))
    ) {
      const repeated = repeatedLines(a, b);
      if (repeated !== undefined) return repeated;
    }

    // The extra newline flushes the last pending change in a multiline diff.
    const diffs = diffStringsRaw(
      isMultiline ? `${a}\n` : a,
      isMultiline ? `${b}\n` : b,
      true, // cleanupSemantic
    );
    if (hasCommonDiff(diffs, isMultiline)) {
      if (!isMultiline && options === undefined) return highlight(diffs);
      const optionsNormalized = normalizeDiffOptions(options);
      const {changeColor} = optionsNormalized;
      const inline =
        isMultiline && changeColor === defaults.changeColor && inlineChanges(diffs, changeColor);
      const lines = inline || getAlignedDiffs(diffs, changeColor, !isMultiline);
      return printDiffLines(lines, optionsNormalized);
    }
  }

  return diffLinesUnified(a.split('\n'), b.split('\n'), options);
}

const {insertion} = require('../strings/compare.cjs');
const {rotation} = require('../shapes.cjs');
const part = (op, text) => ({__proto__: Diff.prototype, 0: op, 1: text});
const diffStringsRaw = (a, b, cleanup) => {
  if (!cleanup && typeof a === 'string' && typeof b === 'string') {
    const d = rotation?.(a, b);
    if (d) {
      const head = a.slice(0, d);
      return [part(-1, head), part(0, a.slice(d)), part(1, head)];
    }
  }
  if (cleanup && typeof a === 'string' && typeof b === 'string' && a.length >= 8192 && a.length < b.length) {
    const result = insertion(a, b, part);
    if (result) return result;
  }
  const diffs = diffStrings(a, b);
  if (cleanup) {
    // A single maximal edit can slide left only if the preceding character repeats.
    if (
      diffs.length === 3 &&
      diffs[0][0] === DIFF_EQUAL &&
      diffs[2][0] === DIFF_EQUAL &&
      diffs[0][1].at(-1) !== diffs[1][1].at(-1)
    )
      return diffs;
    cleanupSemantic(diffs); // impure function
  }
  return diffs;
};

module.exports = {diffStringsUnified, diffStringsRaw};
