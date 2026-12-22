import test from 'node:test';
import assert from 'node:assert/strict';
import { DIRS, SIGNALS, bitsToSteps, decodeMessage, encodeMessage, openDirections, stepsToBits } from '../src/codec.js';
import { grid } from '../src/world.js';

const open = { start: { x: 0, y: 0 }, walkable: () => true };
const randomText = (n) => Array.from({ length: n }, () => String.fromCharCode(32 + Math.floor(Math.random() * 95))).join('');

test('the letter h walks down, left, left, up', () => {
  assert.equal(bitsToSteps('01101000', open), 'DLLU');
  assert.equal(stepsToBits('DLLU', open), '01101000');
});

test('2,000 random messages come back exactly', () => {
  for (let i = 0; i < 2000; i++) {
    const text = randomText(1 + Math.floor(Math.random() * 40));
    assert.deepEqual(decodeMessage(encodeMessage(text, grid), grid), { ok: true, text });
  }
});

test('emoji, accents and the longest message work', () => {
  for (const text of ['héllo 👋🏽', '\uFEFFx', 'a'.repeat(255)]) assert.equal(decodeMessage(encodeMessage(text, grid), grid).text, text);
  assert.throws(() => encodeMessage('a'.repeat(256), grid), /too long/);
  assert.throws(() => encodeMessage('', grid));
});

test('a changed, missing or extra step never shows a wrong message', () => {
  for (let i = 0; i < 3000; i++) {
    const steps = encodeMessage(randomText(16), grid);
    const at = Math.floor(Math.random() * steps.length);
    const other = 'UDLR'[Math.floor(Math.random() * 4)];
    const bad = [steps.slice(0, at) + other + steps.slice(at + 1), steps.slice(0, at) + steps.slice(at + 1),
      steps.slice(0, at) + other + steps.slice(at)][i % 3];
    const result = decodeMessage(bad, grid);
    if (result.ok) assert.equal(result.text, decodeMessage(steps, grid).text); // harmless padding step
  }
});

test('the start tile fits both signals and nowhere on the map is a trap', () => {
  assert.equal(openDirections(grid, grid.start.x, grid.start.y).length, 4);
  for (const signal of Object.values(SIGNALS)) assert.notEqual(stepsToBits(signal, grid), null);
  const seen = new Set();
  const queue = [grid.start];
  while (queue.length) {
    const { x, y } = queue.pop();
    if (seen.has(`${x},${y}`)) continue;
    seen.add(`${x},${y}`);
    const dirs = openDirections(grid, x, y);
    assert.ok(dirs.length >= 1);
    // A dead end must lead back to a tile with a real choice.
    if (dirs.length === 1) assert.ok(openDirections(grid, x + DIRS[dirs[0]].dx, y + DIRS[dirs[0]].dy).length > 1);
    for (const d of dirs) queue.push({ x: x + DIRS[d].dx, y: y + DIRS[d].dy });
  }
  assert.ok(seen.size > 400);
});
