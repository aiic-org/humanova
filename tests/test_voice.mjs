// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeTT, spokenNumber, spokenYesNo, spokenDisability, spokenBenefits, voiceGrants, listen, speak,
} from "../src/ui/static/voice.js";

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

test("spoken numbers accept whole conversational answers in the right units", () => {
  for (const [name, answer, value] of [
    ["age", "I'm twenty-five years old.", 25],
    ["years_residing_in_tt", "I’ve lived here for five years", 5],
    ["years_residing_in_tt", "For three and a half years.", 3.5],
    ["months_abroad_last_3_years", "I was away for two months", 2],
    ["months_abroad_last_3_years", "None.", 0],
    ["annual_income_ttd", "I earn six thousand dollars a year.", 6000],
    ["annual_income_ttd", "I make TT$12,000.50 per year", 12000.5],
    ["annual_income_ttd", "None", 0],
    ["annual_income_ttd", "I have no income", 0],
    ["household_size", "There are three of us", 3],
    ["household_size", "I live alone", 1],
    ["years_since_last_tatt_device", "One year ago", 1],
  ]) assert.equal(spokenNumber(answer, name), value, answer);
});

test("spoken numbers reject conflicting periods, uncertain counts and wrong units", () => {
  for (const [name, answer] of [
    ["age", "six months"],
    ["years_residing_in_tt", "six years and two months"],
    ["months_abroad_last_3_years", "I was away for two years"],
    ["annual_income_ttd", "I earn six thousand dollars a month"],
    ["annual_income_ttd", "I don't earn six thousand dollars a year"],
    ["annual_income_ttd", "I get $200 weekly or $800 a month"],
    ["household_size", "There are three or four of us"],
    ["years_since_last_tatt_device", "none"],
  ]) assert.equal(spokenNumber(answer, name), null, answer);
});

test("spoken Yes and No remain distinct from replies that need another try", () => {
  for (const answer of ["YES!", "Yeah", "yep", "Yes, I do.", "Yes I have"]) {
    assert.equal(spokenYesNo(answer), true, answer);
  }
  for (const answer of [" No. ", "nope", "No, I don’t.", "No I'm not", "No I have not"]) {
    assert.equal(spokenYesNo(answer), false, answer);
  }
  for (const answer of ["", "maybe", "not yes", "yes or no", "no, actually yes", "yes I don't", "yesterday"]) {
    assert.equal(spokenYesNo(answer), null, answer);
  }
});

test("spoken disability answers match each displayed option and common alternatives", () => {
  for (const [value, answers] of [
    ["visual", ["Visual", "Sight", "low vision", "I have a visual impairment."]],
    ["hearing", ["Hearing", "hard of hearing", "I'm deaf"]],
    ["physical", ["Physical", "PHYSICAL disability!"]],
    ["intellectual_developmental", ["Intellectual or developmental", "intellectual", "developmental disability"]],
    ["multiple", ["Multiple disabilities", "multiple", "More than one disability"]],
    ["other", ["Other or caregiver", "other", "I’m a care-giver"]],
  ]) {
    for (const answer of answers) assert.equal(spokenDisability(answer), value, answer);
  }
  for (const answer of ["", "Choose", "not physical", "visual or hearing", "I am not a caregiver", "I have a caregiver", "unsure"]) {
    assert.equal(spokenDisability(answer), null, answer);
  }
});

test("spoken benefits distinguish supported grants and decline negated answers", () => {
  assert.deepEqual(voiceGrants("public assistance and food support"), ["PAG", "Food Support Card"]);
  assert.deepEqual(voiceGrants("MSDFS disability grant"), ["DAGA"]);
  assert.deepEqual(voiceGrants("I don't get public assistance"), []);
});

