'use strict';

const {createChecks} = require('./tests/helpers.cjs');
const compatibility = require('./tests/compatibility.test.cjs');
const strings = require('./tests/strings.test.cjs');
const lines = require('./tests/lines.test.cjs');
const moves = require('./tests/moves.test.cjs');
const duplicates = require('./tests/duplicates.test.cjs');
const records = require('./tests/records.test.cjs');
const cache = require('./tests/cache.test.cjs');

// Pin each group's original inputs so earlier tests can change independently.
const seeds = new Map([
  [compatibility.publicApi, 0x5eed],
  [compatibility.mixedInputs, 0x9dc67a8e],
  [strings.unicode, 0x0867df12],
  [lines.nativeRanges, 0xc0223485],
  [lines.compactDiffs, 0x2315939f],
  [records.replacements, 0x43eb6b1f],
  [cache.lineMutations, 0xba67be8f],
]);

async function run() {
  let count = 0;
  for (const suite of [compatibility, strings, lines, moves, duplicates, records, cache]) {
    for (const test of Object.values(suite)) {
      const checks = createChecks(seeds.get(test));
      await test(checks);
      count += checks.count;
    }
  }
  console.log('Passed ' + count + ' differential checks and CommonJS/ESM export checks.');
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
