'use strict';
const assert = require('node:assert/strict');
const {cpus} = require('node:os');
const {performance} = require('node:perf_hooks');
// Optional path to an installed previous release for direct A/B measurements.
const args = process.argv.slice(2);
const all = args.includes('--all');
const previous = args.find(arg => arg !== '--all');
const jest = require(previous || 'jest-diff');
const port = require('.');
const sequences = require('@jest/diff-sequences').default;
const native = require('./native.node');

function elapsed(run, count) {
  const start = performance.now();
  for (let i = 0; i < count; i++) run();
  return performance.now() - start;
}

// Each implementation needs its own batch size to time short calls reliably.
function prepare(run) {
  let count = 1;
  while (elapsed(run, count) < 12) count *= 2;
  const samples = [];
  return {
    sample() { samples.push(elapsed(run, count) / count); },
    median() { return median(samples); },
  };
}

function median(samples) {
  return samples.sort((a, b) => a - b)[Math.floor(samples.length / 2)];
}

console.log(process.version, process.platform, process.arch, cpus()[0].model,
  previous ? 'jest-diff-rs ' + require(previous + '/package.json').version : 'jest-diff ' + require('jest-diff/package.json').version);
console.log('Median ms/call across 9 alternating batches. Speedup = baseline / port.');
console.log('| Workload | Baseline | Port | Speedup |');
console.log('|---|---:|---:|---:|');
function compare(label, baseline, candidate) {
  const js = prepare(baseline);
  const rs = prepare(candidate);
  for (let i = 0; i < 9; i++) {
    for (const task of i % 2 ? [rs, js] : [js, rs]) task.sample();
  }
  report(label, js.median(), rs.median());
}

function report(label, a, b) {
  console.log(`| ${label} | ${a.toFixed(5)} | ${b.toFixed(5)} | ${(a / b).toFixed(2)}× |`);
}

function api(label, method, ...args) {
  const js = () => jest[method](...args);
  const rs = () => port[method](...args);
  // Raw diffs use separate Diff constructors in the two packages.
  assert.equal(JSON.stringify(rs()), JSON.stringify(js()), label);
  compare(method + ' · ' + label, js, rs);
}

api('short assertion', 'diffStringsUnified', 'Expected 200 OK', 'Expected 404 Not Found');
const text = 'const value = getValue();\n'.repeat(2000);
api('104k chars, one edit', 'diffStringsRaw', text + 'a' + text, text + 'b' + text, true);
api('1,500 disjoint chars', 'diffStringsRaw', 'a'.repeat(1500), 'b'.repeat(1500), false);

const users = Array.from({length: 500}, (_, id) => ({id, active: true, name: 'User ' + id}));
api('500 objects, 5 toggles', 'diff', users,
  users.map(u => u.id % 100 ? u : {...u, active: false}), {expand: false});

const rows = Array.from({length: 10000}, (_, i) => `<li data-id="${i}">pending</li>`);
const changed = (lines, step) => lines.map((s, i) => i % step ? s : s.replace('pending', 'done'));
api('10k lines, 1% changed', 'diffLinesUnified', rows, changed(rows, 100), {expand: false});
const subset = rows.slice(0, 3000);
api('3k lines, 1 in 3 changed', 'diffLinesUnified', subset, changed(subset, 3), {expand: false});

// Precomputed IDs exclude line interning and formatting from the timing.
const a = Uint32Array.from(subset, (_, i) => i);
const b = a.map(i => i % 3 ? i : i + a.length);
const baselineNative = previous && require(previous + '/native.node');
function core(label, a, b) {
  const isCommon = (i, j) => a[i] === b[j];
  function jsRanges() {
    const result = [];
    sequences(a.length, b.length, isCommon, (n, i, j) => result.push(n, i, j));
    return result;
  }
  const rsRanges = () => native.ranges(a, b);
  const baseline = previous ? () => baselineNative.ranges(a, b) : jsRanges;
  const expected = jsRanges();
  assert.deepEqual(Array.from(rsRanges()), expected);
  if (previous) assert.deepEqual(Array.from(baseline()), expected);
  compare('Core only · ' + label, baseline, rsRanges);
}
core('3k IDs, 1 in 3 changed', a, b);

const source = require('node:fs').readFileSync(require.resolve('jest-diff'), 'utf8');
api('Jest source, identifier rename', 'diffStringsRaw', source,
  source.replaceAll('aIndex', 'leftIndex'), true);

