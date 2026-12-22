// The intro screen: someone walking home at dusk, and a logo that decodes itself.
// Every letter starts out as the four steps that spell it, then turns into the letter.
import { COLOURS, PEOPLE, TILES } from './tiles.js';
import { colours } from './world.js';

const LOOP = 240; // the mountains repeat after this many pixels
const CELL = 3; // the lettering is drawn in 3 px blocks
const LETTERS = {
  C: '.#####. ####### ##...## ##..... ##..... ##...## ####### .#####.',
  I: '##### ##### .###. .###. .###. .###. ##### #####',
  P: '######. ####### ##...## ##...## ####### ######. ##..... ##.....',
  H: '##...## ##...## ##...## ####### ####### ##...## ##...## ##...##',
  E: '####### ####### ##..... ######. ######. ##..... ####### #######',
  R: '######. ####### ##...## ##..### ######. ##.###. ##..### ##...##',
  T: '####### ####### ..###.. ..###.. ..###.. ..###.. ..###.. ..###..',
  A: '.#####. ####### ##...## ##...## ####### ####### ##...## ##...##',
  L: '##..... ##..... ##..... ##..... ##..... ##..... ####### #######',
};
const ARROW = ['..#..', '.###.', '#####', '..#..', '..#..']; // pointing up
const SKY = ['#15102e', '#1d1540', '#2c1c55', '#442763', '#69346b', '#97466a', '#c9605a', '#ee8a4c'];

const sheet = (w, h, paint) => {
  const c = new OffscreenCanvas(w, h);
  paint(c.getContext('2d'));
  return c;
};

// Turns palette art into a picture, washed with evening light.
function picture(art, from, w, h, wash) {
  return sheet(w, h, (ctx) => {
    const image = ctx.createImageData(w, h);
    for (let k = 0; k < w * h; k++) {
      const n = art[from + k];
      if (!n) continue;
      const hex = COLOURS[n];
      const rgb = [hex >> 16, (hex >> 8) & 255, hex & 255].map((v, i) => v * wash[i][0] + wash[i][1]);
      image.data.set([...rgb, 255], k * 4);
    }
    ctx.putImageData(image, 0, 0);
  });
}
// A tree without the grass behind it: everything outside its dark outline is cleared.
function tree(top, bottom) {
  const art = Uint8Array.from([...TILES[top], ...TILES[bottom]]);
  const outline = (n) => Math.max(COLOURS[n] >> 16, (COLOURS[n] >> 8) & 255, COLOURS[n] & 255) < 80;
  const todo = [];
  for (let y = 0; y < 32; y++) todo.push([0, y], [15, y]);
  for (let x = 0; x < 16; x++) todo.push([x, 0], [x, 31]);
  const leaves = new Set([...TILES[top]].filter((n) => !TILES['0,0'].includes(n)));
  while (todo.length) {
    const [x, y] = todo.pop();
    const k = y * 16 + x;
    if (x < 0 || x > 15 || y < 0 || y > 31 || !art[k] || outline(art[k]) || leaves.has(art[k])) continue;
    art[k] = 0;
    todo.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  return picture(art, 0, 16, 32, DARK);
}
// A ground tile in the same evening colours as the town.
const ground = (name) => sheet(16, 16, (ctx) => {
  const image = ctx.createImageData(16, 16);
  new Uint32Array(image.data.buffer).set(Array.from(TILES[name], (n) => (n ? colours[n] : 0)));
  ctx.putImageData(image, 0, 0);
});
const DARK = [[0.22, 20], [0.2, 12], [0.3, 40]];
const WARM = [[1, 0], [0.92, 0], [0.92, 8]];

function paintSky(ctx, W, H) {
  const band = Math.ceil((H - 48) / SKY.length);
  SKY.forEach((colour, i) => {
    ctx.fillStyle = colour;
    ctx.fillRect(0, i * band, W, H);
    // Two rows of dots blend each band into the one above.
    for (let x = 0; x < W; x += 4) {
      ctx.fillRect(x, i * band - 1, 2, 1);
      if (i) ctx.fillRect(x + 2, i * band - 3, 1, 1);
    }
  });
  let s = 11;
  for (let i = 0; i < (W * H) / 830; i++) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    const x = (s >>> 8) % W;
    const y = (s >>> 18) % Math.round(H * 0.41);
    ctx.fillStyle = i % 5 ? '#6d5aa8' : '#fbf6e4';
    ctx.fillRect(x, y, 1, 1);
  }
  // Moon
  for (let y = -11; y <= 11; y++) {
    for (let x = -11; x <= 11; x++) {
      const d = x * x + y * y;
      if (d > 118) continue;
      const crater = (x + 4) ** 2 + (y + 3) ** 2 < 8 || (x - 3) ** 2 + (y - 4) ** 2 < 11 || (x - 5) ** 2 + (y + 5) ** 2 < 3;
      ctx.fillStyle = crater ? '#d9c6b8' : '#fff0cf';
      ctx.fillRect(W - 26 + x, 26 + y, 1, 1);
    }
  }
}

