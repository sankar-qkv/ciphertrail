// Video frames -> steps -> message. No game and no map picture needed, only the grid.
import { DIRS, decodeMessage, openDirections } from './codec.js';

const W = 240;
const H = 160;
const TILE = 16;

/** Finds the picture inside black bars. frames: full-size luma arrays from across the clip. */
export function findPicture(frames, w, h) {
  const max = new Uint8Array(w * h);
  for (const f of frames) for (let i = 0; i < max.length; i++) if (f[i] > max[i]) max[i] = f[i];
  const LIT = 48;
  const lit = (n, len, at) => {
    let c = 0;
    for (let i = 0; i < len; i++) c += max[at(n, i)] > LIT;
    return c > len * 0.3;
  };
  const row = (y, x) => y * w + x;
  const col = (x, y) => y * w + x;
  let top = 0, bottom = h, left = 0, right = w;
  while (top < h && !lit(top, w, row)) top++;
  while (bottom > top && !lit(bottom - 1, w, row)) bottom--;
  while (left < w && !lit(left, h, col)) left++;
  while (right > left && !lit(right - 1, h, col)) right--;
  if (right - left < 120 || bottom - top < 80) return { x: 0, y: 0, w, h };
  return { x: left, y: top, w: right - left, h: bottom - top };
}

/** Averages the picture area down to 240x160. */
export function toGameSize(luma, w, rect) {
  const out = new Uint8Array(W * H);
  const edges = (n, start, size) =>
    Array.from({ length: n + 1 }, (_, i) => start + Math.round((i * size) / n));
  const xs = edges(W, rect.x, rect.w);
  const ys = edges(H, rect.y, rect.h);
  for (let y = 0; y < H; y++) {
    const y0 = ys[y], y1 = Math.max(y0 + 1, ys[y + 1]);
    for (let x = 0; x < W; x++) {
      const x0 = xs[x], x1 = Math.max(x0 + 1, xs[x + 1]);
      let sum = 0;
      for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) sum += luma[j * w + i];
      out[y * W + x] = sum / ((y1 - y0) * (x1 - x0));
    }
  }
  return out;
}

const POINTS = 1400;
const nearPlayer = (x, y) => x > 104 && x < 136 && y > 60 && y < 96;

// The sharpest pixels of a frame. Heavy compression freezes flat ground in place, so only
// edges show the real movement. Returned spread out, so any part of the list covers the screen.
function sharpPoints(f) {
  const edge = new Uint16Array(W * H);
  const count = new Uint32Array(512);
  for (let y = 2; y < H - 2; y++) {
    for (let x = 2; x < W - 2; x++) {
      if (nearPlayer(x, y)) continue;
      const i = y * W + x;
      const g = Math.abs(f[i + 1] - f[i - 1]) + Math.abs(f[i + W] - f[i - W]);
      edge[i] = g;
      count[g]++;
    }
  }
  let level = 511;
  for (let n = count[511]; level > 1 && n < POINTS; ) n += count[--level];
  const found = [];
  for (let i = 0; i < edge.length; i++) if (edge[i] >= level) found.push(i);
  const n = Math.min(found.length, POINTS * 2);
  const out = new Uint16Array(n);
  const hop = 389; // prime, so stepping by it visits every entry once
  for (let k = 0; k < n; k++) out[k] = found[Math.floor((((k * hop) % n) * found.length) / n)];
  return out;
}

// How badly `cur` matches `ref` if the camera moved by (dx, dy), judged at `points` of cur.
// Gives up early once a match is clearly worse than the best so far.
function mismatch(ref, cur, points, dx, dy, giveUp) {
  let sum = 0, n = 0;
  for (let k = 0; k < points.length; k++) {
    if ((k & 127) === 127 && n > 60 && sum / n > giveUp * 1.5 + 4) return Infinity;
    const i = points[k];
    const x = (i % W) + dx, y = ((i / W) | 0) + dy;
    if (x < 0 || x >= W || y < 0 || y >= H || nearPlayer(x, y)) continue;
    const d = Math.abs(cur[i] - ref[y * W + x]);
    sum += d < 60 ? d : 60; // cap, so animated tiles can't dominate
    n++;
  }
  return n > points.length * 0.3 ? sum / n : Infinity;
}

