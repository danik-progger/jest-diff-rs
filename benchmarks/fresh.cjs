'use strict';

const assert = require('node:assert/strict');
const compact = {expand: false};
const list = (length, fn) => Array.from({length}, (_, i) => fn(i));
const rows = (id, n) => list(n, i => `event ${id}/${i} pending`);

const cases = {
  'Short assertion': id => ['diffStringsUnified', `user ${id} active`, `user ${id} inactive`],
  'Unicode and emoji': id => {
    const a = `東京 🧑🏽‍💻 ${id} café 🌍\n`.repeat(80);
    return ['diffStringsUnified', a, a.replaceAll('🌍', '🌎'), compact];
  },
  'Long string, middle insertion': id => {
    const half = `trace-${id} `.repeat(4000);
    return ['diffStringsRaw', half + half, half + 'inserted' + half, true];
  },
  'Repeated text, shifted': id => {
    const text = `ab${id} `.repeat(300);
    return ['diffStringsRaw', text, text.slice(3) + text.slice(0, 3), false];
  },
  'Small file, 30 lines': id => {
    const a = rows(id, 30);
    return ['diffLinesUnified', a, a.map((s, i) => (i === 15 ? 'failed ' + id : s)), compact];
  },
  '2k lines, 20 insertions': id => {
    const a = rows(id, 2000);
    return [
      'diffLinesUnified',
      a,
      a.flatMap((line, i) => (i % 100 ? [line] : [line, 'new ' + id])),
      compact,
    ];
  },
  '2k lines, 100 deletions': id => {
    const a = rows(id, 2000);
    return ['diffLinesUnified', a, a.slice(0, 950).concat(a.slice(1050)), compact];
  },
  '1k lines, moved block': id => {
    const a = rows(id, 1000);
    const b = a.slice();
    b.splice(700, 0, ...b.splice(100, 150));
    return ['diffLinesUnified', a, b, compact];
  },
  '1k lines, ambiguous duplicates': id => {
    const a = list(1000, i => `${id} status ${i % 5}`);
    return ['diffLinesUnified', a, a.map((s, i) => (i % 10 ? s : a[i + 1])), compact];
  },
  '2k lines, control characters': id => {
    const a = rows(id, 2000).map(s => s + '\x01');
    return ['diffLinesUnified', a, a.map((s, i) => (i % 100 ? s : s + '\x02')), compact];
  },
  '5k lines, expanded output': id => {
    const a = rows(id, 5000);
    return ['diffLinesUnified', a, a.map((s, i) => (i % 100 ? s : s + '!')), {expand: true}];
  },
  '5k lines, compact output': id => {
    const a = rows(id, 5000);
    return ['diffLinesUnified', a, a.map((s, i) => (i % 100 ? s : s + '!')), compact];
  },
  '500 lines, all replaced': id => {
    const a = rows(id, 500);
    return ['diffLinesRaw', a, a.map(line => 'new ' + line)];
  },
  '200 nested records': id => {
    const a = list(200, i => ({id: id + i, meta: {tags: ['a', 'b'], score: i}}));
    const b = a.map((row, i) => (i % 50 ? row : {...row, meta: {...row.meta, score: -1}}));
    return ['diff', a, b, compact];
  },
  'Map with 300 entries': id => {
    const a = new Map(list(300, i => [i, id + i]));
    return ['diff', a, new Map(a).set(45, -1), compact];
  },
  'Set with 300 entries': id => {
    const a = new Set(rows(id, 300));
    return ['diff', a, new Set(a).add('extra ' + id), compact];
  },
};

function input(name, i) {
  return cases[name](100000 + i);
}

module.exports = {names: Object.keys(cases), input};

if (require.main === module) {
  const apis = [require('jest-diff'), require('..')];
  const results = [];
  for (const name of Object.keys(cases)) {
    for (let batch = 0; batch < 10; batch++) {
      const times = [0, 0];
      for (let i = 0; i < 10; i++) {
        const outputs = [];
        // Separate copies prevent V8 string flattening in one implementation from helping the other.
        for (const k of i % 2 ? [1, 0] : [0, 1]) {
          const [method, ...args] = input(name, batch * 10 + i);
          const start = process.hrtime.bigint();
          outputs[k] = apis[k][method](...args);
          times[k] += Number(process.hrtime.bigint() - start);
        }
        assert.deepEqual(
          JSON.parse(JSON.stringify(outputs[0])),
          JSON.parse(JSON.stringify(outputs[1])),
          name,
        );
      }
      if (batch) results.push({name, batch, jestUs: times[0] / 10000, portUs: times[1] / 10000});
    }
  }
  console.log(JSON.stringify(results));
}