// A mountain range
const range = (base, height, colour, lit, peaks) => sheet(LOOP, 160, (ctx) => {
  for (let x = 0; x < LOOP; x++) {
    let top = 0, slope = 0;
    for (const [at, size] of peaks) {
      const away = ((x - at + LOOP * 1.5) % LOOP) - LOOP / 2;
      const h = size * height - Math.abs(away) * 0.8 - ((x * 7) % 5 < 2 ? 1 : 0);
      if (h > top) { top = h; slope = away; }
    }
    const y = Math.round(base - top);
    ctx.fillStyle = colour;
    ctx.fillRect(x, y, 1, 160 - y);
    if (slope > 0) {
      ctx.fillStyle = lit;
      ctx.fillRect(x, y, 1, Math.max(0, Math.round(top * 0.4 - (slope % 4))));
    }
  }
});

function letterMask(name) {
  const rows = LETTERS[name].split(' ');
  return { w: rows[0].length * CELL, on: (x, y) => rows[Math.floor(y / CELL)]?.[Math.floor(x / CELL)] === '#' };
}

// Each letter has a dark backing (outline and depth) and a lit face.
function letterArt(name) {
  const { w, on } = letterMask(name);
  const back = sheet(w + 6, 34, (ctx) => {
    for (const [colour, grow, depth] of [['#0b0818', 2, 6], ['#6b2a5c', 0, 4]]) {
      ctx.fillStyle = colour;
      for (let y = 0; y < 24; y++) {
        for (let x = 0; x < w; x++) if (on(x, y)) ctx.fillRect(x + 3 - grow, y + 3 - grow, 1 + 2 * grow, 1 + grow + Math.max(grow, depth));
      }
    }
  });
  const face = sheet(w + 6, 34, (ctx) => {
    for (let y = 0; y < 24; y++) {
      for (let x = 0; x < w; x++) {
        if (!on(x, y)) continue;
        const blend = (x + y) % 2;
        let colour = y + blend < 9 ? '#ffe08a' : y + blend < 17 ? '#ffb43c' : '#ff8a2b';
        if (!on(x, y - 1)) colour = '#fffbe8';
        else if (!on(x, y + 1) || !on(x + 1, y)) colour = '#d95f1e';
        ctx.fillStyle = colour;
        ctx.fillRect(x + 3, y + 3, 1, 1);
      }
    }
  });
  return { w, back, face };
}

function drawArrow(ctx, d, x, y, colour) {
  ctx.fillStyle = colour;
  for (let j = 0; j < 5; j++) {
    for (let i = 0; i < 5; i++) {
      const [a, b] = { U: [i, j], D: [i, 4 - j], L: [j, i], R: [j, 4 - i] }[d];
      if (ARROW[b][a] === '#') ctx.fillRect(x + i, y + j, 1, 1);
    }
  }
}

const stepsOf = (letter) => [6, 4, 2, 0].map((n) => 'UDLR'[(letter.charCodeAt(0) >> n) & 3]);

/**
 * Animates the canvas for as long as visible() is true. The scene fits any shape of canvas:
 * the ground sits at the bottom, the logo at the top, and tall screens just get more sky.
 */
