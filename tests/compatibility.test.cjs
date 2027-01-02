'use strict';

const assert = require('node:assert/strict');
const jest = require('jest-diff');
const port = require('..');
const {options, call, words} = require('./helpers.cjs');

function checkExports(reference, actual) {
  assert.deepEqual(Object.keys(actual), Object.keys(reference));
  for (const key of Object.keys(reference)) {
    const descriptor = api => {
      const {enumerable, configurable, writable, get, set} = Object.getOwnPropertyDescriptor(
        api,
        key,
      );
      return {enumerable, configurable, writable, getter: typeof get, setter: typeof set};
    };
    assert.deepEqual(descriptor(actual), descriptor(reference), key);
    if (typeof reference[key] === 'function') {
      assert.equal(actual[key].length, reference[key].length, key);
    } else {
      assert.equal(actual[key], reference[key], key);
    }
  }
  assert.deepEqual({...new actual.Diff(1, 'x')}, {...new reference.Diff(1, 'x')});
}

function publicApi({check, random}) {
  checkExports(jest, port);

  function compare(a, b, opts) {
    const left = a.split('\n');
    const right = b.split('\n');
    check('diff', a, b, opts);
    check('diffStringsRaw', a, b, false);
    check('diffStringsRaw', a, b, true);
    check('diffStringsUnified', a, b, opts);
    check('diffLinesRaw', left, right);
    check('diffLinesUnified', left, right, opts);
    check(
      'diffLinesUnified2',
      left,
      right,
      left.map(s => s.trim()),
      right.map(s => s.trim()),
      opts,
    );
  }

  const cycle = {x: 1};
  cycle.self = cycle;
  for (const opts of options) {
    for (const [a, b] of [
      ['', ''],
      ['', 'x'],
      ['a\r\nb\t\n', 'a\nb \n'],
      ['x\n   a\n\nb\n', 'x\n a\n\ny\n'],
      ['\ud800a\udc00', '\udfff😀\ud800'],
      ['\0\x1b[31mred\x1b[0m', '\x1b[32mgreen'],
      ['é💡', 'e\u0301💻'],
      ['abc\n'.repeat(400) + 'x', 'abc\n'.repeat(400) + 'y'],
    ])
      compare(a, b, opts);
    for (const [a, b] of [
      [true, false],
      [0, -0],
      [NaN, NaN],
      [1n, 2n],
      [null, undefined],
      [Symbol('x'), Symbol('y')],
      [/abc/i, /abc/g],
      [new Date(1), new Date(2)],
      [new Map([[1, 2]]), new Map([[2, 1]])],
      [new Set([2, 1]), new Set([1, 3])],
      [new Uint8Array([0]), new Uint8Array([255])],
      [cycle, {x: 2}],
      [
        {b: 1, a: [2, 3]},
        {a: [3, 2], b: 2},
      ],
      [
        {
          toJSON() {
            throw Error('fail');
          },
        },
        {},
      ],
      [{asymmetricMatch() {}}, 1],
      [
        {
          $$typeof: Symbol.for('jest.asymmetricMatcher'),
          asymmetricMatch() {},
          getExpectedType: () => 'string',
        },
        'x',
      ],
    ])
      check('diff', a, b, opts);
  }

  check('diffLinesUnified2', ['a'], ['b'], [], [], {});
  check('diffStringsRaw', null, 'b', false);
  check('diffLinesRaw', undefined, []);
  check('diffLinesUnified', ['a'], ['b'], {aColor: 3});
  check('diffStringsUnified', 'a', 'b', null);
  for (const value of [null, undefined, 42, {}, '']) {
    check('diffStringsUnified', value, 'text');
    check('diffStringsUnified', 'text', value);
  }

  // Tied alignments must follow Jest's edit order in both input directions.
  const words = [''];
  for (let i = 0; i < 127; i++) words.push(words[i] + 'a', words[i] + 'b');
  for (const a of words) {
    for (const b of words) check('diffStringsRaw', a, b, false);
  }

  const alphabet = ['a', 'b', 'a', ' ', '\n', '\n', '\r', '😀', '界', '\ud800', '\udfff', '\0'];
  const sample = () =>
    Array.from({length: random(90)}, () => alphabet[random(alphabet.length)]).join('');
  for (let i = 0; i < 2000; i++) {
    const a = sample();
    const b = sample();
    compare(a, b, options[i % options.length]);
    check('diffLinesRaw', Array.from(a), Array.from(b));
  }
}

function collections({check}) {
  const keys = [1, 10, 1.23, 1e-7, -1, -10, 0, NaN, Infinity, -Infinity];
  const a = new Map(keys.map((key, i) => [key, i]));
  const b = new Set(['1', 1, '10', 'a => b', 'c', 'é', '🙂']);
  for (const opts of [...options, {expand: false}]) {
    for (const key of keys) check('diff', a, new Map(a).set(key, -0), opts);
    check('diff', a, new Map(a).set(1, 2).set(0, 3), opts);
    check('diff', a, new Map(a).set(1, {nested: true}), opts);
    check('diff', a, new Map(a), opts);
    check('diff', b, new Set(b).add('first'), opts);
    check('diff', new Set(b).add('last'), b, opts);
    check('diff', new Set(), b, opts);
    check('diff', b, new Set(b).add('x\n"\\'), opts);
    check('diff', b, new Set(b).add('\x01'), opts);
  }
}

function indexedReads() {
  // Reading an indexed getter while interning would change Jest's observable behavior.
  function accesses(api) {
    const reads = [];
    const a = ['x', 'b', 'c'];
    Object.defineProperty(a, 1, {
      get() {
        reads.push(1);
        return 'b';
      },
    });
    return [call(api, 'diffLinesRaw', [a, ['y', 'b', 'd']]), reads];
  }
  assert.deepEqual(accesses(port), accesses(jest));
}

function mixedInputs({check, random}) {
  for (let i = 0; i < 200; i++) {
    const rows = Array.from({length: 1 + random(30)}, (_, j) => ({
      id: j,
      text: 'élève ' + random(8),
      on: random(2) === 0,
      odd: [null, undefined, -0, NaN, Infinity][random(5)],
    }));
    check(
      'diff',
      rows,
      rows.map(r => (random(3) ? r : {...r, on: !r.on})),
      options[i % options.length],
    );
    const a = Array.from({length: 64 + random(110)}, () => String(random(15)));
    const b = a.map(x => (random(4) ? x : 'changed' + x));
    check('diffLinesUnified', a, b, options[i % options.length]);
    check('diffLinesUnified', a, b.reverse(), options[i % options.length]);
    check('diffStringsRaw', a.join(''), b.join(''), false);
  }
  for (const value of [
    {
      toJSON() {
        return 'ok';
      },
    },
    {a: 'a\nb'},
    {x: '"\\'},
    {constructor: 5},
    {a: [1]},
    {x: 5n},
    {[Symbol('tag')]: true},
    {
      get x() {
        return 7;
      },
    },
    Object.create(null),
  ]) {
    check('diff', [value], [{x: 2}]);
  }
}

async function esm() {
  const [reference, actual] = await Promise.all([import('jest-diff'), import('jest-diff-rs')]);
  checkExports(reference, actual);
  assert.equal(actual.diffStringsUnified('x', 'y'), reference.diffStringsUnified('x', 'y'));
}

module.exports = {publicApi, collections, indexedReads, mixedInputs, esm};
