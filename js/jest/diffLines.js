'use strict';
/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

const {cloneParts} = require('../shapes.cjs');
const nativeCompare = require('../lines/compare.cjs');
const diff = require('@jest/diff-sequences').default;
const {DIFF_DELETE, DIFF_EQUAL, DIFF_INSERT, Diff} = require('./cleanupSemantic');
const {escapeControlCharacters} = require('./escapeControlCharacters');
const {joinAlignedDiffsExpand, joinAlignedDiffsNoExpand} = require('./joinAlignedDiffs');
const {normalizeDiffOptions} = require('./normalizeDiffOptions');
const isEmptyString = (lines) => lines.length === 1 && lines[0].length === 0;
const countChanges = (diffs) => {
  let a = 0;
  let b = 0;
  for (const diff of diffs) {
    switch (diff[0]) {
      case DIFF_DELETE:
        a += 1;
        break;
      case DIFF_INSERT:
        b += 1;
        break;
    }
  }
  return {
    a,
    b,
  };
};
const printAnnotation = (
  {
    aAnnotation,
    aColor,
    aIndicator,
    bAnnotation,
    bColor,
    bIndicator,
    includeChangeCounts,
    omitAnnotationLines,
  },
  changeCounts,
) => {
  if (omitAnnotationLines) {
    return '';
  }
  let aRest = '';
  let bRest = '';
  if (includeChangeCounts) {
    const aCount = String(changeCounts.a);
    const bCount = String(changeCounts.b);

    // Padding right aligns the ends of the annotations.
    const baAnnotationLengthDiff = bAnnotation.length - aAnnotation.length;
    const aAnnotationPadding = ' '.repeat(Math.max(0, baAnnotationLengthDiff));
    const bAnnotationPadding = ' '.repeat(Math.max(0, -baAnnotationLengthDiff));

    // Padding left aligns the ends of the counts.
    const baCountLengthDiff = bCount.length - aCount.length;
    const aCountPadding = ' '.repeat(Math.max(0, baCountLengthDiff));
    const bCountPadding = ' '.repeat(Math.max(0, -baCountLengthDiff));
    aRest = `${aAnnotationPadding}  ${aIndicator} ${aCountPadding}${aCount}`;
    bRest = `${bAnnotationPadding}  ${bIndicator} ${bCountPadding}${bCount}`;
  }
  const a = `${aIndicator} ${aAnnotation}${aRest}`;
  const b = `${bIndicator} ${bAnnotation}${bRest}`;
  return `${aColor(a)}\n${bColor(b)}\n\n`;
};
const printDiffLines = (diffs, options) =>
  printAnnotation(options, options.includeChangeCounts && countChanges(diffs)) +
  (options.expand
    ? joinAlignedDiffsExpand(diffs, options)
    : joinAlignedDiffsNoExpand(diffs, options));

const {diffLinesUnified, diffRecords} = require('../lines/index.cjs')({
  normalize: normalizeDiffOptions,
  escape: escapeControlCharacters,
  isEmptyString,
  printAnnotation,
  printDiffLines,
  compareLines,
});

// Match unindented lines and display their indented counterparts.
const diffLinesUnified2 = (aLinesDisplay, bLinesDisplay, aLinesCompare, bLinesCompare, options) => {
  if (isEmptyString(aLinesDisplay) && isEmptyString(aLinesCompare)) {
    aLinesDisplay = [];
    aLinesCompare = [];
  }
  if (isEmptyString(bLinesDisplay) && isEmptyString(bLinesCompare)) {
    bLinesDisplay = [];
    bLinesCompare = [];
  }
  if (
    aLinesDisplay.length !== aLinesCompare.length ||
    bLinesDisplay.length !== bLinesCompare.length
  ) {
    // Different lengths break the one-to-one mapping between comparison and display lines.
    return diffLinesUnified(aLinesDisplay, bLinesDisplay, options);
  }
  const diffs = compareLines(aLinesCompare, bLinesCompare, false);

  let aIndex = 0;
  let bIndex = 0;
  for (const diff of diffs) {
    switch (diff[0]) {
      case DIFF_DELETE:
        diff[1] = aLinesDisplay[aIndex];
        aIndex += 1;
        break;
      case DIFF_INSERT:
        diff[1] = bLinesDisplay[bIndex];
        bIndex += 1;
        break;
      default:
        diff[1] = bLinesDisplay[bIndex];
        aIndex += 1;
        bIndex += 1;
    }
  }
  return printDiffLines(diffs, normalizeDiffOptions(options));
};

const rawPart = (op, value) => ({__proto__: Diff.prototype, 0: op, 1: value});
const deletion = rawPart(DIFF_DELETE, '');
const diffLinesRaw = (aLines, bLines) => compareLines(aLines, bLines, false, true);

// Only raw results expose Diff instances. Renderers use the indexed fields.
function compareLines(aLines, bLines, mapped, raw = false) {
  const pair = raw ? rawPart : (op, value) => [op, value];
  const aLength = aLines.length;
  const bLength = bLines.length;
  const isCommon = (aIndex, bIndex) => aLines[aIndex] === bLines[bIndex];
  const diffs = [];
  let aIndex = 0;
  let bIndex = 0;
  const foundSubsequence = (nCommon, aCommon, bCommon) => {
    for (; aIndex !== aCommon; aIndex += 1) {
      diffs.push(pair(DIFF_DELETE, aLines[aIndex]));
    }
    for (; bIndex !== bCommon; bIndex += 1) {
      diffs.push(pair(DIFF_INSERT, bLines[bIndex]));
    }
    for (; nCommon !== 0; nCommon -= 1, aIndex += 1, bIndex += 1) {
      diffs.push(pair(DIFF_EQUAL, bLines[bIndex]));
    }
  };
  if (!nativeCompare(aLines, bLines, foundSubsequence, mapped))
    diff(aLength, bLength, isCommon, foundSubsequence);

  let next = diffs.length;
  if (raw && !next) {
    const size = aLength + bLength;
    const parts = size >= 64 && cloneParts?.(deletion, size);
    if (parts) {
      for (let i = 0; i < aLength; i++) parts[i][1] = aLines[i];
      for (let i = 0; i < bLength; i++) {
        const part = parts[aLength + i];
        part[0] = DIFF_INSERT;
        part[1] = bLines[i];
      }
      return parts;
    }
    diffs.length = size;
  }
  for (; aIndex !== aLength; aIndex += 1) {
    diffs[next++] = pair(DIFF_DELETE, aLines[aIndex]);
  }
  for (; bIndex !== bLength; bIndex += 1) {
    diffs[next++] = pair(DIFF_INSERT, bLines[bIndex]);
  }
  return diffs;
}

module.exports = {printAnnotation, printDiffLines, diffLinesUnified, diffLinesUnified2, diffLinesRaw, diffRecords};
