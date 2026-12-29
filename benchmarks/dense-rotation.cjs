'use strict';

const assert = require('node:assert/strict');
const {resolve} = require('node:path');
const {performance} = require('node:perf_hooks');

assert.ok(global.gc && process.argv[2], 'Run node --expose-gc dense-rotation.cjs <package-dir>');
const root = resolve(process.argv[2]);
const {diffLinesUnified} = require(root);
const expected = Array.from({length: 3000}, (_, i) => `<li data-id="${i}">pending</li>`);
const variants = Array.from({length: 20}, (_, id) =>
  expected.map((line, i) => (i % 3 ? line : 'new ' + id + ' ' + i)),
);

function rotate() {
  let length = 0;
  for (const received of variants) {
    length += diffLinesUnified(expected, received, {expand: false}).length;
  }
  return length;
}

function heapMiB() {
  global.gc();
  return process.memoryUsage().heapUsed / 1048576;
}

const before = heapMiB();
const length = rotate();
for (let i = 0; i < 10; i++) assert.equal(rotate(), length);
const samples = [];
for (let batch = 0; batch < 9; batch++) {
  const start = performance.now();
  for (let i = 0; i < 50; i++) assert.equal(rotate(), length);
  samples.push(performance.now() - start);
}

// Measure after weak references can clear, while the inputs are still reachable.
setImmediate(() => {
  const retainedMiB = heapMiB() - before;
  assert.equal(rotate(), length);
  const version = require(root + '/package.json').version;
  const microsecondsPerCall = samples.sort((a, b) => a - b)[4];
  console.log(JSON.stringify({version, length, microsecondsPerCall, retainedMiB}));
});
