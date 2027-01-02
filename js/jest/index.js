'use strict';
/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

const jestSymbol = globalThis['jest-symbol-do-not-touch'] || globalThis.Symbol;
const chalk = require('chalk');
const {getType} = require('@jest/get-type');
const {format: prettyFormat, plugins: prettyFormatPlugins} = require('pretty-format');
const {DIFF_DELETE, DIFF_EQUAL, DIFF_INSERT, Diff} = require('./cleanupSemantic');
const {NO_DIFF_MESSAGE, SIMILAR_MESSAGE} = require('./constants');
const {collectionDiff, compactCollection, sortMap} = require('../collections.cjs');
const {
  printAnnotation, printDiffLines, diffRecords, diffLinesRaw, diffLinesUnified, diffLinesUnified2,
} = require('./diffLines');
const {createPatchMark} = require('./joinAlignedDiffs');
const {escapeControlCharacters} = require('./escapeControlCharacters');
const {normalizeDiffOptions} = require('./normalizeDiffOptions');
const {diffStringsRaw, diffStringsUnified} = require('./printDiffs');
const getCommonMessage = (message, options) => {
  const {commonColor} = normalizeDiffOptions(options);
  return commonColor(message);
};
const {AsymmetricMatcher, DOMCollection, DOMElement, Immutable, ReactElement, ReactTestComponent} =
  prettyFormatPlugins;
const PLUGINS = [
  ReactTestComponent,
  ReactElement,
  DOMElement,
  DOMCollection,
  Immutable,
  AsymmetricMatcher,
];
const FORMAT_OPTIONS = {
  plugins: PLUGINS,
};
const FALLBACK_FORMAT_OPTIONS = {
  callToJSON: false,
  maxDepth: 10,
  plugins: PLUGINS,
};

// Cache only the patch coordinates and color level, never collection entries.
let heading;


function diff(a, b, options) {
  if (Object.is(a, b)) {
    return getCommonMessage(NO_DIFF_MESSAGE, options);
  }
  const aType = getType(a);
  let expectedType = aType;
  let omitDifference = false;
  if (aType === 'object' && typeof a.asymmetricMatch === 'function') {
    if (a.$$typeof !== jestSymbol.for('jest.asymmetricMatcher')) {
      // Custom matchers may accept more than one type.
      return null;
    }
    if (typeof a.getExpectedType !== 'function') {
      // expect.anything() accepts every type except null and undefined.
      return null;
    }
    expectedType = a.getExpectedType();
    // A pattern such as expect.stringMatching(/abc/) has no literal expected string.
    omitDifference = expectedType === 'string';
  }
  if (expectedType !== getType(b)) {
    return (
      '  Comparing two different types of values.' +
      ` Expected ${chalk.green(expectedType)} but ` +
      `received ${chalk.red(getType(b))}.`
    );
  }
  if (omitDifference) {
    return null;
  }
  switch (aType) {
    case 'string':
      return diffLinesUnified(
        escapeControlCharacters(a).split('\n'),
        escapeControlCharacters(b).split('\n'),
        options,
      );
    case 'boolean':
    case 'number':
      return comparePrimitive(a, b, options);
    case 'map':
    case 'set': {
      const entries = compactCollection(a, b, options, aType === 'map' ? Map : Set);
      if (entries) {
        const {body, start, tail} = entries;
        const defaults = normalizeDiffOptions();
        const level = defaults.changeColor.level;
        const left = a.size + 2 - tail, right = b.size + 2 - tail;
        if (!heading || heading.level !== level || heading.start !== start ||
            heading.left !== left || heading.right !== right || heading.tail !== tail) {
          const header = printAnnotation(defaults);
          const text = start || tail
            ? header + createPatchMark(start, left, start, right, defaults)
            : header.slice(0, -1);
          heading = {text, start, left, right, level, tail};
        }
        return heading.text + body;
      }
      const sort = aType === 'map' ? sortMap : sortSet;
      return compareObjects(sort(a), sort(b), options, true);
    }
    default:
      return compareObjects(a, b, options);
  }
}
function comparePrimitive(a, b, options) {
  const aFormat = prettyFormat(a, FORMAT_OPTIONS);
  const bFormat = prettyFormat(b, FORMAT_OPTIONS);
  return aFormat === bFormat
    ? getCommonMessage(NO_DIFF_MESSAGE, options)
    : diffLinesUnified(aFormat.split('\n'), bFormat.split('\n'), options);
}
function sortSet(set) {
  return new Set([...set].sort());
}
function compareObjects(a, b, options, collection = false) {
  let difference;
  let hasThrown = false;
  try {
    const formatOptions = getFormatOptions(FORMAT_OPTIONS, options);
    if (collection) {
      const entries = collectionDiff(a, b);
      if (entries) difference = printDiffLines(entries, normalizeDiffOptions(options));
    }
    if (difference === undefined) difference = getObjectsDifference(a, b, formatOptions, options);
  } catch {
    hasThrown = true;
  }
  const noDiffMessage = getCommonMessage(NO_DIFF_MESSAGE, options);
  // Retry without toJSON if it throws or hides the difference.
  if (difference === undefined || difference === noDiffMessage) {
    const formatOptions = getFormatOptions(FALLBACK_FORMAT_OPTIONS, options);
    difference = getObjectsDifference(a, b, formatOptions, options);
    if (difference !== noDiffMessage && !hasThrown) {
      difference = `${getCommonMessage(SIMILAR_MESSAGE, options)}\n\n${difference}`;
    }
  }
  return difference;
}
function getFormatOptions(formatOptions, options) {
  const {compareKeys} = normalizeDiffOptions(options);
  return {
    ...formatOptions,
    compareKeys,
  };
}
function getObjectsDifference(a, b, formatOptions, options) {
  if (!formatOptions.compareKeys && formatOptions.callToJSON !== false) {
    const result = diffRecords(a, b, options);
    if (result === null) return getCommonMessage(NO_DIFF_MESSAGE, options);
    if (result !== undefined) return result;
  }
  const formatOptionsZeroIndent = {
    ...formatOptions,
    indent: 0,
  };
  const aCompare = prettyFormat(a, formatOptionsZeroIndent);
  const bCompare = prettyFormat(b, formatOptionsZeroIndent);
  if (aCompare === bCompare) {
    return getCommonMessage(NO_DIFF_MESSAGE, options);
  } else {
    const aDisplay = prettyFormat(a, formatOptions);
    const bDisplay = prettyFormat(b, formatOptions);
    return diffLinesUnified2(
      aDisplay.split('\n'),
      bDisplay.split('\n'),
      aCompare.split('\n'),
      bCompare.split('\n'),
      options,
    );
  }
}

Object.defineProperty(exports, '__esModule', {value: true});
for (const [key, value] of Object.entries({
  DIFF_DELETE,
  DIFF_EQUAL,
  DIFF_INSERT,
  Diff,
  diff,
  diffLinesRaw,
  diffLinesUnified,
  diffLinesUnified2,
  diffStringsRaw,
  diffStringsUnified,
})) {
  if (key === "diff") exports.diff = diff;
  else Object.defineProperty(exports, key, {enumerable: true, get: () => value});
}
