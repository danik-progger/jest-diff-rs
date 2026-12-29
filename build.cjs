'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');

const jestVersion = require('jest-diff/package.json').version;
if (jestVersion !== '30.5.2') {
  throw Error('Review js/jest against jest-diff ' + jestVersion + ' before updating the adapter.');
}

execFileSync('cargo', ['build', '--release', '--locked'], {stdio: 'inherit'});
const library =
  {
    win32: 'jest_diff_rs.dll',
    darwin: 'libjest_diff_rs.dylib',
  }[process.platform] ?? 'libjest_diff_rs.so';
const target = process.env.CARGO_TARGET_DIR || 'target';
fs.copyFileSync(path.join(target, 'release', library), 'native.node');

fs.mkdirSync('build', {recursive: true});
// The optional helper uses V8's version-specific ABI. Rust uses Node-API.
const include = path.resolve(process.execPath, '../../include/node');
if (
  process.platform === 'darwin' &&
  process.versions.node.startsWith('25.') &&
  fs.existsSync(path.join(include, 'node.h'))
) {
  execFileSync(
    'clang++',
    [
      '-std=c++20',
      '-O3',
      '-I' + include,
      '-bundle',
      '-undefined',
      'dynamic_lookup',
      'src/shapes.cc',
      '-o',
      'build/shapes-' + process.versions.modules + '.node',
    ],
    {stdio: 'inherit'},
  );
}

const dir = path.dirname(require.resolve('jest-diff'));
for (const file of ['index.d.ts', 'index.mjs']) {
  fs.copyFileSync(path.join(dir, file), path.join('build', file));
}
fs.writeFileSync('build/index.js', "module.exports = require('../js/jest');\n");
