'use strict';
/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

const {DIFF_EQUAL, cleanupSemantic} = require('./cleanupSemantic');
const {diffLinesUnified, printDiffLines} = require('./diffLines');
const diffStrings = require('./diffStrings');
const getAlignedDiffs = require('./getAlignedDiffs');
const {normalizeDiffOptions} = require('./normalizeDiffOptions');
const hasCommonDiff = (diffs, isMultiline) => {
  if (isMultiline) {
    // The appended newline is synthetic and cannot establish a match.
    const iLast = diffs.length - 1;
    return diffs.some((diff, i) => diff[0] === DIFF_EQUAL && (i !== iLast || diff[1] !== '\n'));
  }
  return diffs.some((diff) => diff[0] === DIFF_EQUAL);
};

const {diffStringsUnified, highlight} = require('../strings/single-line.cjs')(
  normalizeDiffOptions(),
  formatStrings,
);
function formatStrings(a, b, options) {
  if (a !== b && a.length > 0 && b.length > 0) {
    const isMultiline = a.includes('\n') || b.includes('\n');

    // getAlignedDiffs assumes that a newline was appended to the strings.
    const diffs = diffStringsRaw(
      isMultiline ? `${a}\n` : a,
      isMultiline ? `${b}\n` : b,
      true, // cleanupSemantic
    );
    if (hasCommonDiff(diffs, isMultiline)) {
      if (!isMultiline && options === undefined) return highlight(diffs);
      const optionsNormalized = normalizeDiffOptions(options);
      const lines = getAlignedDiffs(diffs, optionsNormalized.changeColor, !isMultiline);
      return printDiffLines(lines, optionsNormalized);
    }
  }

  return diffLinesUnified(a.split('\n'), b.split('\n'), options);
}

const diffStringsRaw = (a, b, cleanup) => {
  const diffs = diffStrings(a, b);
  if (cleanup) {
    cleanupSemantic(diffs); // impure function
  }
  return diffs;
};

module.exports = {diffStringsUnified, diffStringsRaw};