test("only an explicit answer of none clears benefit selections", () => {
  assert.deepEqual(spokenBenefits("Food Support Card"), ["Food Support Card"]);
  assert.deepEqual(spokenBenefits("I get the Food Support Card and Public Assistance Grant"), ["PAG", "Food Support Card"]);
  assert.deepEqual(spokenBenefits("Disability Assistance Grant (adult or child)"), ["DAGA"]);
  assert.deepEqual(spokenBenefits("National Insurance Board Invalidity Grant"), ["NIB Invalidity Grant"]);
  for (const text of ["None.", "no benefits", "No grants"]) assert.deepEqual(spokenBenefits(text), []);
  for (const text of ["", "unsure", "not public assistance", "none or public assistance",
    "I used to get food support", "public assistance or food support", "public assistance and something else"]) {
    assert.equal(spokenBenefits(text), null, text);
  }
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
  assert.equal(error.mock.callCount(), 0, "wait until the mic disconnects before speaking");
  sessions[1].onresult({results: [[{transcript: "ignore this"}]]});
  sessions[1].onend();
  assert.equal(error.mock.callCount(), 1);
  assert.equal(error.mock.calls[0].arguments[1], "not-allowed");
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

test("phone application contacts are spoken as letters and individual digits", async t => {
  const {speak, queue} = await playbackStub(t);
  speak("Email PWDs@tatt.org.tt or use WhatsApp in Tobago at 722-1274.", () => {}, assert.fail);
  assert.equal(queue[0].text, "Email P W D S at T A T T dot org dot T T or use WhatsApp in Tobago at 7 2 2, 1 2 7 4.");
  queue[0].onend();
});

test("the plan reads the Ministry email and toll-free number clearly", async t => {
  const {speak, queue} = await playbackStub(t);
  speak("Email info@social.gov.tt or call 800-1673.", () => {}, assert.fail);
  assert.equal(queue[0].text, "Email info at social dot gov dot T T or call 8 0 0, 1 6 7 3.");
  queue[0].onend();
});

test("an installed US English voice works across a reading without Samantha", async t => {
  const android = {name: "en-us-x-local", lang: "en_US", localService: true, default: true};
  const voices = [remote, tt, {...android, default: false}, android];
  const {speak, queue} = await playbackStub(t, voices);
  t.mock.timers.enable({apis: ["setTimeout"]});
  speak("First. Second.", () => {}, assert.fail);
  voices.push(samantha);
  queue[0].onend();
  t.mock.timers.tick(249);
  assert.equal(queue.length, 1);
  t.mock.timers.tick(1);
  assert.equal(queue.length, 2);
  for (const part of queue) {
    assert.equal(part.voice, android);
    assert.equal(part.lang, "en-US");
    assert.equal(part.rate, 0.7);
  }
  queue[1].onend();
  speak("Next reading.", () => {}, assert.fail);
  assert.equal(queue[2].voice, samantha);
});

test("local English takes priority over online voices and other languages", async t => {
  const spanish = {name: "Default", lang: "es-US", localService: true, default: true};
  const voices = [spanish, remote, tt];
  const {speak, queue} = await playbackStub(t, voices);
  speak("Review the results.", () => {}, assert.fail);
  assert.equal(queue[0].voice, tt);
  assert.equal(queue[0].lang, "en-TT");
  queue[0].onend();
  voices.pop();
  speak("Camera off.", () => {}, assert.fail);
  assert.equal(queue[1].voice, remote);
  assert.equal(queue[1].lang, "en-US");
});

test("the first tap can use the browser default even before voices load", async t => {
  const voices = [];
  const {speak, queue, engine} = await playbackStub(t, voices);
  speak("Read this.", () => {}, assert.fail);
  assert.equal(queue[0].voice, undefined);
  assert.equal(queue[0].lang, "en-US");
  assert.equal(queue[0].rate, 0.7);
  queue[0].onend();
  voices.push({...samantha, lang: "en_US"});
  speak("Read this.", () => {}, assert.fail);
  assert.equal(queue[1].voice, voices[0]);
  assert.equal(queue[1].lang, "en-US");
  queue[1].onend();
  for (const getVoices of [undefined, () => [{lang: "fr-FR"}], () => { throw new Error(); }]) {
    engine.getVoices = getVoices;
    speak("Read this.", () => {}, assert.fail);
    assert.equal(queue.at(-1).voice, undefined);
    assert.equal(queue.at(-1).lang, "en-US");
    queue.at(-1).onend();
  }
});

test("an unavailable voice only retries the affected sentence and keeps the replacement", async t => {
  const {speak, queue} = await playbackStub(t);
  t.mock.timers.enable({apis: ["setTimeout"]});
  const done = t.mock.fn();
  speak("First. Second. Third.", done, assert.fail);
  queue[0].onend();
  t.mock.timers.tick(250);
  queue[1].onerror({error: "voice-unavailable"});
  queue[1].onend();
  queue[1].onerror({error: "interrupted"});
  queue[2].onend();
  t.mock.timers.tick(250);
  assert.deepEqual(queue.map(u => u.text), ["First.", "Second.", "Second.", "Third."]);
  assert.deepEqual(queue.map(u => u.voice), [samantha, samantha, tt, tt]);
  queue[3].onend();
  assert.equal(done.mock.callCount(), 1);
});

test("a failed online voice gets one attempt with the browser default", async t => {
  const {speak, queue} = await playbackStub(t, [remote]);
  const error = t.mock.fn();
  speak("Check document.", assert.fail, error);
  queue[0].onerror({error: "network"});
  assert.equal(queue[1].voice, undefined);
  assert.equal(queue[1].lang, "en-US");
  queue[1].onerror({error: "language-unavailable"});
  assert.equal(queue.length, 2);
  assert.equal(error.mock.callCount(), 1);
  assert.match(error.mock.calls[0].arguments[0], /on screen/);
});

test("a voice that loads during a failed first attempt can finish the same reading", async t => {
  const voices = [];
  const {speak, queue} = await playbackStub(t, voices);
  const done = t.mock.fn();
  speak("Aim at the centre.", done, assert.fail);
  voices.push(tt);
  queue[0].onerror({error: "language-unavailable"});
  assert.equal(queue[1].voice, tt);
  assert.equal(queue[1].text, queue[0].text);
  queue[1].onend();
  assert.equal(done.mock.callCount(), 1);
});

test("cancellation ignores late events", async t => {
  const {speak, queue, engine} = await playbackStub(t);
  t.mock.timers.enable({apis: ["setTimeout"]});
  const cancel = speak("Please review your answers. Check the details.", assert.fail, assert.fail);
  const previous = engine.cancel.mock.callCount();
  cancel();
  assert.ok(engine.cancel.mock.callCount() > previous);
  queue[0].onerror({error: "voice-unavailable"});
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
