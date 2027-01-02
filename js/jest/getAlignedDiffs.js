'use strict';
/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

const {DIFF_DELETE, DIFF_EQUAL, DIFF_INSERT, Diff} = require('./cleanupSemantic');
// Each side shares the common text and highlights only its own changes.
const concatenateRelevantDiffs = (op, diffs, changeColor) =>
  diffs.reduce(
    (reduced, diff) =>
      reduced +
      (diff[0] === DIFF_EQUAL
        ? diff[1]
        : diff[0] === op && diff[1].length > 0 // empty if change is newline
          ? changeColor(diff[1])
          : ''),
    '',
  );

// A shared newline closes both sides of a change.
class ChangeBuffer {
  op;
  line; // incomplete line
  lines; // complete lines
  changeColor;
  constructor(op, changeColor) {
    this.op = op;
    this.line = [];
    this.lines = [];
    this.changeColor = changeColor;
  }
  pushSubstring(substring) {
    this.pushDiff(new Diff(this.op, substring));
  }
  pushLine() {
    // An empty change line still has one empty diff.

    // Only mixed lines need inline highlighting. A whole-line change gets its color later.
    this.lines.push(
      this.line.length === 1
        ? this.line[0][0] === this.op
          ? this.line[0]
          : new Diff(this.op, this.line[0][1])
        : new Diff(this.op, concatenateRelevantDiffs(this.op, this.line, this.changeColor)), // was common diff
    );
    this.line.length = 0;
  }
  isLineEmpty() {
    return this.line.length === 0;
  }

  pushDiff(diff) {
    this.line.push(diff);
  }

  align(diff) {
    const string = diff[1];
    if (string.includes('\n')) {
      const substrings = string.split('\n');
      const iLast = substrings.length - 1;
      for (const [i, substring] of substrings.entries()) {
        if (i < iLast) {
          // The first fragment may complete a line already in the buffer.
          this.pushSubstring(substring);
          this.pushLine();
        } else if (substring.length > 0) {
          // Dropping empty final fragments also omits the synthetic trailing newline.
          this.pushSubstring(substring);
        }
      }
    } else {
      this.pushDiff(diff);
    }
  }

  moveLinesTo(lines) {
    if (!this.isLineEmpty()) {
      this.pushLine();
    }
    lines.push(...this.lines);
    this.lines.length = 0;
  }
}

class CommonBuffer {
  deleteBuffer;
  insertBuffer;
  lines;
  constructor(deleteBuffer, insertBuffer) {
    this.deleteBuffer = deleteBuffer;
    this.insertBuffer = insertBuffer;
    this.lines = [];
  }
  pushDiffCommonLine(diff) {
    this.lines.push(diff);
  }
  pushDiffChangeLines(diff) {
    const isDiffEmpty = diff[1].length === 0;

    // An empty diff string is redundant, unless a change line is empty.
    if (!isDiffEmpty || this.deleteBuffer.isLineEmpty()) {
      this.deleteBuffer.pushDiff(diff);
    }
    if (!isDiffEmpty || this.insertBuffer.isLineEmpty()) {
      this.insertBuffer.pushDiff(diff);
    }
  }
  flushChangeLines() {
    this.deleteBuffer.moveLinesTo(this.lines);
    this.insertBuffer.moveLinesTo(this.lines);
  }

  align(diff) {
    const op = diff[0];
    const string = diff[1];
    if (string.includes('\n')) {
      const substrings = string.split('\n');
      const iLast = substrings.length - 1;
      for (const [i, substring] of substrings.entries()) {
        if (i === 0) {
          const subdiff = new Diff(op, substring);
          if (this.deleteBuffer.isLineEmpty() && this.insertBuffer.isLineEmpty()) {
            this.flushChangeLines();
            this.pushDiffCommonLine(subdiff);
          } else {
            // A shared newline ends both pending change lines.
            this.pushDiffChangeLines(subdiff);
            this.flushChangeLines();
          }
        } else if (i < iLast) {
          this.pushDiffCommonLine(new Diff(op, substring));
        } else if (substring.length > 0) {
          this.pushDiffChangeLines(new Diff(op, substring));
        }
      }
    } else {
      this.pushDiffChangeLines(diff);
    }
  }

  getLines() {
    this.flushChangeLines();
    return this.lines;
  }
}

// For multiline diffs the caller appends a newline to both inputs to flush the final change.
const getAlignedDiffs = (diffs, changeColor, singleLine) => {
  if (singleLine)
    return [DIFF_DELETE, DIFF_INSERT].map((op) => [
      op,
      concatenateRelevantDiffs(op, diffs, changeColor),
    ]);
  const deleteBuffer = new ChangeBuffer(DIFF_DELETE, changeColor);
  const insertBuffer = new ChangeBuffer(DIFF_INSERT, changeColor);
  const commonBuffer = new CommonBuffer(deleteBuffer, insertBuffer);
  for (const diff of diffs) {
    switch (diff[0]) {
      case DIFF_DELETE:
        deleteBuffer.align(diff);
        break;
      case DIFF_INSERT:
        insertBuffer.align(diff);
        break;
      default:
        commonBuffer.align(diff);
    }
  }
  return commonBuffer.getLines();
};
module.exports = getAlignedDiffs;
