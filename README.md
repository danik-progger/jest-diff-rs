# 🦀 jest-diff-rs

![Jest 30.5.2](https://img.shields.io/badge/Jest-30.5.2-99425B?logo=jest&logoColor=white) ![Rust](https://img.shields.io/badge/Rust-Node--API-24292f?logo=rust) ![Version](https://img.shields.io/badge/version-0.16.0-2563eb) [![License MIT](https://img.shields.io/badge/license-MIT-2e8540)](LICENSE)

A Rust comparison engine for [Jest’s 10 diff exports](https://github.com/jestjs/jest/tree/202dd8a14777c270607c2416bd5034c3c0abc984/packages/jest-diff). Rust finds matching runs. JavaScript handles Jest’s formatting, object serialization and shortcuts for simple edits. This independent project targets Jest 30.5.2.

[⚡ Speed](#benchmarks) · [📊 Memory](MEMORY.md) · [🔬 Algorithm](ALGORITHM.md) · [🧪 Compatibility](#compatibility)

**10,000 lines, 1% changed.** When every call supplied new text, the median speedup was **57.65×** and peak process memory fell from **89.9 to 59.6 MiB**. With the same arrays and reusable formatting, the median was **124.12×**. These are warmed diff calls on an Apple M2. A passing test suite may never request a diff.

## 📦 Build from source

Use Node, npm and stable Rust. The recorded tests ran on macOS arm64 with Node 25.9.0 and Rust 1.100.1. Build on the platform where you plan to use the package.

```sh
git clone https://github.com/danik-progger/jest-diff-rs.git
cd jest-diff-rs
npm ci
npm run build
npm test
npm pack
```

The build verifies the pinned Jest version and copies its ESM wrapper and type declarations. On macOS with Node 25 and matching headers, it also compiles an optional [V8 helper](src/shapes.cc) with `clang++`. Other builds use the JavaScript fallback for these checks.

## 🧩 Use with Jest 30.5.2

Copy the tarball from `npm pack` beside your consuming project's `package.json`. Merge this npm override into that file so Jest resolves the local build.

```json
{
  "overrides": {
    "jest-diff": "file:./jest-diff-rs-0.16.0.tgz"
  }
}
```

Run `npm install`, then `npm ls jest-diff` to verify which package Jest resolves.

## Call the package directly

In the consuming project, run `npm install /path/to/jest-diff-rs-0.16.0.tgz`. The package supports CommonJS and ESM.

```js
const {diffStringsUnified} = require('jest-diff-rs');
console.log(diffStringsUnified('hello world', 'hello Rust'));
```

## Compatibility

The differential suite passed 150,976 checks in each of plain and forced-color modes, including 65,025 direct Rust comparisons, plus getter and module export checks. The five upstream suites passed 161 tests and 67 snapshots. This verifies the tested inputs and environment only.

Randomized groups have independent seeds in [test.cjs](test.cjs). Changing the order or draw count in one group leaves the others reproducible.

The optional upstream harness includes the tests, snapshots and ANSI serializer from [Jest commit 202dd8a](https://github.com/jestjs/jest/tree/202dd8a14777c270607c2416bd5034c3c0abc984/packages/jest-diff/src/__tests__). The native run imports private modules directly. The reference run exposes those helpers from the stock bundle only in the test process. The test files are unchanged. Run from the project root in a POSIX shell.

```sh
cd upstream
npm ci
FORCE_COLOR=1 npm test
NATIVE=1 FORCE_COLOR=1 npm test
```

## 🛠️ Where to make changes

| Task | Start here |
|---|---|
| Update Jest compatibility | [Public exports and object dispatch](js/jest/index.js), [export checks](tests/compatibility.test.cjs) |
| Change string comparison or highlighting | [Matching runs and limits](js/strings/compare.cjs), [single-line output](js/strings/single-line.cjs) |
| Change compact line diffs | [Dispatch](js/lines/compact.cjs), [edit detection](js/lines/edits.cjs), [rendering](js/lines/render.cjs) |
| Change snapshot reuse | [Cache ownership and validation](js/lines/cache.cjs), [mutation tests](tests/cache.test.cjs) |
| Support another record shape | [Record validation and serialization](js/records.cjs), [shape checks](js/shapes.cjs) |
| Change native comparisons | [Node-API bindings](src/bindings.rs), [Myers search](src/myers.rs), [shortcuts](src/shortcuts.rs), [Rust tests](src/tests.rs) |

The modules in `js/jest` adapt [Jest 30.5.2 source](https://github.com/jestjs/jest/tree/202dd8a14777c270607c2416bd5034c3c0abc984/packages/jest-diff/src) to CommonJS. They include Jest’s [MIT notice](LICENSE) and the [Apache license](js/jest/LICENSE-APACHE-2.0) for the semantic cleanup code. When upgrading Jest, compare the matching source modules, review changes to the ten exports and the `Diff` constructor, then update the dependency pin and [build guard](build.cjs) together. Run both upstream configurations and the differential tests before benchmarking.

## 🔬 How comparison works

The [Rust engine](src/myers.rs) uses Jest's bidirectional Myers search and tie-breaking on UTF-16 units or line IDs. If removing tokens unique to either side leaves identical sequences, only one alignment remains. The engine can skip the full search in that case. For large equal-length inputs, a second linear check can prove that no edit can shift a neighboring match. See the [proofs for substitutions and bounded search](ALGORITHM.md). Ambiguous changes can still require quadratic work.

JavaScript can compare replacements at the same line number directly when changed lines occur on only one side. For arrays of flat records, it can use the same indented lines for comparison and display. Getters, custom comparators, serializers and unsupported shapes go through Jest's formatter.

The package loads the V8 helper only when its Node module ABI matches. The helper uses `TypecheckWitness` to compare packed arrays of records with a fresh object containing data properties. JavaScript checks indexed keys and reads each current value. Without the helper or a matching layout, JavaScript checks property descriptors. The plain differential suite also passed with the helper disabled.

For sparse compact diffs the helper checks up to 4,096 visible line references using a 4 KiB stack buffer. Printable ASCII without backslashes needs no escaping. Other text, long lines and larger groups use the JavaScript checks. This avoids running a regular expression over each visible line when V8 holds a string as a concatenation.

## 🗂️ What repeated calls can reuse

**Single lines.** For plain assertions with a common prefix, JavaScript can reuse the expected header and newline check. It keeps up to 256 UTF-16 units per side and may retain the underlying strings. Each call appends the received text.

**Long strings.** Raw and highlighted diffs can share matching runs. To reuse runs across different pairs, each input must keep its length and changed interior. The port checks that the two inputs still share the outer spans. Pure insertions and deletions on changed inputs use the normal search. The cache keeps one alignment of up to 1,024 runs. It can recognize up to 16 verified pairs sharing that alignment, with limits of 262,144 UTF-16 units per pair and 1,048,576 units total. Callers get fresh `Diff` objects.

**Compact line diffs.** The plain renderer keeps the most recently computed snapshot in a weakly referenced workspace for up to eight context lines. A first visit leaves only a marker in a weak map keyed by the received array. If that array returns and needs another render, the map indexes the snapshot for reuse across rotations. It groups up to 32 rendered fragments per block. When consecutive renders have identical expected lines, indexed snapshots share a validated private copy of those lines. Repeated calls to one pair can use the workspace directly.

The map resets when indexing another snapshot would exceed 65,536 line pairs or 4,194,304 UTF-16 units of formatted spans. Larger formatted results can still use the workspace. These limits count characters and lines. Actual heap usage depends on the backing strings and array overhead. Arrays over 65,536 lines bypass reuse.

Each lookup compares all current strings on both sides before reusing spans and change counts. The renderer rebuilds annotations from the current options. On packed arrays, the V8 helper rules out indexed getters before comparison. Otherwise the port checks copies after evaluating indexed getters.

## Benchmarks

```sh
npm run bench -- --all
node benchmarks/memory.cjs
node --expose-gc benchmarks/dense-rotation.cjs .
```

### ⚡ Speed and peak memory

Each speed run checks output parity, warms up both implementations and times nine alternating batches. These results depend on the optional V8 helper and include snapshot and alignment reuse. The table gives the median and range of speedup ratios across three sequential runs on an Apple M2 with Node 25.9.0 and plain output.

All timings use a warmed process. The unique-content case supplies new inputs on every call. Whole-suite performance depends on how often Jest renders a diff. Reordering and repeated tokens can still require quadratic work.

- The first 11 workloads reuse inputs. Two rotate through 16 pairs. The disjoint case repeats one character per side. The core comparison excludes conversion and formatting.
- The four fresh-array cases include the cost of copying both arrays. The strings stay the same, so the port can reuse metadata.
- The three changing-input cases rotate through eight input pairs that can all benefit from reuse after warmup. A shared prefix changes while the edits stay the same. The line benchmark revisits earlier arrays.
- Two additional core cases exercise colliding low bits and one reused token. The reordered source case swaps two classes in Jest’s bundled JavaScript.
- The unique-content case changes the prefix of every line on each call. It checks all outputs, excludes input preparation, and measures nine batches of ten new pairs after ten warmups.

[Raw timings](BENCHMARKS.md) include a separate direct comparison with 0.15.0. To reproduce it, append the path to the installed previous package to the benchmark command.

Peak resident memory (RSS) includes Node, the input fixtures, native code and temporary allocations. Each value is the median of three fresh processes per implementation. The [memory report](MEMORY.md) covers retained heap, two additional stress tests and a repeated rotation. The [raw CSV](benchmarks/memory.csv) includes the previous build for comparison.

| Workload | Speedup | Range | Jest peak MiB | Port peak MiB |
|---|---:|---:|---:|---:|
| diffStringsUnified · short assertion | 116.92× | 112.84–118.90× | 49.7 | 50.6 |
| diffStringsRaw · 104k chars, one edit | 764.51× | 764.28–764.65× | 54.2 | 50.9 |
| diffStringsRaw · 1,500 disjoint chars | 69110.80× | 68937.02–69442.41× | 55.9 | 50.4 |
| diff · 500 objects, 5 toggles | 194.64× | 186.73–196.80× | 84.0 | 53.7 |
| diffLinesUnified · 10k lines, 1% changed | 124.12× | 123.36–128.02× | 86.1 | 52.2 |
| diffLinesUnified · 3k lines, 1 in 3 changed | 1673.66× | 1642.07–1682.61× | 71.0 | 55.0 |
| Core only · 3k IDs, 1 in 3 changed | 3257.66× | 3178.87–3283.70× | 56.2 | 50.8 |
| diffStringsRaw · Jest source, identifier rename | 117.53× | 116.97–126.90× | 55.5 | 50.6 |
| diffLinesUnified · 1,200 repeated lines, overlapping edits | 239.60× | 238.87–240.83× | 60.6 | 50.9 |
| Rotating edits · independent records | 123.22× | 121.09–124.25× | 78.1 | 55.6 |
| Rotating edits · 3k lines | 123.01× | 120.52–127.62× | 61.8 | 55.0 |
| Fresh arrays · 10k sparse | 109.53× | 107.40–113.76× | 89.3 | 54.8 |
| Fresh arrays · 3k dense | 1599.59× | 1568.19–1614.05× | 70.8 | 55.8 |
| Fresh arrays · 1,200 overlapping | 232.56× | 231.61–235.15× | 60.5 | 51.3 |
| Fresh arrays · 3k sparse | 104.88× | 104.75–112.30× | 60.9 | 51.2 |
| Changing inputs · 104k characters | 441.81× | 421.27–449.38× | 55.4 | 52.1 |
| Changing inputs · identifier rename | 115.22× | 114.88–116.79× | 56.0 | 51.6 |
| Changing inputs · 3k sparse | 124.77× | 122.68–129.37× | 62.8 | 55.8 |
| Core only · 3k IDs, offset 8192 | 1383.15× | 1363.31–1386.04× | 56.2 | 50.8 |
| Core only · 3k IDs, one reused token | 1388.36× | 1377.80–1398.11× | 56.2 | 50.7 |
| diffLinesUnified · Jest source, reordered classes | 115.79× | 114.38–117.93× | 61.1 | 51.3 |
| Unique content · 10k lines, 1% changed | 57.65× | 54.03–59.58× | 89.9 | 59.6 |

### 📊 Cache stress tests

| Workload | Jest peak MiB | Port peak MiB | Jest retained MiB | Port retained MiB |
|---|---:|---:|---:|---:|
| 90 sparse variants, 32,768 lines | 256.6 | 98.8 | 0.13 | 0.09 |
| 20 dense variants, 3,000 lines | 71.6 | 61.3 | 0.21 | 0.08 |

These two tests visit each pair once and hold the inputs across garbage collection on the next event-loop turn. Repeatedly rotating through 20 dense variants retained **2.835 MiB** in the port and took **8.63 µs** per diff. Returning to an input can qualify it for longer-lived cache storage.

## 📄 License

[MIT](LICENSE). The adapted semantic cleanup code retains its [Apache 2.0 license](js/jest/LICENSE-APACHE-2.0).
