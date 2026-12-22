// Clean frames (no video file): the reader must follow every step.
import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeMessage } from '../src/codec.js';
import { createRenderer, grid, walkFrames } from '../src/world.js';
import { createReader, findPicture } from '../src/reader.js';
import { toLuma } from './luma.js';

function track(steps, { keep = () => true } = {}) {
  const draw = createRenderer();
  const rgba = new Uint32Array(240 * 160);
  const reader = createReader(grid);
  for (const f of walkFrames(steps)) {
    if (!keep(f.frame)) continue;
    draw(rgba, f.px, f.py, f.facing, f.leg, f.frame);
    reader.push(toLuma(rgba), f.frame / 60);
  }
  return reader.result();
}

for (const [name, options] of Object.entries({
  'clean 60 fps': {},
  '30 fps': { keep: (n) => n % 2 === 0 },
  '15 fps': { keep: (n) => n % 4 === 0 },
  'a 14-frame freeze': { keep: (n) => n < 300 || n > 313 },
})) {
  test(`reads: ${name}`, () => {
    const steps = encodeMessage('meet at 6', grid);
    const result = track(steps, options);
    assert.equal(result.text, 'meet at 6');
  });
}

test('finds the picture between black bars', () => {
  const frame = new Uint8Array(854 * 480).fill(16);
  for (let y = 0; y < 480; y++) frame.fill(150, y * 854 + 67, y * 854 + 787);
  assert.deepEqual(findPicture([frame], 854, 480), { x: 67, y: 0, w: 720, h: 480 });
});
