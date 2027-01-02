# 🦀 jest-diff-rs

![Jest 30.5.2](https://img.shields.io/badge/Jest-30.5.2-99425B?logo=jest&logoColor=white) ![Rust](https://img.shields.io/badge/Rust-Node--API-24292f?logo=rust) ![Version](https://img.shields.io/badge/version-0.19.0-2563eb) [![License MIT](https://img.shields.io/badge/license-MIT-2e8540)](LICENSE)

A Rust comparison engine for [Jest’s 10 diff exports](https://github.com/jestjs/jest/tree/202dd8a14777c270607c2416bd5034c3c0abc984/packages/jest-diff). Rust finds matching runs. JavaScript handles Jest’s formatting, object serialization and shortcuts for simple edits. This independent project targets Jest 30.5.2.

[⚡ Speed](#benchmarks) · [Earlier speed checks](SPEED-CHECK.md) · [📊 Memory](MEMORY.md) · [🔬 Algorithm](ALGORITHM.md) · [🧪 Compatibility](#compatibility)

**10,000 lines, 1% changed.** With new text on every call, the median speedup was **100.62×** across nine runs on an Apple M2. Seven runs reached 100×. Median peak process memory fell from **89.8 to 61.4 MiB**. With the same arrays and reusable formatting, the median speedup was **137.78×**. These timings cover warmed diff calls. A passing test suite may never request a diff.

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
    "jest-diff": "file:./jest-diff-rs-0.19.0.tgz"
  }
}
```

Run `npm install`, then `npm ls jest-diff` to verify which package Jest resolves.

## Call the package directly

In the consuming project, run `npm install /path/to/jest-diff-rs-0.19.0.tgz`. The package supports CommonJS and ESM.

```js
const {diffStringsUnified} = require('jest-diff-rs');
console.log(diffStringsUnified('hello world', 'hello Rust'));
```

## Compatibility

The differential suite passed 153,886 checks in each of three configurations (plain, forced color and plain with the V8 helper disabled), including 65,025 direct Rust comparisons, plus getter and module export checks. The five upstream suites passed 161 tests and 67 snapshots. This verifies the tested inputs and environment only.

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

JavaScript can recognize isolated replacements, unambiguous insertions and deletions, and swaps of disjoint blocks. See [how these checks preserve alignment](ALGORITHM.md#shortcuts-for-line-diffs). For arrays of flat records, it can use the same indented lines for comparison and display. Selected nested records use unindented lines for comparison. The [collection formatter](js/collections.cjs) handles simple Map and Set entries. Complex entries and custom serializers use Jest’s formatter.

The package loads the V8 helper only when its Node module ABI matches. The helper uses `TypecheckWitness` to compare packed arrays of records with a fresh object containing data properties. JavaScript checks indexed keys and reads each current value. Without the helper or a matching layout, JavaScript checks property descriptors. The plain differential suite also passed with the helper disabled.

For sparse compact diffs the helper checks up to 4,096 visible line references using a 4 KiB stack buffer. Printable ASCII without backslashes needs no escaping. For separated patches with control characters, the helper keeps the printable prefix in place and reserves space for escaping the rest of the line. If the patch would exceed the buffer or a line contains a newline, JavaScript handles the formatting.

## 🗂️ What repeated calls can reuse

**Single lines.** For plain assertions with a common prefix, JavaScript keeps the last formatted string when each input has at most 256 UTF-16 units. It checks both inputs before reuse. Slices may retain larger underlying strings. For short colored insertions and deletions the V8 helper fills a template using the current text. JavaScript handles other edits and unsupported inputs.

**Long strings.** Raw and highlighted diffs can share matching runs. When the lengths stay the same, the port verifies that both inputs still share their outer spans. It checks the changed interior against the previous pair. For a single insertion or deletion, checking the common spans and the first unequal position is enough. The cache keeps one alignment of up to 1,024 runs. It can recognize up to 16 verified pairs sharing that alignment, with limits of 262,144 UTF-16 units per pair and 1,048,576 units total. Callers get fresh `Diff` objects.

**Collections.** The formatter can reuse one sorted list of up to 1,024 numeric Map keys after checking the entire key order. It rereads every value. For a single Set insertion or deletion, it finds the rank and nearest context entries without sorting the full Set.

**Patch formatting.** The renderer can reuse up to 128 patch headings when the coordinates and color mode match. For small single edits it keeps one formatting template. Both paths read the visible text from the current call.

**Compact line diffs.** The renderer keeps the most recently computed snapshot in a weakly referenced workspace for up to eight context lines. When new packed arrays keep arriving with different first lines, the renderer skips the snapshot copies. The first line is a hint for deciding whether to store a result. Reuse still requires a full comparison. A first visit leaves only a marker in a weak map keyed by the received array. If that array returns and needs another render, the map indexes the snapshot for reuse across rotations. It groups up to 32 rendered fragments per block. When consecutive renders have identical expected lines, indexed snapshots share a validated private copy of those lines. Repeated calls to one pair can use the workspace directly. Reuse requires the same color mode and context. Colored blocks share the snapshot budget and live in the weak workspace so garbage collection can release them even when callers keep their arrays.

The map resets when indexing another snapshot would exceed 65,536 line pairs or 4,194,304 UTF-16 units of formatted spans. Larger formatted results can still use the workspace. These limits count characters and lines. Actual heap usage depends on the backing strings and array overhead. Only equal-length inputs with 64 to 65,536 lines can use a line snapshot.

Each lookup compares all current strings on both sides before reusing spans and change counts. The renderer rebuilds annotations from the current options. On packed arrays, the V8 helper rules out indexed getters before comparison. Otherwise the port checks copies after evaluating indexed getters.

## Benchmarks

[**16 additional workloads with fresh inputs**](FRESH.md) cover plain and colored output, Unicode, moved blocks, nested records, Maps and Sets. The smallest speedup was 13.15× with plain output and 11.61× with colored output. Each speedup divides the two median times across 27 batches. The original 22 workloads below include repeated inputs and measure a different mix of work.

```sh
npm run bench -- --all
node benchmarks/memory.cjs
node --expose-gc benchmarks/dense-rotation.cjs .
```

### ⚡ Speed and peak memory

Each speed run checks output parity, warms up both implementations and times nine alternating batches. These results depend on the optional V8 helper and include snapshot and alignment reuse. The table gives the median and range of speedup ratios across nine sequential runs on an Apple M2 with Node 25.9.0 and plain output.

All timings use a warmed process. The unique-content case supplies new inputs on every call. Whole-suite performance depends on how often Jest renders a diff. Reordering and repeated tokens can still require quadratic work.

- The first 11 workloads reuse inputs. Two rotate through 16 pairs. The disjoint case repeats one character per side. The core comparison excludes conversion and formatting.
- The four fresh-array cases include the cost of copying both arrays. The strings stay the same, so the port can reuse metadata.
- The three changing-input cases rotate through eight input pairs that can all benefit from reuse after warmup. A shared prefix changes while the edits stay the same. The line benchmark revisits earlier arrays.
- Two additional core cases exercise colliding low bits and one reused token. The reordered source case swaps two classes in Jest’s bundled JavaScript.
- The unique-content case changes the prefix of every line on each call. The edit positions repeat, so the port can reuse formatting. Each batch times ten new pairs and checks every output. Both implementations receive the same arrays. When Jest runs first, V8 can flatten the strings before the port reads them.

See the [nine runs](benchmarks/speed.csv) and the [earlier comparison with 0.18.0](BENCHMARKS.md). To reproduce it, append the path to the installed previous package to the benchmark command.

Peak resident memory (RSS) includes Node, the input fixtures, native code and temporary allocations. Each value is the median of three fresh processes per implementation. Only the [unique-content memory case](benchmarks/unique-memory.json) was rerun with the latest changes. The other memory figures come from the earlier 0.19.0 measurements. The [memory report](MEMORY.md) covers retained heap, two additional stress tests and a repeated rotation. The [raw CSV](benchmarks/memory.csv) includes the previous build for comparison.

| Workload | Speedup | Range | Jest peak MiB | Port peak MiB |
|---|---:|---:|---:|---:|
| diffStringsUnified · short assertion | 152.66× | 141.50–155.26× | 49.7 | 50.8 |
| diffStringsRaw · 104k chars, one edit | 767.94× | 758.56–776.36× | 54.4 | 51.0 |
| diffStringsRaw · 1,500 disjoint chars | 56825.53× | 56676.02–57715.82× | 55.8 | 50.5 |
| diff · 500 objects, 5 toggles | 185.41× | 180.34–190.06× | 84.2 | 53.8 |
| diffLinesUnified · 10k lines, 1% changed | 137.78× | 135.25–145.49× | 86.5 | 52.4 |
| diffLinesUnified · 3k lines, 1 in 3 changed | 1721.06× | 1710.97–1798.40× | 70.8 | 55.1 |
| Core only · 3k IDs, 1 in 3 changed | 3253.81× | 2969.53–3338.59× | 56.2 | 50.8 |
| diffStringsRaw · Jest source, identifier rename | 116.91× | 116.48–126.20× | 55.4 | 51.0 |
| diffLinesUnified · 1,200 repeated lines, overlapping edits | 251.49× | 246.92–254.37× | 60.5 | 51.1 |
| Rotating edits · independent records | 124.87× | 116.26–129.64× | 77.9 | 55.6 |
| Rotating edits · 3k lines | 127.18× | 125.29–132.17× | 61.7 | 55.0 |
| Fresh arrays · 10k sparse | 110.89× | 109.45–115.70× | 89.4 | 54.5 |
| Fresh arrays · 3k dense | 1651.08× | 1598.54–1658.78× | 70.9 | 55.6 |
| Fresh arrays · 1,200 overlapping | 243.22× | 242.25–247.99× | 60.5 | 51.2 |
| Fresh arrays · 3k sparse | 109.13× | 107.33–112.55× | 61.0 | 51.3 |
| Changing inputs · 104k characters | 447.22× | 440.18–458.42× | 55.9 | 52.3 |
| Changing inputs · identifier rename | 116.25× | 115.00–116.76× | 56.5 | 51.7 |
| Changing inputs · 3k sparse | 129.34× | 127.05–133.95× | 62.9 | 55.4 |
| Core only · 3k IDs, offset 8192 | 1352.08× | 1323.56–1376.71× | 56.3 | 50.9 |
| Core only · 3k IDs, one reused token | 1381.28× | 1375.79–1385.73× | 56.0 | 50.8 |
| diffLinesUnified · Jest source, reordered classes | 124.50× | 122.71–126.35× | 61.2 | 51.4 |
| Unique content · 10k lines, 1% changed | 100.62× | 97.01–103.64× | 89.8 | 61.4 |

### 📊 Cache stress tests

| Workload | Jest peak MiB | Port peak MiB | Jest retained MiB | Port retained MiB |
|---|---:|---:|---:|---:|
| 90 sparse variants, 32,768 lines | 256.6 | 98.4 | 0.13 | 0.08 |
| 20 dense variants, 3,000 lines | 71.3 | 60.6 | 0.21 | 0.09 |

These two tests visit each pair once and hold the inputs across garbage collection on the next event-loop turn. Repeatedly rotating through 20 dense variants retained **2.833 MiB** in the port and took **7.99 µs** per diff. Returning to an input can qualify it for longer-lived cache storage.

## 📄 License

[MIT](LICENSE). The adapted semantic cleanup code retains its [Apache 2.0 license](js/jest/LICENSE-APACHE-2.0).
