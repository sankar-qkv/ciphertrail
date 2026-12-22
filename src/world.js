// The site's own world: a small town, its routes, a mountain and a lake.
// It moves like a handheld game: 240x160 screen, 16 px tiles, 1 px per frame, player centred.
import { COLOURS, PEOPLE, TILES } from './tiles.js';

export const SCREEN = { w: 240, h: 160 };
export const FPS = 60;
export const FRAMES_PER_TILE = 16;
const TILE = 16;
const MARGIN = 8; // forest drawn past the map edge
const PLAYER = { x: 112, y: 72 }; // screen position of the player's tile
const WIDTH = 46;
const HEIGHT = 44;

// Ground: . grass  , path  " tall grass  1 2 3 flowers  ~ water  = dock
// Trees:  T round  P pine
const ground = Array.from({ length: HEIGHT }, () => Array(WIDTH).fill('.'));
const solid = Array.from({ length: HEIGHT }, () => Array(WIDTH).fill(false));
const things = []; // { x, y, tile } drawn over the ground, or { x, y, person, facing }

const fill = (c, x, y, w = 1, h = 1) => {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) ground[j][i] = c;
};
const put = (tile, x, y, blocks = true) => {
  things.push({ x, y, tile });
  if (blocks) solid[y][x] = true;
};
// Stretches a 3-wide piece of the tile sheet to any width.
const wide = (sx, sy, rows, x, y, w) => {
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < w; i++) put(`${sx + (i === 0 ? 0 : i === w - 1 ? 2 : 1)},${sy + j}`, x + i, y + j);
  }
};
const house = (style, colour, x, y, w, door) => {
  const sy = colour * 6; // red, blue, green, orange
  wide(style === 'flat' ? 19 : 23, sy, 5, x, y, w);
  for (let i = 1; i < w - 1; i++) {
    if (i === door) put(`22,${sy + 4}`, x + i, y + 4);
    else if (i !== door + 1 || w > 5) put(`${style === 'flat' ? 22 : 26},${sy + 2}`, x + i, y + 3);
  }
};
const fence = (x, y, w, h, gap) => {
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const edge = i === 0 || i === w - 1 || j === 0 || j === h - 1;
      if (!edge || (j === h - 1 && i === gap)) continue;
      put(`${i === 0 ? 16 : i === w - 1 ? 18 : 17},${j === 0 ? 3 : j === h - 1 ? 5 : 4}`, x + i, y + j);
    }
  }
};

// The forest around everything
fill('T', 0, 0, WIDTH, 2);
fill('T', 0, HEIGHT - 2, WIDTH, 2);
fill('T', 0, 0, 2, HEIGHT);
fill('T', WIDTH - 2, 0, 2, HEIGHT);

// Roads
fill(',', 4, 22, 38, 2);
fill(',', 22, 7, 2, 27);
fill(',', 8, 32, 30, 2);
fill(',', 14, 20, 1, 2);
fill(',', 30, 20, 1, 2);
fill(',', 13, 31);
fill(',', 31, 31);

// Town
house('flat', 0, 12, 15, 5, 2);
house('gable', 1, 28, 15, 5, 2);
house('gable', 2, 11, 26, 5, 2);
house('flat', 3, 29, 26, 5, 2);
fence(5, 15, 6, 5, 3);
fill('1', 6, 16, 4, 1);
fill('3', 6, 17, 4, 1);
fill('2', 34, 17, 5, 2);
fill('1', 18, 25, 3, 2);
fill('3', 25, 25, 3, 2);
fill('2', 18, 18, 3, 2);
for (const [t, x, y] of [
  ['7,8', 13, 20], ['8,8', 15, 20], ['7,9', 29, 20], ['8,9', 31, 20], ['7,10', 12, 31], ['8,10', 32, 31],
  ['4,0', 21, 21], ['4,0', 24, 9], ['4,0', 27, 35], ['3,3', 25, 21], ['2,0', 26, 24], ['3,0', 27, 24],
  ['4,1', 34, 19], ['4,3', 35, 19], ['4,2', 36, 19], ['4,1', 9, 25], ['4,3', 9, 27], ['4,2', 9, 29],
]) put(t, x, y);

// Mountain and cave at the end of the north road
wide(7, 0, 3, 15, 4, 16);
put('11,1', 22, 6);
for (const [t, x, y] of [['0,3', 13, 6], ['2,3', 32, 5], ['1,3', 18, 9], ['2,3', 28, 9]]) put(t, x, y);