export function createTitle(canvas, visible, calm) {
  const ctx = canvas.getContext('2d', { alpha: false });
  let W = 0, H = 0, sky;
  function fit() {
    const wide = canvas.clientWidth, high = canvas.clientHeight;
    const scale = Math.min(wide / (wide < high ? 190 : 240), high / 160);
    const w = Math.ceil(wide / scale), h = Math.ceil(high / scale);
    if (!wide || (w === W && h === H)) return;
    canvas.width = W = w;
    canvas.height = H = h;
    sky = sheet(W, H, (c) => paintSky(c, W, H));
    // The menu is laid out in the same pixels as the picture.
    canvas.parentElement.style.setProperty('--px', `${scale}px`);
    canvas.parentElement.style.setProperty('--drop', drop());
  }
  const drop = () => Math.round((H - 160) * 0.22);
  const far = range(126, 46, '#4a2a62', '#7d3f69', [[20, 0.8], [66, 0.5], [118, 1], [168, 0.65], [214, 0.9]]);
  const near = range(134, 30, '#2b1c4e', '#432a62', [[0, 0.7], [44, 1], [92, 0.6], [150, 1.05], [200, 0.8]]);
  const grass = ground('0,0');
  const path = ground('1,0');
  const pine = tree('2,1', '2,2');
  const oak = tree('0,1', '0,2');
  const flowers = [0, 1, 2, 3].map((n) => ground(`${n},5`));
  const walker = [0, 1, 2, 3].map((n) => picture(PEOPLE.hero, (12 + n) * 320, 16, 20, WARM));
  const art = Object.fromEntries(Object.keys(LETTERS).map((n) => [n, letterArt(n)]));

  const logo = [];
  for (const [word, y] of [['CIPHER', 9], ['TRAIL', 38]]) {
    let x = 52;
    for (const name of word) {
      logo.push({ name, x, y, steps: stepsOf(name) });
      x += art[name].w + 3;
    }
  }
  let start = null;

  function draw(seconds) {
    const walked = calm ? 0 : seconds * 30;
    const scroll = Math.floor(walked);
    ctx.drawImage(sky, 0, 0);
    for (const [hills, speed] of [[far, 0.1], [near, 0.25]]) {
      for (let x = -(Math.floor(walked * speed) % LOOP); x < W; x += LOOP) ctx.drawImage(hills, x, H - 160);
    }
    // From here down, 0 is the top of a 160 px strip at the bottom of the screen.
    ctx.setTransform(1, 0, 0, 1, 0, H - 160);
    const first = Math.floor(scroll / 16);
    for (let i = first; i <= first + W / 16 + 1; i++) {
      const x = i * 16 - scroll;
      ctx.drawImage(grass, x, 128);
      ctx.drawImage(path, x, 138);
      ctx.drawImage(i % 7 === 2 ? flowers[(scroll >> 4) & 3] : grass, x, 152);
      // Trees behind the path, in clumps that never line up into a fence
      const kind = [1, 1, 0, 2, 0, 0, 1, 2, 2, 0, 1, 0, 0][i % 13];
      if (kind) ctx.drawImage(kind === 1 ? pine : oak, x, 101 + (i % 3) * 2);
    }
    ctx.fillStyle = '#2b1c4e';
    ctx.fillRect(0, 137, W, 1);

    // Footprints fill in behind the walker.
    const x = Math.round(W / 2 - 8);
    ctx.fillStyle = '#4d3350';
    for (let n = Math.floor((scroll + x + 2) / 9); n * 9 - scroll > -4; n--) ctx.fillRect(n * 9 - scroll, n % 2 ? 145 : 148, 3, 2);
    ctx.drawImage(walker[calm ? 0 : Math.floor(seconds * 7) % 4], x, 129);

    ctx.setTransform(1, 0, 0, 1, Math.round((W - 240) / 2), drop());

    // The logo, decoded one letter at a time
    const ready = calm ? logo.length : Math.floor((seconds - 0.7) / 0.13);
    logo.forEach((l, i) => i < ready && ctx.drawImage(art[l.name].back, l.x - 3, l.y - 3));
    logo.forEach((l, i) => {
      if (i < ready) return ctx.drawImage(art[l.name].face, l.x - 3, l.y - 3);
      const left = l.x + (art[l.name].w - 13) / 2;
      l.steps.forEach((d, n) => {
        if (seconds * 14 > i + n) drawArrow(ctx, d, left + (n % 2) * 8, l.y + 5 + (n >> 1) * 8, i === ready ? '#fffbe8' : '#ff8a2b');
      });
    });
    // ...and a trail leading off from the last letter
    const prints = calm ? 6 : Math.min(6, Math.floor((seconds - 2.2) / 0.12));
    for (let n = 0; n < prints; n++) {
      ctx.fillStyle = '#0b0818';
      ctx.fillRect(168 + n * 9, n % 2 ? 52 : 57, 6, 5);
      ctx.fillStyle = '#ffb43c';
      ctx.fillRect(169 + n * 9, n % 2 ? 53 : 58, 4, 3);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  function loop(now) {
    requestAnimationFrame(loop);
    if (!visible()) return;
    fit();
    if (!sky) return;
    start ??= now;
    draw((now - start) / 1000);
  }
  requestAnimationFrame(loop);
}
