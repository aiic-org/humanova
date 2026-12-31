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

// Match the whole reply so a correction or a negated option cannot silently
// select an answer just because it contains a familiar word.
function choiceWords(text) {
  return text.toLowerCase().replaceAll("’", "'").replace(/[\s,.!?-]+/g, " ").trim();
}

export function spokenYesNo(text) {
  const answer = choiceWords(text).replace(/\bi'm\b/, "i am").replace(/n't$/, " not");
  if (/^(?:yes|yeah|yep|yup|true)(?: i (?:am|do|did|have))?$/.test(answer)) return true;
  if (/^(?:no|nope|nah|false)(?: i (?:am|do|did|have) not)?$/.test(answer)) return false;
  return null;
}

export function spokenDisability(text) {
  const reply = choiceWords(text).replace(/^(?:i'm|i am|it's) (?:an? )?/, "");
  // "I have a caregiver" does not identify the speaker as a caregiver.
  if (/^(?:other|(?:other or )?care ?giver|carer)$/.test(reply)) return "other";
  const answer = reply.replace(/^i have (?:an? )?/, "").replace(/ (?:disability|impairment)$/, "");
  if (/^(?:visual|sight|vision|low vision|blind|visually impaired)$/.test(answer)) return "visual";
  if (/^(?:hearing|hearing loss|hearing impaired|hard of hearing|deaf)$/.test(answer)) return "hearing";
  if (/^(?:physical|mobility)$/.test(answer)) return "physical";
  if (/^(?:intellectual|developmental|intellectual (?:or|and) developmental)$/.test(answer)) {
    return "intellectual_developmental";
  }
  if (/^multiple(?: disabilities)?$/.test(answer) || reply === "more than one disability") return "multiple";
  return null;
}

