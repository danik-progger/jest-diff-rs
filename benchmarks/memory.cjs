'use strict';

const {resolve} = require('node:path');
const {readFileSync} = require('node:fs');
const {execFileSync} = require('node:child_process');
const assert = require('node:assert/strict');
const args = process.argv.slice(2);
const freshInputs = args[0] === '--fresh';
if (freshInputs) args.shift();
const worker = args[0] === '--worker';
const [workload, impl] = worker ? args.slice(1, 3) : [];
const packages = worker ? args.slice(3) : args;
const roots = packages.length
  ? packages.map((p) => resolve(p))
  : [resolve(__dirname, '../node_modules/jest-diff'), resolve(__dirname, '..')];
assert.ok(roots.length >= 2, 'Pass stock jest-diff followed by one or more builds');
const names = [
  'Short assertion',
  '104k chars',
  '1,500 disjoint chars',
  '500 objects',
  '10k sparse',
  '3k dense',
  'Core 3k',
  'Rename',
  '1,200 overlapping',
  'Rotating records',
  'Rotating lines',
  'Fresh 10k sparse',
  'Fresh 3k dense',
  'Fresh 1,200 overlapping',
  'Fresh 3k sparse',
  'Changing 104k chars',
  'Changing rename',
  'Changing lines',
  'Core offset 8192',
  'Core reused token',
  'Reordered classes',
  'Unique 10k',
  '90 retained sparse variants',
  '20 retained dense variants',
];
const version = (root) => require(root + '/package.json').version;
if (!worker) {
  const results = [];
  for (let run = 1; run <= 3; run++) {
    for (const name of freshInputs ? require('./fresh.cjs').names : names) {
      const checks = [];
      for (let j = 0; j < roots.length; j++) {
        const i = (j + run - 1) % roots.length;
        const result = JSON.parse(
          execFileSync(
            process.execPath,
            [
              '--expose-gc',
              __filename,
              ...(freshInputs ? ['--fresh'] : []),
              '--worker',
              name,
              i,
              ...roots,
            ],
            {
              encoding: 'utf8',
              env: {...process.env, FORCE_COLOR: freshInputs ? process.env.FORCE_COLOR || '0' : '0'},
            },
          ),
        );
        checks.push(result.checksum);
        results.push({run, name, version: version(roots[i]), ...result});
      }
      assert.equal(new Set(checks).size, 1, name);
    }
    console.error('Completed run', run);
  }
  console.log(JSON.stringify(results, null, 2));
} else {
  measure();
}

