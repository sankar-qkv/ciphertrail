// Message <-> steps. Both sides need the same grid:
//   { width, height, start: {x, y}, walkable(x, y) }
//
// Open directions are listed in the order up, down, left, right. With
//   4 open: 00 01 10 11      3 open: 0 10 11      2 open: 0 1      1 open: no bits
// Every legal step has a meaning, so a free walk can always be decoded too.

export const DIRS = {
  U: { dx: 0, dy: -1 },
  D: { dx: 0, dy: 1 },
  L: { dx: -1, dy: 0 },
  R: { dx: 1, dy: 0 },
};
const ORDER = ['U', 'D', 'L', 'R'];
const CODES = { 1: [''], 2: ['0', '1'], 3: ['0', '10', '11'], 4: ['00', '01', '10', '11'] };

// Fixed opening steps that tell Read what kind of video this is.
// Each one ends back on the start tile.
export const SIGNALS = { write: 'UDUD', play: 'LRLR' };
export const MAX_BYTES = 255;

export function openDirections(grid, x, y) {
  return ORDER.filter((d) => grid.walkable(x + DIRS[d].dx, y + DIRS[d].dy));
}

export function crc32(bytes) {
  let crc = ~0;
  for (const b of bytes) {
    crc ^= b;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}

export function bitsToSteps(bits, grid, from = grid.start) {
  let { x, y } = from;
  let steps = '';
  const limit = bits.length * 20 + 1000;
  for (let i = 0; i < bits.length; ) {
    const open = openDirections(grid, x, y);
    if (!open.length || steps.length > limit) throw new Error('The walk got stuck on this map.');
    const codes = CODES[open.length];
    // Past the end of the message, missing bits count as 0.
    const next = (bits.slice(i, i + 2) + '00').slice(0, 2);
    const pick = codes.findIndex((c) => next.startsWith(c));
    i += codes[pick].length;
    steps += open[pick];
    x += DIRS[open[pick]].dx;
    y += DIRS[open[pick]].dy;
  }
  return steps;
}

/** Returns null if the walk goes through a wall. */
export function stepsToBits(steps, grid, from = grid.start) {
  let { x, y } = from;
  let bits = '';
  for (const s of steps) {
    const open = openDirections(grid, x, y);
    const pick = open.indexOf(s);
    if (pick < 0) return null;
    bits += CODES[open.length][pick];
    x += DIRS[s].dx;
    y += DIRS[s].dy;
  }
  return bits;
}

export function encodeMessage(text, grid) {
  const message = new TextEncoder().encode(text);
  if (!message.length) throw new Error('Type a message first.');
  if (message.length > MAX_BYTES) throw new Error(`That message is too long (limit ${MAX_BYTES} bytes).`);
  const body = [message.length, ...message];
  const crc = crc32(body);
  const bytes = [...body, crc >>> 24, (crc >>> 16) & 255, (crc >>> 8) & 255, crc & 255];
  const bits = bytes.map((b) => b.toString(2).padStart(8, '0')).join('');
  return SIGNALS.write + bitsToSteps(bits, grid);
}

/** { ok: true, text } or { ok: false, reason: 'signal' | 'wall' | 'short' | 'checksum' } */
export function decodeMessage(steps, grid) {
  if (!steps.startsWith(SIGNALS.write)) return { ok: false, reason: 'signal' };
  const bits = stepsToBits(steps.slice(SIGNALS.write.length), grid);
  if (bits === null) return { ok: false, reason: 'wall' };
  const byte = (i) => parseInt(bits.slice(i * 8, i * 8 + 8), 2);
  const size = bits.length >= 8 ? byte(0) + 5 : Infinity;
  if (bits.length < size * 8) return { ok: false, reason: 'short' };
  const bytes = Array.from({ length: size }, (_, i) => byte(i));
  const body = bytes.slice(0, -4);
  const crc = bytes.slice(-4).reduce((n, b) => n * 256 + b, 0);
  if (body.length < 2 || crc32(body) !== crc) return { ok: false, reason: 'checksum' };
  try {
    return { ok: true, text: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(new Uint8Array(body.slice(1))) };
  } catch {
    return { ok: false, reason: 'checksum' };
  }
}
