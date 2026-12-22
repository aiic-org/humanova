// SPDX-License-Identifier: Apache-2.0
// Microphone and playback are invoked only by the caller's explicit controls.
const Recognition = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
export const supportsRecognition = typeof Recognition === "function";
export const supportsSpeech = typeof globalThis.SpeechSynthesisUtterance === "function"
  && typeof globalThis.speechSynthesis?.speak === "function";

const localTerms = [
  [/\b(?:m[. -]*s[. -]*d[. -]*f[. -]*s|em ess dee eff ess)\b/gi, "MSDFS"],
  [/\b(?:t[. -]*a[. -]*t[. -]*t|tee (?:ay|a) tee tee|tat)\b/gi, "TATT"],
  [/\blocal[ -]+(?:board|bored)\b/gi, "Local Board"],
  [/\b(?:g[. -]*m[. -]*o|gee em oh)\b/gi, "GMO"],
  [/\bpass[ -]*book\b/gi, "passbook"],
  [/\b(?:affidavit|affi davit|affidavid)\b/gi, "affidavit"],
  [/\bport[ -]*(?:of|a)[ -]*spain\b/gi, "Port of Spain"],
  [/\bsan[ -]*fer[ -]*nando\b/gi, "San Fernando"],
  [/\bprince['’]?s{1,2}[ -]*town\b/gi, "Princes Town"],
  [/\b(?:chaguanas|sha gwa nas|cha gua nas)\b/gi, "Chaguanas"],
  [/\b(?:arima|a ree ma)\b/gi, "Arima"],
  [/\b(?:scarborough|scar[ -]*boro|scar borough)\b/gi, "Scarborough"],
];

export function normalizeTT(text) {
  return localTerms.reduce((line, [pattern, term]) => line.replace(pattern, term), text.trim());
}

const grants = [
  [/\b(?:dag[am]?|disability (?:assistance(?: grant)?|grant))\b/i, "DAGA"],
  [/\b(?:pag|public assistance)\b/i, "PAG"],
  [/\binvalidity (?:grant|benefit|pension)\b/i, "NIB Invalidity Grant"],
  [/\bfood support\b/i, "Food Support Card"],
  [/\bsenior (?:citizens?['’s]* )?pension\b/i, "Senior Citizens' Pension"],
];

export function voiceGrants(text) {
  const answer = normalizeTT(text);
  if (/\b(?:no|none|not|never|don['’]?t|without)\b/i.test(answer)) return [];
  return grants.filter(([pattern]) => pattern.test(answer)).map(([, grant]) => grant);
}

const small = ("zero one two three four five six seven eight nine ten eleven twelve thirteen " +
  "fourteen fifteen sixteen seventeen eighteen nineteen").split(" ");
const tens = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");

function belowThousand(words) {
  if (/^\d{1,3}$/.test(words)) return Number(words);
  const parts = words.split(" ");
  let value = 0;
  if (parts[1] === "hundred") {
    const count = small.indexOf(parts[0]);
    if (count < 1 || count > 9) return NaN;
    value = count * 100;
    parts.splice(0, 2);
    if (!parts.length) return value;
    if (parts[0] === "and") parts.shift();
  }
  const first = parts.shift();
  if (small.includes(first) && !parts.length) return value + small.indexOf(first);
  const ten = tens.indexOf(first);
  const unit = parts.length ? small.indexOf(parts[0]) : 0;
  if (ten < 0 || parts.length > 1 || unit < 0 || unit > 9) return NaN;
  return value + (ten + 2) * 10 + unit;
}

// Reject partial parses so a misunderstood amount is never silently shortened.
export function spokenNumber(text) {
  const answer = text.trim().toLowerCase().replace(/[.!?]$/, "")
    .replace(/^(?:i am |i['’]m |(?:tt)?\$\s*)/, "")
    .replace(/\s+(?:(?:tt )?dollars?|years?(?: old)?|months?|people|persons?)$/, "")
    .replace(/([a-z])-([a-z])/g, "$1 $2").replace(/\s+/g, " ")
    .replace(/ and a half$/, " point five");
  if (/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(answer)) {
    const n = Number(answer.replaceAll(",", ""));
    return n <= Number.MAX_SAFE_INTEGER ? n : null;
  }
  const [whole, decimal, extra] = answer.split(" point ");
  if (extra !== undefined) return null;
  const groups = whole.split(/ thousand(?: (?:and )?|$)/);
  if (groups.length > 2) return null;
  let value = belowThousand(groups[0]);
  if (groups.length === 2) value = value * 1000 + (groups[1] ? belowThousand(groups[1]) : 0);
  if (decimal !== undefined) {
    const digits = decimal.split(" ").map(word => small.indexOf(word));
    if (digits.some(digit => digit < 0 || digit > 9)) return null;
    value += Number("0." + digits.join(""));
  }
  return Number.isFinite(value) ? value : null;
}

const micErrors = {
  "not-allowed": "Microphone permission was denied. You can type your answer.",
  "audio-capture": "No microphone is available. You can type your answer.",
  "no-speech": "No speech was heard. Try again or type your answer.",
  network: "Voice input needs a connection in this browser. You can type instead.",
};
const micUnavailable = "Voice input is unavailable. You can type your answer.";
const speechUnavailable = "Reading aloud is unavailable. You can read the text on screen.";

export function listen(onText, onError, onEnd) {
  let mic, heard = false, active = true;
  function fail(reason) {
    if (!active) return;
    active = false;
    onError(micErrors[reason] || micUnavailable);
  }
  try {
    mic = new Recognition();
    mic.lang = "en-TT";
    mic.continuous = false;
    mic.interimResults = false;
    mic.onerror = event => fail(event.error);
    mic.onresult = event => {
      if (!active || heard) return;
      const text = event.results[0]?.[0]?.transcript.trim();
      if (!text) return;
      heard = true;
      onText(normalizeTT(text));
    };
    mic.onend = () => {
      if (!active) return;
      if (!heard) return fail("no-speech");
      active = false;
      onEnd();
    };
    mic.start();
  } catch {
    queueMicrotask(() => fail());
  }
  return () => {
    if (!active) return;
    active = false;
    mic?.abort();
  };
}

const readingRate = 0.7;
// Start loading voices now. Some browsers return an empty list on the first call.
if (supportsSpeech) globalThis.speechSynthesis.getVoices?.();

// Playback only. Keep these expansions out of speech recognition and the UI.
function spokenText(text) {
  return normalizeTT(text)
    .replace(/\bTT\$\s*([\d,]+(?:\.\d+)?)/gi, "$1 Trinidad and Tobago dollars")
    .replace(/\bTT dollars\b/gi, "Trinidad and Tobago dollars")
    .replace(/\bT&T\b/gi, "Trinidad and Tobago")
    .replace(/\bMSDFS\b/g, "Ministry of Social Development and Family Services")
    .replace(/\bGMO\b/g, "Government Medical Officer")
    .replace(/\bNIB\b/g, "National Insurance Board")
    .replace(/\bTATT\b/g, "T A T T")
    .replace(/\b(18|40)\+/g, "$1 or older")
    .replace(/\bvs\b/g, "versus")
    .replace(/\bMiB\b/g, "mebibytes")
    .replace(/\bJPG\b/g, "JPEG")
    .replace(/\bPNG\b/g, "P N G")
    .replace(/ × /g, " by ")
    .replace(/\s+/g, " ");
}

// Blank lines separate form fields and results. Leave commas to Samantha so
// lists sound natural and amounts like TT$12,000.50 stay together.
function passages(text) {
  const chunks = [];
  for (const section of text.split(/\n{2,}/)) {
    const sentences = spokenText(section).split(/(?<=[.!?])\s+/).filter(Boolean);
    for (const [index, sentence] of sentences.entries()) {
      const last = index === sentences.length - 1;
      const pauseMs = last ? 650 : sentence.endsWith("?") ? 450 : 250;
      chunks.push({sentence, pauseMs});
    }
  }
  return chunks;
}

export function speak(text, onEnd, onError) {
  const synth = globalThis.speechSynthesis;
  const chunks = passages(text);
  let active = true;
  let timer;
  function cancel() {
    if (!active) return;
    active = false;
    clearTimeout(timer);
    synth?.cancel?.();
  }
  function fail(message = speechUnavailable) {
    if (!active) return;
    cancel();
    onError(message);
  }
  function finish() {
    if (!active) return;
    active = false;
    onEnd();
  }
  function play(index) {
    if (!active) return;
    try {
      const samantha = synth?.getVoices?.().find(voice =>
        voice.name === "Samantha" && /^en[-_]US$/i.test(voice.lang));
      if (!samantha) {
        queueMicrotask(() => fail("Reading aloud requires Samantha (US English). You can read the text on screen."));
        return;
      }
      const {sentence, pauseMs} = chunks[index];
      const utterance = new SpeechSynthesisUtterance(sentence);
      utterance.voice = samantha;
      utterance.lang = "en-US";
      utterance.rate = readingRate;
      let ended = false;
      utterance.onend = () => {
        if (!active || ended) return;
        ended = true;
        if (index === chunks.length - 1) finish();
        else timer = setTimeout(() => play(index + 1), pauseMs);
      };
      utterance.onerror = () => { if (!ended) fail(); };
      synth.speak(utterance);
    } catch {
      queueMicrotask(fail);
    }
  }
  if (chunks.length) play(0);
  else queueMicrotask(finish);
  return cancel;
}
