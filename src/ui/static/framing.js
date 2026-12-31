// SPDX-License-Identifier: Apache-2.0
// Check the dimensions of the saved frame, including the camera's size cap.
export function captureSize(width, height, documentType) {
  const scale = Math.min(1, 3200 / Math.max(width, height));
  const w = Math.round(width * scale);
  const h = Math.round(height * scale);
  const minShort = documentType === "national_id" ? 400 : 500;
  if (Math.min(w, h) < minShort || Math.max(w, h) < 500) return null;
  return {width: w, height: h};
}

// Estimate the bounds of a light page on a dark surface in a small camera
// preview. No text recognition or frame history is needed for positioning.
export function inspectPage({data, width, height}) {
  const pixels = width * height;
  const light = new Uint8Array(pixels);
  const histogram = new Uint32Array(256);
  for (let i = 0; i < pixels; i++) {
    const p = i * 4;
    light[i] = (data[p] + 2 * data[p + 1] + data[p + 2]) >> 2;
    histogram[light[i]]++;
  }
  function percentile(fraction) {
    let count = 0;
    for (let i = 0; i < histogram.length; i++) {
      count += histogram[i];
      if (count >= pixels * fraction) return i;
    }
  }
  const dark = percentile(0.1);
  // Include a distant page covering only a small part of the preview.
  const bright = percentile(0.96);
  if (bright < 85) return {cue: "dark"};
  if (bright - dark < 45) return {cue: dark > 170 ? "farther" : "contrast"};

  // Ignore isolated highlights and small gaps from printed lines.
  const threshold = dark + (bright - dark) * 0.55;
  const cols = new Uint16Array(width);
  const rows = new Uint16Array(height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (light[y * width + x] >= threshold) {
        cols[x]++;
        rows[y]++;
      }
    }
  }
  const across = n => n >= width * 0.12;
  const down = n => n >= height * 0.12;
  const left = cols.findIndex(down);
  const top = rows.findIndex(across);
  if (left < 0 || top < 0) return {cue: "contrast"};
  const right = cols.findLastIndex(down) + 1;
  const bottom = rows.findLastIndex(across) + 1;
  const w = (right - left) / width;
  const h = (bottom - top) / height;
  const dx = (left + right) / (2 * width) - 0.5;
  const dy = (top + bottom) / (2 * height) - 0.5;
  if (w > 0.94 || h > 0.94) return {cue: "farther"};
  // Moving the camera toward the displaced page brings it into the centre.
  const moveX = Math.abs(dx) > 0.075 || left < width * 0.03 || right > width * 0.97;
  const moveY = Math.abs(dy) > 0.075 || top < height * 0.03 || bottom > height * 0.97;
  if (moveX && (!moveY || Math.abs(dx) > Math.abs(dy))) return {cue: dx < 0 ? "left" : "right"};
  if (moveY) return {cue: dy < 0 ? "forward" : "back"};
  if (Math.max(w, h) < 0.68) return {cue: "closer"};

  // Require a filled, approximately rectangular shape. A row of highlights,
  // a tilted sheet or two separate patches should not trigger capture.
  const filled = rows.slice(top, bottom).filter(n => n > (right - left) * 0.65).length;
  const solid = cols.slice(left, right).filter(n => n > (bottom - top) * 0.65).length;
  if (Math.min(w, h) < 0.23 || filled < (bottom - top) * 0.8 || solid < (right - left) * 0.8) {
    return {cue: "square"};
  }
  return {cue: "steady", bounds: [left / width, top / height, right / width, bottom / height]};
}

// Compare to the first aligned frame to catch slow drift as well as shaking.
export function createGuide() {
  let anchor, since, previous;
  return (frame, now) => {
    const {cue, bounds} = inspectPage(frame);
    if (!bounds || !anchor || now - previous > 750 ||
        bounds.some((edge, i) => Math.abs(edge - anchor[i]) > 0.025)) {
      anchor = bounds;
      since = now;
    }
    previous = now;
    return {cue, capture: Boolean(bounds) && now - since >= 1800};
  };
}
