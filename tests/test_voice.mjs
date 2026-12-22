// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import test from "node:test";
import {normalizeTT, spokenNumber, voiceGrants, listen, speak} from "../src/ui/static/voice.js";

test("T&T phrases retain programme and place names", () => {
  assert.equal(normalizeTT("em ess dee eff ess, tee ay tee tee, local bored, gee em oh, pass book, affidavid"),
    "MSDFS, TATT, Local Board, GMO, passbook, affidavit");
  assert.equal(normalizeTT("port a spain, san fer nando, princess town, sha gwa nas, a ree ma, scar boro"),
    "Port of Spain, San Fernando, Princes Town, Chaguanas, Arima, Scarborough");
});

test("voice fill accepts whole answers and refuses partial or negative amounts", () => {
  assert.equal(spokenNumber("I'm twenty-five years old"), 25);
  assert.equal(spokenNumber("three and a half years"), 3.5);
  assert.equal(spokenNumber("six thousand dollars"), 6000);
  assert.equal(spokenNumber("TT$12,000.50"), 12000.5);
  for (const answer of ["-2", "twenty or thirty", "one thousand plus something", ""]) {
    assert.equal(spokenNumber(answer), null);
  }
});

test("spoken benefits distinguish supported grants and decline negated answers", () => {
  assert.deepEqual(voiceGrants("public assistance and food support"), ["PAG", "Food Support Card"]);
  assert.deepEqual(voiceGrants("MSDFS disability grant"), ["DAGA"]);
  assert.deepEqual(voiceGrants("I don't get public assistance"), []);
});

test("speech controls report unavailability without collecting input", async () => {
  const failure = () => assert.fail("Node has no speech engine");
  const error = await new Promise(resolve => listen(failure, resolve, failure));
  assert.match(error, /type/i);
  const playback = await new Promise(resolve => speak("Sample result", failure, resolve));
  assert.match(playback, /on screen/i);
});

function stubGlobal(t, key, value) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, key);
  Object.defineProperty(globalThis, key, {value, configurable: true});
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, key, previous);
    else delete globalThis[key];
  });
}

test("voice input starts immediately, ignores cancelled results and handles browser denial", async t => {
  const sessions = [];
  class Recognition {
    start() { sessions.push(this); }
    abort() { this.onerror({error: "aborted"}); }
  }
  stubGlobal(t, "SpeechRecognition", Recognition);
  const {listen} = await import("../src/ui/static/voice.js?test=mic");
  const cancel = listen(assert.fail, assert.fail, assert.fail);
  assert.equal(sessions.length, 1);
  const abort = t.mock.method(sessions[0], "abort");
  cancel();
  assert.equal(abort.mock.callCount(), 1);
  sessions[0].onresult({results: [[{transcript: "twenty-five"}]]});
  sessions[0].onend();

  const error = t.mock.fn();
  listen(assert.fail, error, assert.fail);
  sessions[1].onerror({error: "not-allowed"});
  sessions[1].onend();
  assert.equal(error.mock.callCount(), 1);
  assert.match(error.mock.calls[0].arguments[0], /permission was denied.*type/i);
});

const tt = {name: "Trinidad", lang: "en-TT", localService: true};
const remote = {name: "Online", lang: "en-US", localService: false, default: true};
const samantha = {name: "Samantha", lang: "en-US", localService: true};

async function playbackStub(t, voices = [remote, tt, samantha]) {
  const queue = [];
  const engine = {
    getVoices: () => voices,
    speak: utterance => queue.push(utterance),
    cancel: t.mock.fn(),
  };
  class Utterance {
    constructor(text) { this.text = text; }
  }
  stubGlobal(t, "speechSynthesis", engine);
  stubGlobal(t, "SpeechSynthesisUtterance", Utterance);
  // Detect the stubbed speech engine at module load, separately from the fallback test.
  const {speak} = await import("../src/ui/static/voice.js?test=" + encodeURIComponent(t.name));
  return {speak, engine, queue};
}

