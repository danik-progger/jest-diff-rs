'use strict';
/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

const diffSequences = require('@jest/diff-sequences').default;
const {DIFF_DELETE, DIFF_EQUAL, DIFF_INSERT, Diff} = require('./cleanupSemantic');
const nativeCompare = require('../strings/compare.cjs');
// A literal allocates both indexed properties together and keeps Jest's public prototype.
const stringPart = (op, text) => ({__proto__: Diff.prototype, 0: op, 1: text});
const diffStrings = (a, b) => {
  const isCommon = (aIndex, bIndex) => a[aIndex] === b[bIndex];
  let aIndex = 0;
  let bIndex = 0;
  const diffs = [];
  const foundSubsequence = (nCommon, aCommon, bCommon) => {
    if (aIndex !== aCommon) {
      diffs.push(stringPart(DIFF_DELETE, a.slice(aIndex, aCommon)));
    }
    if (bIndex !== bCommon) {
      diffs.push(stringPart(DIFF_INSERT, b.slice(bIndex, bCommon)));
    }
    aIndex = aCommon + nCommon; // number of characters compared in a
    bIndex = bCommon + nCommon; // number of characters compared in b
    diffs.push(stringPart(DIFF_EQUAL, b.slice(bCommon, bIndex)));
  };
  if (!nativeCompare(a, b, foundSubsequence))
    diffSequences(a.length, b.length, isCommon, foundSubsequence);

  if (aIndex !== a.length) {
    diffs.push(stringPart(DIFF_DELETE, a.slice(aIndex)));
  }
  if (bIndex !== b.length) {
    diffs.push(stringPart(DIFF_INSERT, b.slice(bIndex)));
  }
  return diffs;
};
module.exports = diffStrings;
