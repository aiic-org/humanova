// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import test from "node:test";
import {startVoiceCheck} from "../src/ui/static/voice-check.js";

// Drive the two browser callbacks separately. A final transcript can arrive
// while the microphone is still connected.
function conversation(t, options = {}) {
  const state = {checks: 0, filled: []};
  const speech = {
    speak(text, end, fail) {
      assert.ok(!state.mic && !state.reading);
      state.reading = {text, end, fail};
      return () => { state.reading = null; };
    },
    listen(text, fail, end, start) {
      assert.ok(!state.mic && !state.reading);
      state.mic = {text, fail, end};
      start();
      return () => { state.mic = null; };
    },
  };
  state.cancel = startVoiceCheck({
    first: "age",
    fields: () => ["age"],
    prompt: (name, help) => name + (help ? " with hint" : ""),
    fill(name, reply) {
      state.filled.push([name, reply]);
      return reply === "unclear" ? {error: "Try again."} : {answer: reply};
    },
    show(name) { state.field = name; },
    status(text) { state.status = text; },
    async check() { state.checks++; },
    stop(message) { state.stopped = message; },
    ...options,
  }, speech);
  t.after(state.cancel);
  state.finishReading = () => {
    const {end} = state.reading;
    state.reading = null;
    end();
  };
  state.reply = (text, error) => {
    state.finishReading();
    const {text: heard, end, fail} = state.mic;
    if (!error) heard(text);
    assert.equal(state.reading, null);
    state.mic = null;
    if (error) fail(text, error);
    else end();
  };
  return state;
}

test("the guide follows changed branches, repeats and goes back from confirmation", t => {
  let previous;
  const flow = conversation(t, {
    first: "previous_device",
    fields: () => previous === "yes" ? ["previous_device", "years"] : ["previous_device"],
    fill(name, reply) {
      if (name === "previous_device") previous = reply;
      return {answer: reply};
    },
  });
  assert.match(flow.reading.text, /process speech online/);
  flow.reply("Help.");
  assert.match(flow.reading.text, /previous_device with hint/);
  flow.reply("Repeat please");
  assert.equal(flow.field, "previous_device");
  flow.reply("yes");
  assert.equal(flow.field, "years");
  flow.reply("three");
  assert.match(flow.reading.text, /I heard three.*check my results/);
  flow.reply("Go back!");
  assert.equal(flow.field, "years");
  flow.reply("back");
  flow.reply("no");
  assert.match(flow.reading.text, /check my results/);
  flow.reply("don't check my results");
  assert.equal(flow.checks, 0);
  flow.reply("Check my results.");
  assert.equal(flow.checks, 1);
  assert.equal(flow.mic, null);
  assert.equal(flow.status, "Checking…");
});

test("an unclear reply and silence retry the same question, then close the microphone", t => {
  const flow = conversation(t);
  flow.reply("unclear");
  assert.match(flow.reading.text, /Try again.*age/);
  flow.reply("", "no-speech");
  assert.match(flow.reading.text, /didn’t hear.*age/);
  flow.reply("", "no-speech");
  flow.finishReading();
  assert.match(flow.stopped, /stopped/);
  assert.equal(flow.mic, null);
  assert.equal(flow.checks, 0);
});

test("permission denial and a spoken stop never open another microphone", t => {
  for (const [reply, reason] of [["denied", "not-allowed"], ["stop"]]) {
    const flow = conversation(t);
    flow.reply(reply, reason);
    flow.finishReading();
    assert.match(flow.stopped, /denied|stopped/);
    assert.equal(flow.mic, null);
    assert.deepEqual(flow.filled, []);
  }
});

test("a cancelled turn ignores both late playback and an uncommitted reply", t => {
  const speaking = conversation(t);
  const {end} = speaking.reading;
  speaking.cancel();
  end();
  assert.equal(speaking.mic, undefined);

  const listening = conversation(t);
  listening.finishReading();
  const mic = listening.mic;
  mic.text("thirty");
  assert.deepEqual(listening.filled, []);
  listening.cancel();
  mic.end();
  assert.deepEqual(listening.filled, []);
  assert.equal(listening.reading, null);
});

test("a failed check needs new consent and cannot restart speech after cancellation", async t => {
  let checks = 0;
  const flow = conversation(t, {async check() { checks++; return "Offline."; }});
  flow.reply("25");
  flow.reply("check my results");
  await Promise.resolve();
  assert.match(flow.reading.text, /Offline.*check my results/);
  assert.equal(checks, 1);
  flow.reply("yes");
  flow.cancel();
  await Promise.resolve();
  assert.equal(checks, 2);
  assert.equal(flow.reading, null);
  assert.equal(flow.mic, null);
});