// Routes
fill('"', 4, 5, 8, 6);
fill('"', 34, 5, 8, 6);
fill('"', 4, 35, 10, 5);
fill('"', 17, 36, 4, 4);
fill('T', 13, 9, 1, 3);
fill('T', 32, 9, 1, 3);
fill('P', 5, 12, 5, 2);
fill('P', 35, 12, 5, 2);
fill('P', 4, 26, 2, 4);
fill('P', 38, 26, 3, 3);
fill('T', 16, 12, 3, 2);
fill('T', 27, 12, 3, 2);
fill('T', 15, 36, 1, 4);
fill('T', 20, 28, 1, 2);
fill('T', 25, 28, 1, 2);

// Lake
fill('~', 28, 36, 13, 5);
fill('.', 28, 36);
fill('.', 40, 40);
fill(',', 33, 34, 1, 2);
fill('=', 33, 36, 1, 3);
put('0,30', 30, 38);
put('0,30', 38, 37);

// Townspeople, who stand still so they never block a walk
for (const [person, x, y, facing] of [['ada', 17, 21, 'D'], ['ben', 34, 24, 'L'], ['cho', 32, 35, 'D']]) {
  things.push({ x, y, person, facing });
  solid[y][x] = true;
}

export const grid = {
  width: WIDTH,
  height: HEIGHT,
  start: { x: 22, y: 22 },
  walkable: (x, y) => '.,"123='.includes(ground[y]?.[x] ?? 'T') && !solid[y][x],
};

// Evening light, matching the intro: everything leans purple, and the windows are lit.
const EVENING = [[0.55, 38], [0.42, 18], [0.5, 62]];
const PEOPLE_LIGHT = [[0.96, 4], [0.86, 2], [0.9, 12]]; // people stay bright enough to spot
const WINDOW = 0x00eaea;
const pixel = (hex, light) => {
  const [r, g, b] = [hex >> 16, (hex >> 8) & 255, hex & 255].map((v, i) => Math.round(v * light[i][0] + light[i][1]));
  return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
};
const rgb = (hex) => pixel(hex, EVENING);
const GRASSES = new Set(['0,0', '5,0', '5,1'].flatMap((name) => [...TILES[name]]));
export const colours = COLOURS.map((hex, n) => {
  if (hex === WINDOW) return 0xff73d8ff;
  // Grass turns indigo, and keeps its light and dark flecks.
  const g = (hex >> 8) & 255;
  return GRASSES.has(n) ? pixel((g << 16) | (g << 8) | g, [[0.4, 4], [0.34, 6], [0.56, 34]]) : rgb(hex);
});
const skins = COLOURS.map((hex) => pixel(hex, PEOPLE_LIGHT));
const GRASS = '0,0';
const at = (x, y) => ground[y]?.[x] ?? 'T';

// The tile drawn for the ground at (x, y), out of the four animation frames.
function groundTile(x, y, frame) {
  const c = at(x, y);
  switch (c) {
    case ',': return '1,0';
    case '"': return at(x, y + 1) === '"' ? '5,0' : '5,1';
    case '1': case '2': case '3': return `${frame},${4 + Number(c)}`;
    case '~': return `${frame},28`;
    case '=': return '3,29';
    case 'T': return at(x, y - 1) !== 'T' ? '0,1' : at(x, y + 1) === 'T' ? '1,2' : '0,2';
    case 'P': return at(x, y - 1) !== 'P' ? '2,1' : at(x, y + 1) === 'P' ? '3,1' : '2,2';
    default: return GRASS;
  }
}

const BANK = [rgb(0x3e3e3e), rgb(0xb58a62), rgb(0xcfa47a), rgb(0x7cc4ee)];
// Softens the edge between two kinds of ground. Returns a colour, or 0 to keep the tile's own.
function edgeColour(x, y, i, j) {
  const c = at(x, y);
  if (c !== ',' && c !== '~') return 0;
  const same = (dx, dy) => at(x + dx, y + dy) === c || at(x + dx, y + dy) === '=';
  const up = same(0, -1) ? 99 : j, down = same(0, 1) ? 99 : 15 - j;
  const left = same(-1, 0) ? 99 : i, right = same(1, 0) ? 99 : 15 - i;
  const side = Math.min(left, right, down);
  if (c === ',') {
    const near = Math.min(side, up);
    const corner = Math.min(left, right) + Math.min(up, down) < 5;
    return near === 0 || corner || (near === 1 && (i * 5 + j * 3) % 7 < 3) ? colours[TILES[GRASS][j * 16 + i]] : 0;
  }
  if (Math.min(left, right) + Math.min(up, down) < 4) return colours[TILES[GRASS][j * 16 + i]];
  if (up < 6) return up === 0 || up === 5 ? BANK[0] : BANK[up < 3 ? 2 : 1];
  if (up === 6) return BANK[3];
  if (side < 3) return side === 0 ? BANK[0] : side === 1 ? BANK[2] : BANK[0];
  return 0;
}