// Repeated tokens allow several alignments for the same edit.
const repeated = Array.from({length: 1200}, (_, i) => 'status ' + (i % 7));
api('1,200 repeated lines, overlapping edits', 'diffLinesUnified', repeated,
  repeated.map((s, i) => i % 5 ? s : repeated[(i + 1) % 7]), {expand: false});

// Each implementation needs its own cursor because batch sizes can differ.
function rotating(label, method, cases) {
  for (const args of cases) assert.equal(port[method](...args), jest[method](...args));
  function run(api) {
    let i = 0;
    return () => api[method](...cases[i++ % cases.length]);
  }
  compare(label, run(jest), run(port));
}
rotating('Rotating edits · independent records', 'diff',
  Array.from({length: 16}, (_, offset) => [users, users.map(u =>
    ({...u, active: u.id % 100 !== offset})), {expand: false}]));
rotating('Rotating edits · 3k lines', 'diffLinesUnified',
  Array.from({length: 16}, (_, offset) => [subset, subset.map((s, i) =>
    i % 50 === offset ? s + ' changed' : s), {expand: false}]));

// Both timings include shallow copies. The port can still reuse context by line content.
if (all || process.env.FRESH_LINES) {
  function fresh(label, a, b) {
    const run = impl => () => impl.diffLinesUnified(a.slice(), b.slice(), {expand:false});
    const baseline = run(jest), candidate = run(port);
    assert.equal(candidate(), baseline());
    compare('Fresh arrays · ' + label, baseline, candidate);
  }
  fresh('10k sparse', rows, changed(rows, 100));
  fresh('3k dense', subset, changed(subset, 3));
  fresh('1,200 overlapping', repeated, repeated.map((s,i) => i % 5 ? s : repeated[(i+1)%7]));
  fresh('3k sparse', subset, subset.map((s,i) => i % 50 === 0 ? s + ' changed' : s));
}

// Eight prefixes repeat with the same edits, so cached alignments can still apply.
if (all || process.env.CHANGING_INPUTS) {
  const offsets = Array.from({length: 8}, (_, i) => String(i));
  for (const [label, left, right] of [
    ['104k characters', text + 'a' + text, text + 'b' + text],
    ['identifier rename', source, source.replaceAll('aIndex', 'leftIndex')],
  ]) {
    const cases = offsets.map(id => [id + left, id + right, true]);
    for (const args of cases) {
      assert.equal(JSON.stringify(port.diffStringsRaw(...args)), JSON.stringify(jest.diffStringsRaw(...args)));
    }
    function run(api) {
      let index = 0;
      return () => api.diffStringsRaw(...cases[index++ % cases.length]);
    }
    compare('Changing inputs · ' + label, run(jest), run(port));
  }
  rotating('Changing inputs · 3k sparse', 'diffLinesUnified', offsets.map(id => {
    const left = subset.map(line => id + line);
    return [left, changed(left, 50), {expand: false}];
  }));
}

// Per-call timing excludes input generation and output checks for each new pair.
function uniqueLines() {
  const samples = [[], []];
  const implementations = [jest, port];
  let id = 0;
  for (let batch = -1; batch < 9; batch++) {
    const totals = [0, 0];
    const order = batch % 2 ? [1, 0] : [0, 1];
    for (let i = 0; i < 10; i++) {
      const prefix = String(id++) + ' ';
      const left = rows.map(line => prefix + line);
      const right = changed(left, 100);
      const outputs = [];
      for (const index of order) {
        const impl = implementations[index];
        const start = performance.now();
        const output = impl.diffLinesUnified(left, right, {expand: false});
        totals[index] += performance.now() - start;
        outputs[index] = output;
      }
      assert.equal(outputs[0], outputs[1]);
    }
    if (batch >= 0) totals.forEach((ms, i) => samples[i].push(ms / 10));
  }
  report('Unique content · 10k lines, 1% changed', median(samples[0]), median(samples[1]));
}

if (all) {
  // Preserve the exact alignment while making replacement IDs share low bits.
  core('3k IDs, offset 8192', a, a.map(i => i % 3 ? i : i + 8192));
  const reused = b.slice();
  reused[0] = a[2];
  core('3k IDs, one reused token', a, reused);

  const lines = source.split('\n');
  const first = lines.indexOf('class ChangeBuffer {');
  const second = lines.indexOf('class CommonBuffer {');
  const end = lines.findIndex(line => line.startsWith('const getAlignedDiffs ='));
  assert(first >= 0 && first < second && second < end);
  const moved = lines.slice(0, first).concat(lines.slice(second, end),
    lines.slice(first, second), lines.slice(end));
  api('Jest source, reordered classes', 'diffLinesUnified', lines, moved, {expand: false});
  uniqueLines();
}