/** Feed frames in order with push(); path is the list of tiles visited, relative to the start. */
export function createTracker() {
  let ref = null;
  let refPos = { x: 0, y: 0 };
  let pos = { x: 0, y: 0 };
  let typical = 2;
  const tile = { x: 0, y: 0 };
  const path = [{ x: 0, y: 0 }];

  function search(cur, points, cx, cy, radius) {
    let best = { cost: mismatch(ref, cur, points, cx, cy, Infinity), dx: cx, dy: cy };
    for (let dy = cy - radius; dy <= cy + radius; dy++) {
      for (let dx = cx - radius; dx <= cx + radius; dx++) {
        // Tiny pull towards small moves, so repeating tiles don't cause a 16 px jump.
        const cost = mismatch(ref, cur, points, dx, dy, best.cost) + 0.01 * (Math.abs(dx - cx) + Math.abs(dy - cy));
        if (cost < best.cost) best = { cost, dx, dy };
      }
    }
    return best;
  }

  return {
    path,
    get pos() { return pos; },
    push(cur) {
      if (!ref) {
        ref = cur;
        return;
      }
      const cx = pos.x - refPos.x, cy = pos.y - refPos.y;
      const points = sharpPoints(cur);
      let best = search(cur, points, cx, cy, 6);
      if (best.cost > typical * 2 + 3) { // the video skipped: look further away
        const far = search(cur, points, cx, cy, 36);
        if (far.cost < best.cost * 0.7) best = far;
      }
      typical += (Math.min(best.cost, 20) - typical) * 0.05;
      const before = pos;
      pos = { x: refPos.x + best.dx, y: refPos.y + best.dy };

      let moved = false;
      for (const a of ['x', 'y']) {
        while (Math.abs(pos[a] - tile[a] * TILE) >= 11) {
          tile[a] += Math.sign(pos[a] - tile[a] * TILE);
          moved = true;
        }
      }
      if (moved) path.push({ ...tile });
      if (Math.abs(best.dx) + Math.abs(best.dy) >= 12) {
        ref = cur;
        // Walking along one axis leaves the other exactly on a tile, so correct any drift
        // there. Mid-turn both have just moved, so only an axis that is standing still counts.
        for (const [across, along] of [['x', 'y'], ['y', 'x']]) {
          const off = pos[across] - tile[across] * TILE;
          if (pos[across] === before[across] && pos[along] !== before[along] && Math.abs(off) <= 5) pos[across] -= off;
        }
        refPos = { ...pos };
      }
    },
  };
}

// Every shortest legal walk between two tiles, up to a limit.
function shortestWalks(grid, a, b, limit = 64) {
  let layer = [{ ...a, steps: '' }];
  const far = Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + 4;
  for (let n = 0; n <= far; n++) {
    const done = layer.filter((p) => p.x === b.x && p.y === b.y);
    if (done.length) return done.slice(0, limit).map((p) => p.steps);
    layer = layer.flatMap((p) =>
      Object.entries(DIRS)
        .map(([d, v]) => ({ x: p.x + v.dx, y: p.y + v.dy, steps: p.steps + d }))
        .filter((q) => grid.walkable(q.x, q.y) && Math.abs(q.x - b.x) + Math.abs(q.y - b.y) <= far - n));
    if (layer.length > 5000) return [];
  }
  return [];
}

/** Turns the tracked path into likely walks and returns the one whose checksum passes. */
export function readPath(path, grid, maxWalks = 2000) {
  const at = path
    .map((p) => ({ x: p.x + grid.start.x, y: p.y + grid.start.y }))
    .filter((p) => grid.walkable(p.x, p.y)); // drop impossible tiles
  let walks = [''];
  for (let i = 1; i < at.length; i++) {
    const options = shortestWalks(grid, at[i - 1], at[i]);
    if (!options.length) return { ok: false, reason: 'wall', steps: walks[0] };
    walks = walks.flatMap((w) => options.map((o) => w + o)).slice(0, maxWalks);
  }
  let first = null;
  for (const steps of walks) {
    const result = { ...decodeMessage(steps, grid), steps };
    if (result.ok) return result;
    first ??= result;
  }
  return first;
}

