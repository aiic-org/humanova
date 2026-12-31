// SPDX-License-Identifier: Apache-2.0
import {captureSize, createGuide} from "./framing.js";
import {supportsSpeech} from "./voice.js";

const cues = {
  dark: "Too dark. Add more light or uncover the lens.",
  contrast: "I can’t find the page. Use a light page on a dark surface.",
  closer: "Move the camera a little closer to the page.",
  farther: "Move the camera away from the page.",
  left: "Move the camera left.",
  right: "Move the camera right.",
  forward: "Move the camera forward, away from you.",
  back: "Move the camera back, towards you.",
  square: "Hold the phone flat. Align its long side with the long edge of the paper.",
  steady: "Hold still for the photo.",
};

function release(stream) {
  for (const track of stream?.getTracks() || []) track.stop();
}

export function setupCamera({say, stopAudio, announce}) {
  const get = id => document.getElementById(id);
  const open = get("open-camera");
  const dialog = get("camera-dialog");
  const start = get("start-camera");
  const take = get("take-photo");
  const cancel = get("cancel-camera");
  const speech = get("camera-speech");
  const direction = get("camera-direction");
  const video = get("camera-view");
  const file = get("file-input");
  if (!navigator.mediaDevices?.getUserMedia || !dialog.showModal || !window.DataTransfer) {
    get("camera-hint").textContent = "Guided camera unavailable here. Choose a saved photo above.";
    return () => {};
  }
  open.hidden = false;
  const confirmation = get("photo-confirmation");
  const ready = get("photo-ready");
  function clearConfirmation() {
    confirmation.hidden = true;
  }
  file.addEventListener("change", clearConfirmation);
  file.form.addEventListener("reset", clearConfirmation);
  speech.checked = supportsSpeech;
  get("camera-speech-option").hidden = !supportsSpeech;
  if (!supportsSpeech) get("camera-speech-hint").textContent = "Your screen reader can announce camera directions.";
  let session;

  function guide(message) {
    // Use one channel for directions so browser speech and a screen reader
    // do not read over one another. Keep the text available in both modes.
    direction.setAttribute("aria-live", speech.checked ? "off" : "polite");
    direction.textContent = message;
    if (speech.checked && message) say(message, () => {
      speech.checked = false;
      direction.setAttribute("aria-live", "polite");
      direction.textContent = "Voice unavailable. " + message;
    });
  }
  speech.onchange = () => {
    stopAudio();
    guide(direction.textContent);
  };

  function stopStream() {
    clearInterval(session?.timer);
    clearTimeout(session?.starting);
    clearTimeout(session?.timeout);
    release(session?.stream);
    video.srcObject = null;
    video.hidden = take.hidden = true;
  }
  function reset() {
    stopStream();
    session = null;
    stopAudio();
    get("camera-setup").hidden = start.hidden = false;
    direction.textContent = "";
  }
  function close() {
    if (!dialog.open) return;
    reset();
    dialog.close();
  }
  function fail(message) {
    reset();
    guide(message + " Try again or cancel and choose a saved photo.");
    start.focus();
  }

  function frameSize() {
    return captureSize(video.videoWidth, video.videoHeight, get("document-type").value);
  }

  function capture() {
    if (!session || take.hidden) return;
    const current = session;
    const size = frameSize();
    if (!size) return fail("Camera resolution is too low.");
    const photo = document.createElement("canvas");
    photo.width = size.width;
    photo.height = size.height;
    try {
      photo.getContext("2d").drawImage(video, 0, 0, photo.width, photo.height);
      stopStream();
      cancel.focus();
      photo.toBlob(blob => {
        photo.width = 0;
        if (current !== session) return;
        if (!blob) return fail("Could not take a photo.");
        // Reuse the normal file validation and upload. Capturing a frame
        // must never submit the form or send the preview to a server.
        try {
          const selection = new DataTransfer();
          selection.items.add(new File([blob], "document.jpg", {type: blob.type}));
          file.files = selection.files;
        } catch {
          return fail("This browser could not attach the photo.");
        }
        file.dispatchEvent(new Event("input", {bubbles: true}));
        file.dispatchEvent(new Event("change", {bubbles: true}));
        close();
        if (speech.checked) {
          open.focus();
          const message = ready.textContent + " " + get("photo-next").textContent;
          say(message, () => announce(message));
          announce(message, false, true);
        } else {
          // Focus the confirmation after the modal closes. Keep the retake
          // button's description stable when a different photo is selected.
          confirmation.hidden = false;
          ready.focus();
        }
      }, "image/jpeg", 0.92);
    } catch {
      fail("Could not take a photo.");
    }
  }

  function monitor(current) {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", {willReadFrequently: true});
    const inspect = createGuide();
    let lastTime, previous, spoken, lastCueTime = performance.now();
    current.timer = setInterval(() => {
      if (session !== current || video.readyState < 2 || video.currentTime === lastTime) return;
      lastTime = video.currentTime;
      const scale = 160 / Math.max(video.videoWidth, video.videoHeight);
      const width = Math.round(video.videoWidth * scale);
      const height = Math.round(video.videoHeight * scale);
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      const now = performance.now();
      try {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const {cue, capture: ready} = inspect(ctx.getImageData(0, 0, canvas.width, canvas.height), now);
        if (ready) return capture();
        // Filter single-frame changes and avoid queuing instructions faster
        // than a person can act on them.
        const elapsed = now - lastCueTime;
        const changed = cue !== spoken && (cue === "steady" || elapsed >= 1500);
        if (cue === previous && (changed || elapsed >= 8000)) {
          guide(cues[cue]);
          spoken = cue;
          lastCueTime = now;
        }
        previous = cue;
      } catch {
        clearInterval(current.timer);
        guide("Position guidance unavailable. Choose Take photo now or cancel.");
      }
    }, 300);
  }

  start.onclick = async () => {
    if (session) return;
    const current = {};
    session = current;
    start.hidden = true;
    cancel.focus();
    // On fast starts Orca can read the first direction for both live updates.
    current.starting = setTimeout(() => guide("Starting camera. Allow access if asked."), 700);
    current.timeout = setTimeout(() => fail("Camera stopped after two minutes."), 120000);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {facingMode: {ideal: "environment"}, width: {ideal: 1920}, height: {ideal: 1080}},
        audio: false,
      });
      if (session !== current) return release(stream);
      current.stream = stream;
      video.srcObject = stream;
      video.hidden = false;
      stream.getVideoTracks()[0].onended = () => {
        if (session === current && video.srcObject) fail("Camera disconnected.");
      };
      await video.play();
      if (session !== current) return;
      clearTimeout(current.starting);
      if (!frameSize()) return fail("Camera resolution is too low.");
      get("camera-setup").hidden = true;
      take.hidden = false;
      guide("Aim at the centre.");
      monitor(current);
    } catch (error) {
      if (current !== session) return;
      fail(error.name === "NotAllowedError" ? "Camera access was denied." : "Camera unavailable.");
    }
  };
  open.onclick = () => {
    stopAudio();
    dialog.showModal();
  };
  take.onclick = capture;
  cancel.onclick = close;
  dialog.oncancel = event => {
    event.preventDefault();
    close();
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) close();
  });
  return close;
}