function drawPerson(out, width, name, facing, step, x0, y0) {
  const from = ('DULR'.indexOf(facing) * 4 + step) * 320;
  for (let k = 0; k < 320; k++) {
    const c = PEOPLE[name][from + k];
    if (c) out[(y0 + (k >> 4)) * width + x0 + (k & 15)] = skins[c];
  }
}

// The whole map, drawn once for each of the four animation frames.
let sheets;
export function drawSheets() {
  const w = (WIDTH + 2 * MARGIN) * TILE;
  const h = (HEIGHT + 2 * MARGIN) * TILE;
  return [0, 1, 2, 3].map((frame) => {
    const sheet = new Uint32Array(w * h);
    const stamp = (tile, x, y) => {
      const corner = (y + MARGIN) * TILE * w + (x + MARGIN) * TILE;
      for (let k = 0; k < 256; k++) if (tile[k]) sheet[corner + (k >> 4) * w + (k & 15)] = colours[tile[k]];
    };
    for (let y = -MARGIN; y < HEIGHT + MARGIN; y++) {
      for (let x = -MARGIN; x < WIDTH + MARGIN; x++) {
        stamp(TILES[GRASS], x, y);
        stamp(TILES[groundTile(x, y, frame)], x, y);
        for (let k = 0; k < 256; k++) {
          const c = edgeColour(x, y, k & 15, k >> 4);
          if (c) sheet[((y + MARGIN) * TILE + (k >> 4)) * w + (x + MARGIN) * TILE + (k & 15)] = c;
        }
      }
    }
    for (const t of things) {
      if (t.tile) stamp(TILES[t.tile], t.x, t.y);
      else drawPerson(sheet, w, t.person, t.facing, 0, (t.x + MARGIN) * TILE, (t.y + MARGIN) * TILE - 6);
    }
    return sheet;
  });
}

/** Returns draw(out, px, py, facing, leg, frame), where out is a 240x160 Uint32Array of RGBA. */
export function createRenderer() {
  sheets ??= drawSheets();
  const w = (WIDTH + 2 * MARGIN) * TILE;
  return (out, px, py, facing, leg, frame) => {
    const sheet = sheets[(frame >> 4) & 3];
    const left = px + MARGIN * TILE - PLAYER.x;
    const top = py + MARGIN * TILE - PLAYER.y;
    for (let y = 0; y < SCREEN.h; y++) {
      const from = (top + y) * w + left;
      out.set(sheet.subarray(from, from + SCREEN.w), y * SCREEN.w);
    }
    drawPerson(out, SCREEN.w, 'hero', facing, [0, 1, 3][leg], PLAYER.x, PLAYER.y - 6);
    // Tall grass hides the feet.
    if (at((px + 8) >> 4, (py + 12) >> 4) === '"') {
      for (let y = PLAYER.y + 9; y < PLAYER.y + 14; y++) {
        const from = (top + y) * w + left + PLAYER.x + 2;
        out.set(sheet.subarray(from, from + 12), y * SCREEN.w + PLAYER.x + 2);
      }
    }
  };
}

/** Yields { px, py, facing, leg, frame } for every frame of a walk, with a pause at each end. */
export function* walkFrames(steps, { still = 30 } = {}) {
  let px = grid.start.x * TILE;
  let py = grid.start.y * TILE;
  let facing = 'D';
  let frame = 0;
  for (let i = 0; i < still; i++) yield { px, py, facing, leg: 0, frame: frame++ };
  for (let n = 0; n < steps.length; n++) {
    facing = steps[n];
    for (let i = 0; i < FRAMES_PER_TILE; i++) {
      px += (facing === 'R') - (facing === 'L');
      py += (facing === 'D') - (facing === 'U');
      yield { px, py, facing, leg: i < 8 ? 1 + (n & 1) : 0, frame: frame++ };
    }
  }
  for (let i = 0; i < still; i++) yield { px, py, facing, leg: 0, frame: frame++ };
}

export const frameCount = (steps, still = 30) => steps.length * FRAMES_PER_TILE + 2 * still;