const grants = [
  [/\b(?:dag[am]?|disability (?:assistance(?: grant)?|grant))(?: adult or child)?\b/i, "DAGA"],
  [/\b(?:pag|public assistance(?: grant)?)\b/i, "PAG"],
  [/\b(?:(?:nib|national insurance board) )?invalidity (?:grant|benefit|pension)\b/i, "NIB Invalidity Grant"],
  [/\bfood support(?: card)?\b/i, "Food Support Card"],
  [/\bsenior (?:citizens?['’s]* )?pension\b/i, "Senior Citizens' Pension"],
];

export function voiceGrants(text) {
  const answer = normalizeTT(text);
  if (/\b(?:no|none|not|never|don['’]?t|without)\b/i.test(answer)) return [];
  return grants.filter(([pattern]) => pattern.test(answer)).map(([, grant]) => grant);
}

// Only an explicit reply of "none" should clear previously selected benefits.
export function spokenBenefits(text) {
  const reply = choiceWords(normalizeTT(text).replace(/[()]/g, ""));
  if (/^(?:none|no benefits|no grants)$/.test(reply)) return [];
  // Do not advance with only part of a list, or accept a past benefit.
  let rest = reply.replace(/^i (?:get|receive|have) /, "");
  const matches = [];
  for (const [pattern, value] of grants) {
    if (!pattern.test(rest)) continue;
    matches.push(value);
    rest = rest.replace(pattern, " ");
  }
  const unknown = rest.replace(/\b(?:and|the|a|an|msdfs)\b/g, "").trim();
  return matches.length && !unknown ? matches : null;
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

// Strip only phrases and units that fit the question. For example, a monthly
// amount must never become a yearly income by discarding its time period.
function numberWords(reply, name) {
  switch (name) {
    case "age":
      return reply.replace(/^(?:i am|i['’]m) /, "").replace(/ years?(?: old)?$/, "");
    case "years_residing_in_tt":
      return reply.replace(/^(?:(?:i have|i['’]ve) lived here )?for /, "").replace(/ years?$/, "");
    case "months_abroad_last_3_years":
      if (reply === "none") return "0";
      return reply.replace(/^(?:i was away )?for /, "").replace(/ months?$/, "");
    case "annual_income_ttd":
      if (/^(?:none|(?:i have )?no income)$/.test(reply)) return "0";
      return reply.replace(/^(?:i (?:earn|make|get)|my (?:annual )?income is) /, "")
        .replace(/ (?:(?:a|per|each) year|annually|yearly)$/, "")
        .replace(/^(?:tt)?\$\s*/, "").replace(/ (?:tt )?dollars?$/, "");
    case "household_size":
      if (reply === "i live alone") return "1";
      return reply.replace(/^there (?:are|is) /, "").replace(/ (?:of us|people|persons?)$/, "");
    case "years_since_last_tatt_device":
      return reply.replace(/ years?(?: ago)?$/, "");
    default:
      return reply.replace(/^(?:i am |i['’]m |(?:tt)?\$\s*)/, "")
        .replace(/\s+(?:(?:tt )?dollars?|years?(?: old)?|months?|people|persons?)$/, "");
  }
}

// Reject partial parses so a misunderstood amount is never silently shortened.
export function spokenNumber(text, name) {
  const reply = text.trim().toLowerCase().replace(/[.!?]$/, "");
  const answer = numberWords(reply, name)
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
  "not-allowed": "Microphone permission was denied. You can type or select your answer.",
  "audio-capture": "No microphone is available. You can type or select your answer.",
  "no-speech": "No speech was heard. Try again, type or select your answer.",
  network: "Voice input needs a connection in this browser. You can type or select your answer.",
};
const micUnavailable = "Voice input is unavailable. You can type or select your answer.";
const speechUnavailable = "Reading aloud is unavailable. You can read the text on screen.";

export function listen(onText, onError, onEnd, onStart) {
  let mic, heard = false, active = true;
  let failure, errorTimer;
  function fail(reason) {
    if (!active) return;
    active = false;
    clearTimeout(errorTimer);
    onError(micErrors[reason] || micUnavailable, reason);
  }
  try {
    mic = new Recognition();
    mic.lang = "en-TT";
    mic.continuous = false;
    mic.interimResults = false;
    mic.onstart = () => { if (active) onStart?.(); };
    // An error can arrive while the microphone is still connected. Let the
    // end event release it before the next prompt, even after silence.
    mic.onerror = event => {
      if (!active || failure) return;
      failure = event.error || "unknown";
      errorTimer = setTimeout(() => {
        mic.abort();
        fail(failure);
      }, 1000);
    };
    mic.onresult = event => {
      if (!active || heard || failure) return;
      const text = event.results[0]?.[0]?.transcript.trim();
      if (!text) return;
      heard = true;
      onText(normalizeTT(text));
    };
    mic.onend = () => {
      if (!active) return;
      if (failure) return fail(failure);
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
    clearTimeout(errorTimer);
    mic?.abort();
  };
}

const readingRate = 0.7;
function englishVoices() {
  try {
    const voices = globalThis.speechSynthesis?.getVoices?.() || [];
    return voices.filter(voice => /^en(?:[-_]|$)/i.test(voice.lang));
  } catch {
    // A browser can support playback without exposing its voice list.
    return [];
  }
}

function readingVoice(voices) {
  const us = voice => /^en[-_]US(?:[-_]|$)/i.test(voice.lang);
  const samantha = voices.find(voice => voice.name === "Samantha" && us(voice));
  if (samantha) return samantha;

  // Voice names vary by device. Prefer installed voices and keep US English
  // where possible, using the device's default to break ties.
  const local = voices.filter(voice => voice.localService);
  const available = local.length ? local : voices;
  const american = available.filter(us);
  const choices = american.length ? american : available;
  return choices.find(voice => voice.default) || choices[0];
}

// Start loading voices now. Some browsers return an empty list on the first call.
if (supportsSpeech) englishVoices();

// Playback only. Keep these expansions out of speech recognition and the UI.
function spokenText(text) {
  return normalizeTT(text)
    .replace(/\binfo@social\.gov\.tt\b/gi, "info at social dot gov dot T T")
    .replace(/\bPWDs@tatt\.org\.tt\b/gi, "P W D S at T A T T dot org dot T T")
    .replace(/\b(\d{3})-(\d{4})\b/g, (_, area, line) => area.split("").join(" ") + ", " + line.split("").join(" "))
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

// Blank lines separate form fields and results. Leave commas to the voice so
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
  const voices = englishVoices();
  let voice = readingVoice(voices);
  let retried = false;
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
      const {sentence, pauseMs} = chunks[index];
      const utterance = new SpeechSynthesisUtterance(sentence);
      // Leaving voice unset lets the browser match the requested language
      // immediately, even when the list is still loading on the first tap.
      if (voice) utterance.voice = voice;
      utterance.lang = voice ? voice.lang.replaceAll("_", "-") : "en-US";
      utterance.rate = readingRate;
      let ended = false;
      utterance.onend = () => {
        if (!active || ended) return;
        ended = true;
        if (index === chunks.length - 1) finish();
        else timer = setTimeout(() => play(index + 1), pauseMs);
      };
      utterance.onerror = event => {
        if (!active || ended) return;
        ended = true;
        // A listed voice can disappear or need a network connection. Retry
        // only the affected sentence, then stick with the replacement.
        if (!retried && ["voice-unavailable", "language-unavailable", "network"].includes(event.error)) {
          const next = readingVoice(voice ? voices.filter(v => v !== voice) : englishVoices());
          if (voice || next) {
            retried = true;
            voice = next;
            return play(index);
          }
        }
        fail();
      };
      synth.speak(utterance);
    } catch {
      queueMicrotask(fail);
    }
  }
  if (chunks.length) play(0);
  else queueMicrotask(finish);
  return cancel;
}