function fixture(api) {
  if (freshInputs) {
    const {input} = require('./fresh.cjs');
    return (i) => {
      const [method, ...args] = input(workload, i);
      return api[method](...args);
    };
  }
  const options = {expand: false};
  const repeat =
    (method, ...args) =>
    () =>
      api[method](...args);
  const raw = (a, b) => repeat('diffStringsRaw', a, b, true);
  const lines = (a, b) => repeat('diffLinesUnified', a, b, options);
  const fresh = (a, b) => () => api.diffLinesUnified(a.slice(), b.slice(), options);
  const rotate = (n, build) => {
    const calls = Array.from({length: n}, (_, i) => build(i));
    return (i) => calls[i % n]();
  };
  const rows = (n) => Array.from({length: n}, (_, i) => `<li data-id="${i}">pending</li>`);
  const changed = (a, step) => a.map((s, i) => (i % step ? s : s.replace('pending', 'done')));
  const source = () => readFileSync(require.resolve(roots[0]), 'utf8');
  switch (workload) {
    case 'Short assertion':
      return repeat('diffStringsUnified', 'Expected 200 OK', 'Expected 404 Not Found');
    case '104k chars':
    case 'Changing 104k chars': {
      const s = 'const value = getValue();\n'.repeat(2000);
      const pair = (prefix) => raw(prefix + s + 'a' + s, prefix + s + 'b' + s);
      return workload.startsWith('Changing') ? rotate(8, pair) : pair('');
    }
    case '1,500 disjoint chars':
      return repeat('diffStringsRaw', 'a'.repeat(1500), 'b'.repeat(1500), false);
    case '500 objects':
    case 'Rotating records': {
      const a = Array.from({length: 500}, (_, id) => ({id, active: true, name: 'User ' + id}));
      if (workload === '500 objects')
        return repeat(
          'diff',
          a,
          a.map((u) => (u.id % 100 ? u : {...u, active: false})),
          options,
        );
      return rotate(16, (k) =>
        repeat(
          'diff',
          a,
          a.map((u) => ({...u, active: u.id % 100 !== k})),
          options,
        ),
      );
    }
    case 'Core 3k':
    case 'Core offset 8192':
    case 'Core reused token': {
      const a = Uint32Array.from({length: 3000}, (_, i) => i);
      const b = a.map((i) => (i % 3 ? i : i + (workload.endsWith('8192') ? 8192 : 3000)));
      if (workload.endsWith('token')) b[0] = 2;
      if (+impl) {
        const {ranges} = require(roots[impl] + '/native.node');
        return () => ranges(a, b);
      }
      const seq = require(require.resolve('@jest/diff-sequences', {paths: [roots[0]]})).default;
      return () => {
        const runs = [];
        seq(
          a.length,
          b.length,
          (i, j) => a[i] === b[j],
          (n, i, j) => runs.push(n, i, j),
        );
        return runs;
      };
    }
    case 'Rename':
    case 'Changing rename': {
      const a = source(),
        b = a.replaceAll('aIndex', 'leftIndex');
      return workload === 'Rename' ? raw(a, b) : rotate(8, (i) => raw(i + a, i + b));
    }
    case '1,200 overlapping':
    case 'Fresh 1,200 overlapping': {
      const a = Array.from({length: 1200}, (_, i) => 'status ' + (i % 7));
      return (workload.startsWith('Fresh') ? fresh : lines)(
        a,
        a.map((s, i) => (i % 5 ? s : a[(i + 1) % 7])),
      );
    }
    case 'Rotating lines':
    case 'Fresh 3k sparse': {
      const a = rows(3000);
      const edit = (k) => a.map((s, i) => (i % 50 === k ? s + ' changed' : s));
      return workload.startsWith('Fresh')
        ? fresh(a, edit(0))
        : rotate(16, (k) => lines(a, edit(k)));
    }
    case 'Changing lines': {
      const base = rows(3000);
      return rotate(8, (k) => {
        const a = base.map((s) => k + s);
        return lines(a, changed(a, 50));
      });
    }
    case 'Reordered classes': {
      const a = source().split('\n');
      const x = a.indexOf('class ChangeBuffer {'),
        y = a.indexOf('class CommonBuffer {');
      const z = a.findIndex((s) => s.startsWith('const getAlignedDiffs ='));
      assert(x >= 0 && x < y && y < z);
      return lines(a, [...a.slice(0, x), ...a.slice(y, z), ...a.slice(x, y), ...a.slice(z)]);
    }
    case 'Unique 10k': {
      const base = rows(10000);
      return (i) => {
        const a = base.map((s) => i + ' ' + s);
        return api.diffLinesUnified(a, changed(a, 100), options);
      };
    }
    case '90 retained sparse variants': {
      const a = Array.from({length: 32768}, (_, i) => 'line ' + i);
      return rotate(90, (k) => {
        const b = a.slice();
        b[0] = 'new ' + k;
        return lines(a, b);
      });
    }
    case '20 retained dense variants': {
      const a = rows(3000);
      return rotate(20, (k) =>
        lines(
          a,
          a.map((s, i) => (i % 3 ? s : 'new ' + k + ' ' + i)),
        ),
      );
    }
    default: {
      const dense = workload.endsWith('dense'),
        a = rows(dense ? 3000 : 10000);
      return (workload.startsWith('Fresh') ? fresh : lines)(a, changed(a, dense ? 3 : 100));
    }
  }
}

function measure() {
  const api = require(roots[impl]);
  const calls = workload.includes('retained') ? parseInt(workload) : 16;
  const heap = () => {
    global.gc();
    return process.memoryUsage().heapUsed;
  };
  const empty = heap();
  global.inputs = fixture(api);
  const before = heap();
  let checksum = 0;
  for (let i = 0; i < calls; i++) checksum += global.inputs(i).length;
  const peakKiB = process.resourceUsage().maxRSS;
  const immediate = heap();
  // WeakRef targets stay alive until the current turn ends.
  setImmediate(() => {
    const held = heap();
    global.inputs = null;
    setImmediate(() => {
      const released = heap();
      console.log(
        JSON.stringify({calls, checksum, peakKiB, empty, before, immediate, held, released}),
      );
    });
  });
}