const PX_PER_SECOND = 60; // walking speed, in game pixels
const STEP_SECONDS = TILE / PX_PER_SECOND;

/**
 * Reads a whole video. push(frame, seconds) in order, then result().
 *
 * Two methods run side by side. The tracker follows the map pixel by pixel and copes with
 * pauses and skips. The step clock compares the picture before and after each step and only
 * asks "which of four ways?", which survives much heavier compression. The checksum decides,
 * and also tells which of the known worlds the walk belongs to.
 */
export function createReader(...grids) {
  const tracker = createTracker();
  const votes = []; // per step: how badly each direction fits
  let start = null; // when the first step began
  let before = null; // { frame, points, at } at the last step boundary
  let last = null;

  function fit(a, b, d) {
    // The frames may be a little early or late, so allow some slack.
    const slack = 2 + Math.ceil((a.gap + b.gap) * PX_PER_SECOND * 0.5);
    let best = 60;
    for (let along = TILE - slack; along <= TILE + slack; along++) {
      for (let across = -slack; across <= slack; across++) {
        const dx = d.dx ? d.dx * along : across;
        const dy = d.dy ? d.dy * along : across;
        // Check edges of both frames, so a frozen patch in one can't win by itself.
        const cost = (mismatch(a.frame, b.frame, b.points, dx, dy, Infinity) + mismatch(b.frame, a.frame, a.points, -dx, -dy, Infinity)) / 2;
        const off = 0.05 * (Math.abs(along - TILE) + Math.abs(across));
        if (cost + off < best) best = cost + off;
      }
    }
    return best;
  }

  return {
    push(frame, seconds) {
      const gap = last === null ? 0 : seconds - last;
      last = seconds;
      tracker.push(frame);
      before ??= { frame, points: sharpPoints(frame), gap: 0 };
      if (start === null) {
        if (tracker.path.length < 2) return;
        start = seconds - Math.max(Math.abs(tracker.pos.x), Math.abs(tracker.pos.y)) / PX_PER_SECOND;
      }
      if (seconds < start + (votes.length + 1) * STEP_SECONDS - gap / 2) return;
      const now = { frame, points: sharpPoints(frame), gap };
      votes.push(Object.fromEntries(Object.entries(DIRS).map(([name, d]) => [name, fit(before, now, d)])));
      before = now;
    },
    result() {
      const tracked = grids.map((grid) => readPath(tracker.path, grid));
      const ok = tracked.find((r) => r.ok);
      if (ok) return ok;
      for (const grid of grids) {
        const clocked = readVotes(votes, grid);
        if (clocked.ok) return clocked;
      }
      return tracked[0];
    },
  };
}

// Finds the legal walks that fit the votes best, and returns the first whose checksum passes.
function readVotes(votes, grid, width = 400) {
  let walks = [{ x: grid.start.x, y: grid.start.y, steps: '', cost: 0 }];
  for (const vote of votes) {
    const next = [];
    for (const w of walks) {
      for (const d of openDirections(grid, w.x, w.y)) {
        next.push({ x: w.x + DIRS[d].dx, y: w.y + DIRS[d].dy, steps: w.steps + d, cost: w.cost + vote[d] });
      }
    }
    walks = next.sort((a, b) => a.cost - b.cost).slice(0, width);
    // The message may already be complete; what follows is only the still ending.
    const done = decodeMessage(walks[0].steps, grid);
    if (done.ok) return { ...done, steps: walks[0].steps };
  }
  for (const { steps } of walks) {
    const result = decodeMessage(steps, grid);
    if (result.ok) return { ...result, steps };
  }
  return { ok: false, reason: 'checksum', steps: walks[0].steps };
}
