/** Brightness of each RGBA pixel, for tests that skip the video file. */
export function toLuma(rgba) {
  const out = new Uint8Array(rgba.length);
  for (let i = 0; i < out.length; i++) {
    const c = rgba[i];
    out[i] = (77 * (c & 255) + 150 * ((c >> 8) & 255) + 29 * ((c >> 16) & 255)) >> 8;
  }
  return out;
}
