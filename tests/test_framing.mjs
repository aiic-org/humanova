// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import test from "node:test";
import {captureSize, createGuide, inspectPage} from "../src/ui/static/framing.js";

test("camera accepts compact IDs in either orientation and keeps the document minimum", () => {
  for (const [width, height] of [[696, 463], [463, 696], [400, 500], [500, 400]]) {
    assert.deepEqual(captureSize(width, height, "national_id"), {width, height});
    for (const kind of ["birth_certificate", "medical_certificate", "bank_passbook"]) {
      assert.equal(captureSize(width, height, kind), null);
    }
  }
  for (const [width, height] of [[399, 800], [800, 399], [499, 499], [4000, 400]]) {
    assert.equal(captureSize(width, height, "national_id"), null);
  }
  assert.deepEqual(captureSize(4000, 3000, "medical_certificate"), {width: 3200, height: 2400});
});

// Synthetic preview pixels only. No camera permission or image files needed.
function frame({width = 120, height = 160, left = 16, top = 18, w = 88, h = 124,
                paper = 226, desk = 42, gap = false} = {}) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const within = x >= left && x < left + w && y >= top && y < top + h;
      const ink = y % 9 === 0 && x > left + 8 && x < left + w - 8;
      const p = 4 * (y * width + x);
      const split = gap && x > 41 && x < 79;
      data.fill(within && !ink && !split ? paper : desk, p, p + 3);
      data[p + 3] = 255;
    }
  }
  return {data, width, height};
}

test("directions move the camera towards a displaced or clipped page", () => {
  for (const [options, expected] of [
    [{left: 0}, "left"], [{left: 33}, "right"], [{top: -10}, "forward"], [{top: 45}, "back"],
    [{left: 46, top: 60, w: 28, h: 40}, "closer"], [{top: 0, h: 160}, "farther"],
  ]) assert.equal(inspectPage(frame(options)).cue, expected);
});

test("dark, low contrast, blank and disconnected shapes cannot trigger a photo", () => {
  for (const [options, expected] of [
    [{paper: 50}, "dark"], [{desk: 140, paper: 165}, "contrast"],
    [{desk: 244, paper: 244}, "farther"], [{gap: true}, "square"],
  ]) {
    const sample = frame(options);
    assert.equal(inspectPage(sample).cue, expected);
    const guide = createGuide();
    for (let i = 0; i < 12; i++) assert.equal(guide(sample, 300 * i).capture, false);
  }
});

test("capture requires a sustained steady page in either orientation", () => {
  for (const sample of [frame(), frame({width: 160, height: 120, w: 124, h: 88, left: 18, top: 16})]) {
    const guide = createGuide();
    for (let i = 0; i < 6; i++) assert.deepEqual(guide(sample, 300 * i), {cue: "steady", capture: false});
    assert.equal(guide(sample, 1800).capture, true);
  }
});

test("drift, missing frames and losing the page restart the hold interval", () => {
  const guide = createGuide();
  for (let i = 0; i < 10; i++) {
    assert.equal(guide(frame({left: 12 + i}), 300 * i).capture, false);
  }
  for (const time of [4000, 4500, 5000, 5500]) assert.equal(guide(frame(), time).capture, false);
  assert.equal(guide(frame({left: -20}), 5800).capture, false);
  assert.equal(guide(frame(), 6100).capture, false);
});
