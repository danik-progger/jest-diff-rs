'use strict';

const assert = require('node:assert/strict');
const jest = require('jest-diff');
const port = require('..');
const sequence = require('@jest/diff-sequences').default;

function call(api, name, args) {
  let value;
  try {
    value = api[name](...args);
  } catch (error) {
    return {error: error.name, message: error.message};
  }
  if (!name.endsWith('Raw')) return value;
  return value.map(part => {
    assert.ok(part instanceof api.Diff);
    return {...part};
  });
}

const mark = s => '<' + s + '>';
const options = [
  undefined,
  {expand: false, contextLines: 0, omitAnnotationLines: true},
  {
    expand: false,
    contextLines: 2,
    includeChangeCounts: true,
    aAnnotation: 'old',
    bAnnotation: 'new',
    aIndicator: '<',
    bIndicator: '>',
    commonIndicator: '.',
    emptyFirstOrLastLinePlaceholder: '∅',
    compareKeys: (a, b) => (a < b ? 1 : a > b ? -1 : 0),
    aColor: mark,
    bColor: mark,
    commonColor: mark,
    patchColor: mark,
    changeColor: mark,
    commonLineTrailingSpaceColor: mark,
    changeLineTrailingSpaceColor: mark,
  },
  {expand: false, contextLines: -1, compareKeys: null},
];

const words = [''];
for (let i = 0; i < 127; i++) words.push(words[i] + 'a', words[i] + 'b');

function createChecks(seed) {
  let checks = 0;
  let state = seed;

  function random(n) {
    assert.notEqual(state, undefined, 'Register a seed for this test in test.cjs');
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * n);
  }

  function check(name, ...args) {
    const expected = call(jest, name, args);
    const actual = call(port, name, args);
    checks++;
    try {
      assert.deepEqual(actual, expected);
    } catch (error) {
      console.error({name, args, seed, checks});
      throw error;
    }
  }

  function checkRanges(ranges, a, b) {
    const runs = [];
    sequence(
      a.length,
      b.length,
      (i, j) => a[i] === b[j],
      (...run) => runs.push(...run),
    );
    assert.deepEqual([...ranges(a, b)], runs);
    checks++;
  }

  return {
    check,
    checkRanges,
    random,
    get count() {
      return checks;
    },
  };
}

module.exports = {createChecks, call, options, words};
