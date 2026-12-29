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
const {diffRecords, diffLinesRaw, diffLinesUnified, diffLinesUnified2} = require('./diffLines');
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

// Generate a string that will highlight the difference between two values
// with green and red. (similar to how github does code diffing)

function diff(a, b, options) {
  if (Object.is(a, b)) {
    return getCommonMessage(NO_DIFF_MESSAGE, options);
  }
  const aType = getType(a);
  let expectedType = aType;
  let omitDifference = false;
  if (aType === 'object' && typeof a.asymmetricMatch === 'function') {
    if (a.$$typeof !== jestSymbol.for('jest.asymmetricMatcher')) {
      // Do not know expected type of user-defined asymmetric matcher.
      return null;
    }
    if (typeof a.getExpectedType !== 'function') {
      // For example, expect.anything() matches either null or undefined
      return null;
    }
    expectedType = a.getExpectedType();
    // Primitive types boolean and number omit difference below.
    // For example, omit difference for expect.stringMatching(regexp)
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
      return compareObjects(sortMap(a), sortMap(b), options);
    case 'set':
      return compareObjects(sortSet(a), sortSet(b), options);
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
function sortMap(map) {
  return new Map([...map].sort());
}
function sortSet(set) {
  return new Set([...set].sort());
}
function compareObjects(a, b, options) {
  let difference;
  let hasThrown = false;
  try {
    const formatOptions = getFormatOptions(FORMAT_OPTIONS, options);
    difference = getObjectsDifference(a, b, formatOptions, options);
  } catch {
    hasThrown = true;
  }
  const noDiffMessage = getCommonMessage(NO_DIFF_MESSAGE, options);
  // If the comparison yields no results, compare again but this time
  // without calling `toJSON`. It's also possible that toJSON might throw.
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