test("Samantha pauses between sentences, after questions and between sections", async t => {
  const {speak, queue} = await playbackStub(t);
  t.mock.timers.enable({apis: ["setTimeout"]});
  const done = t.mock.fn();
  speak("You can enter 2.5 years. Which one?\nChoose from visual, hearing, or physical.\n\nThe limit is TT$12,000.50.",
    done, assert.fail);
  assert.equal(queue.length, 1);
  t.mock.timers.tick(1000);
  for (const [index, pause] of [250, 450, 650].entries()) {
    assert.equal(queue.length, index + 1);
    queue[index].onend();
    queue[index].onend();
    queue[index].onerror({error: "interrupted"});
    t.mock.timers.tick(pause - 1);
    assert.equal(queue.length, index + 1);
    t.mock.timers.tick(1);
    assert.equal(queue.length, index + 2);
  }
  assert.deepEqual(queue.map(u => u.text), [
    "You can enter 2.5 years.", "Which one?", "Choose from visual, hearing, or physical.",
    "The limit is 12,000.50 Trinidad and Tobago dollars.",
  ]);
  for (const u of queue) {
    assert.equal(u.voice, samantha);
    assert.equal(u.lang, "en-US");
    assert.equal(u.rate, 0.7);
  }
  assert.equal(done.mock.callCount(), 0);
  queue.at(-1).onend();
  assert.equal(done.mock.callCount(), 1);
  queue.at(-1).onend();
  queue.at(-1).onerror({error: "interrupted"});
  assert.equal(done.mock.callCount(), 1);
});

test("spoken copy expands local terms", async t => {
  const {speak, queue} = await playbackStub(t);
  t.mock.timers.enable({apis: ["setTimeout"]});
  speak("In T&T ask the GMO about the 18+ rule. The limit is TT$900.", () => {}, assert.fail);
  queue[0].onend();
  t.mock.timers.tick(250);
  const text = queue.map(u => u.text).join(" ");
  assert.doesNotMatch(text, /TT\$|T&T|\bGMO\b|18\+/i);
  assert.match(text, /Trinidad and Tobago/i);
  assert.match(text, /Government Medical Officer|G[. ]+M[. ]+O/i);
  assert.match(text, /18|eighteen/i);
  assert.match(text, /900|nine hundred/i);
  assert.match(text, /dollars/i);
  queue.at(-1).onend?.();
});

test("playback never substitutes another voice or a different Samantha locale", async t => {
  const {speak, queue} = await playbackStub(t, [remote, tt, {...samantha, lang: "en-GB"}]);
  const error = await new Promise(resolve => speak("Review the results.", assert.fail, resolve));
  assert.match(error, /Samantha/);
  assert.equal(queue.length, 0);
});

test("playback finds Samantha when the browser loads voices later", async t => {
  const voices = [];
  const {speak, queue} = await playbackStub(t, voices);
  const error = await new Promise(resolve => speak("Read this.", assert.fail, resolve));
  assert.match(error, /on screen/);
  assert.equal(queue.length, 0);
  voices.push({...samantha, lang: "en_US"});
  speak("Read this.", () => {}, assert.fail);
  assert.equal(queue[0].voice, voices[0]);
  assert.equal(queue[0].lang, "en-US");
  assert.equal(queue[0].rate, 0.7);
});

test("cancellation ignores late events", async t => {
  const {speak, queue, engine} = await playbackStub(t);
  t.mock.timers.enable({apis: ["setTimeout"]});
  const cancel = speak("Please review your answers. Check the details.", assert.fail, assert.fail);
  const previous = engine.cancel.mock.callCount();
  cancel();
  assert.ok(engine.cancel.mock.callCount() > previous);
  queue[0].onerror?.({error: "canceled"});
  queue.at(-1).onend?.();
  t.mock.timers.tick(1000);
  assert.equal(queue.length, 1);
});

test("stopping during a pause prevents old speech from resuming over a new reading", async t => {
  const {speak, queue} = await playbackStub(t);
  t.mock.timers.enable({apis: ["setTimeout"]});
  const cancel = speak("First question?\n\nNext question?", assert.fail, assert.fail);
  queue[0].onend();
  t.mock.timers.tick(300);
  cancel();
  speak("New reading.", () => {}, assert.fail);
  t.mock.timers.tick(1000);
  assert.deepEqual(queue.map(u => u.text), ["First question?", "New reading."]);
});

test("a speech engine error after a pause ends the reading once", async t => {
  const {speak, queue, engine} = await playbackStub(t);
  t.mock.timers.enable({apis: ["setTimeout"]});
  const error = t.mock.fn();
  speak("First. Second. Third.", assert.fail, error);
  queue[0].onend();
  engine.speak = () => { throw new Error("Speech engine unavailable"); };
  t.mock.timers.tick(250);
  await Promise.resolve();
  assert.equal(error.mock.callCount(), 1);
  assert.match(error.mock.calls[0].arguments[0], /on screen/);
});

test("speech failure offers the on-screen fallback once", async t => {
  const {speak, queue} = await playbackStub(t);
  const error = t.mock.fn();
  speak("Review the results.", assert.fail, error);
  queue[0].onerror({error: "synthesis-failed"});
  queue[0].onerror?.({error: "interrupted"});
  queue[0].onend?.();
  await Promise.resolve();
  assert.equal(error.mock.callCount(), 1);
  assert.match(error.mock.calls[0].arguments[0], /on screen|unavailable/i);
});
