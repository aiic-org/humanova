// SPDX-License-Identifier: Apache-2.0
import {listen, speak} from "./voice.js";

const intro = "Your browser may process speech online. I’ll repeat your answers and read your results aloud. After each question, answer or say repeat, help, go back or stop.";
const confirmation = "Ready to send your answers to Humanova for this check? Say check my results, go back or stop.";
const stopped = "Voice check stopped. You can start it again or use the form.";

// One turn at a time. Wait for playback to finish before opening the mic,
// and for recognition to end before speaking or acting on a reply.
export function startVoiceCheck({first, fields, prompt, fill, show, status, check, stop},
  speech = {speak, listen}) {
  let name = first;
  let misses = 0;
  let active = true;
  let cancel, timer;

  function finish(message) {
    show(null, message, "");
    status("Speaking…");
    cancel = speech.speak(message, () => stop(message), () => stop(message));
  }

  function retry(message) {
    if (++misses >= 3) return finish(stopped);
    ask(message);
  }

  function listenForReply() {
    if (!active) return;
    status("Starting microphone…");
    let reply;
    cancel = speech.listen(text => { reply = text; }, (message, reason) => {
      clearTimeout(timer);
      if (!active) return;
      if (reason === "no-speech") return retry("I didn’t hear you.");
      finish(message);
    }, () => {
      clearTimeout(timer);
      if (active) respond(reply);
    }, () => status("Listening…"));
    // Some browsers never send an end event if a permission prompt is left open.
    timer = setTimeout(() => {
      cancel();
      finish(stopped);
    }, 30000);
  }

  function ask(feedback = "", help = false) {
    const question = name ? prompt(name, help) : confirmation;
    show(name, question, feedback === intro ? "" : feedback);
    status("Speaking…");
    cancel = speech.speak([feedback, question].filter(Boolean).join(" "), listenForReply, stop);
  }

  function respond(reply) {
    const command = reply.trim().toLowerCase().replace(/[.!?,]+$/, "").replace(/ please$/, "");
    if (["stop", "stop voice check", "cancel", "pause"].includes(command)) return finish(stopped);
    if (["repeat", "say that again"].includes(command)) return ask();
    if (["help", "explain"].includes(command)) return ask("", true);
    if (["back", "go back", "previous question"].includes(command)) {
      const names = fields();
      const index = name ? names.indexOf(name) : names.length;
      if (index < 1) return ask("This is the first question.");
      name = names[index - 1];
      misses = 0;
      return ask();
    }
    if (!name) {
      if (command === "no") return finish(stopped);
      if (!["check my results", "see my results", "yes"].includes(command)) {
        return retry("I didn’t catch that.");
      }
      status("Checking…");
      return check().then(error => {
        if (active && error) ask(error);
      });
    }
    const {answer, error} = fill(name, reply);
    if (error) return retry(error);
    // Filling the form can reveal or remove a follow-up question.
    const names = fields();
    name = names[names.indexOf(name) + 1];
    misses = 0;
    ask("I heard " + answer + ".");
  }

  ask(intro);
  return () => {
    active = false;
    clearTimeout(timer);
    cancel?.();
  };
}
