import { SIGNALS, encodeMessage } from './codec.js';
import { FPS, frameCount, grid } from './world.js';
import { createScreen, makeVideo, readVideo } from './video.js';
import { createWalker } from './walker.js';
import { createTitle } from './title.js';

const $ = (id) => document.getElementById(id);
const canvas = $('screen');
const show = createScreen(canvas);
const pad = document.querySelector('.dpad');
const boxes = document.querySelectorAll('dialog');
const openNow = () => document.querySelector('dialog[open]');
const walker = createWalker(show, pad, () => openNow() !== null);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let busy = false;
let atTitle = true; // Back returns to the menu until someone chooses to walk around

// Types text out like a game does. Screen readers get the whole line at once.
let typing;
function typeOut(el, text) {
  clearInterval(typing);
  el.setAttribute('aria-label', text);
  if (calm) {
    el.textContent = text;
    return;
  }
  const letters = [...text];
  let n = 0;
  el.textContent = '';
  typing = setInterval(() => {
    el.textContent = letters.slice(0, ++n).join('');
    if (n >= letters.length) clearInterval(typing);
  }, 28);
}

const choices = (box) =>
  [...box.querySelectorAll('textarea, input, a[href], button')].filter((el) => el.offsetParent);

function closeBoxes() {
  clearInterval(typing);
  for (const box of boxes) box.close();
  label();
}

// A and B say what they do right now.
function label() {
  const menu = openNow() !== null;
  $('a').lastElementChild.textContent = menu ? 'OK' : 'Write';
  $('b').lastElementChild.textContent = menu ? 'Back' : 'Read';
}

// Points the menu cursor at the focused choice, even while another window has the keyboard.
function mark() {
  document.querySelector('.pick.on')?.classList.remove('on');
  const el = document.activeElement;
  (el.matches('input') ? el.nextElementSibling : el).classList.toggle('on', el.matches('.pick, input'));
}
addEventListener('focusin', mark);

function stage(id, name) {
  $(id).dataset.stage = name;
  choices($(id))[0]?.focus({ preventScroll: true });
  mark();
}

function openBox(id, name = 'ask') {
  if (busy) return;
  closeBoxes();
  $(id).show();
  label();
  if ($(`${id}-error`)) $(`${id}-error`).textContent = '';
  stage(id, name);
  if (id === 'help') turnTo(0);
}

// The stroll behind the title is a real message too.
const stroll = () => walker.restart(atTitle && !calm ? encodeMessage('press start', grid) : null);

function openTitle(name) {
  if (!atTitle) {
    atTitle = true;
    stroll();
  }
  openBox('title', name);
}

// How it works: A turns the page, B turns back.
const pages = [...$('pages').children];
let page = 0;
function turnTo(n) {
  page = n;
  pages.forEach((p, i) => { p.hidden = i !== n; });
  $('page').textContent = `${n + 1} of ${pages.length}`;
  $('next').textContent = n === pages.length - 1 ? 'Got it' : 'Next';
  $('help').scrollTop = 0;
  $('next').focus({ preventScroll: true });
  mark();
}
$('next').addEventListener('click', () => {
  if (page < pages.length - 1) return turnTo(page + 1);
  page = 0;
  back();
});

function back() {
  if (busy) return;
  if ($('help').open && page > 0) return turnTo(page - 1);
  if ($('title').open) stage('title', 'press');
  else if (atTitle) openBox('title', 'menu');
  else closeBoxes();
}

function go(where) {
  if (where !== 'walk') return openBox(where, where === 'help' ? 'done' : 'ask');
  atTitle = false;
  closeBoxes();
  walker.restart();
}

function move(by) {
  const list = choices(openNow());
  const at = list.indexOf(document.activeElement);
  list[(at + by + list.length) % list.length]?.focus();
  mark();
}

function pressA() {
  if (busy) return;
  const box = openNow();
  if (!box) return openBox('write');
  const list = choices(box);
  const el = list.includes(document.activeElement) ? document.activeElement : list[0];
  if (el?.matches('textarea')) move(1); // done typing: on to "Make the video"
  else el?.click();
}

$('a').addEventListener('click', pressA);
$('b').addEventListener('click', () => (openNow() ? back() : openBox('read')));
$('start').addEventListener('click', () => busy || openTitle('menu'));
$('press').addEventListener('click', () => openTitle('menu'));
for (const b of document.querySelectorAll('[data-go]')) b.addEventListener('click', () => go(b.dataset.go));
for (const b of document.querySelectorAll('[data-back]')) b.addEventListener('click', back);
$('again').addEventListener('click', () => { $('message').value = ''; estimate(); openBox('write'); });
$('another').addEventListener('click', () => openBox('read'));

const speeds = [...document.querySelectorAll('[data-speed]')];
function setSpeed(b) {
  walker.setSpeed(Number(b.dataset.speed));
  for (const other of speeds) other.setAttribute('aria-pressed', other === b);
}
for (const b of speeds) b.addEventListener('click', () => setSpeed(b));

// Keep the menu cursor where it is when the on-screen buttons are clicked.
for (const el of [pad, $('a'), $('b'), $('start'), ...speeds]) el.addEventListener('mousedown', (e) => e.preventDefault());
pad.addEventListener('pointerdown', (e) => {
  if (!busy && openNow() && e.target.dataset.dir) move('UL'.includes(e.target.dataset.dir) ? -1 : 1);
});
addEventListener('keydown', (e) => {
  if (busy || e.ctrlKey || e.altKey || e.metaKey) return;
  if (e.key === 'Escape') return back();
  if (e.target.matches?.('textarea')) return;
  const key = e.key.toLowerCase();
  if (openNow() && key.startsWith('arrow')) move(key === 'arrowup' || key === 'arrowleft' ? -1 : 1);
  else if (key === 'a') pressA();
  else if (key === 'b') $('b').click();
  else if (!openNow() && speeds.some((b) => b.dataset.speed === key)) setSpeed(speeds.find((b) => b.dataset.speed === key));
  else return;
  e.preventDefault();
});

// Shows the message as steps while it is typed, newest at the end.
function showTrail(text) {
  let steps = '';
  try { steps = encodeMessage(text, grid).slice(SIGNALS.write.length); } catch { /* nothing to show yet */ }
  $('trail').replaceChildren(...[...steps.slice(0, 60)].map((d) => {
    const arrow = document.createElement('i');
    arrow.className = 'arrow';
    arrow.dataset.d = d;
    return arrow;
  }));
}

function estimate() {
  const text = $('message').value;
  let line = 'Short messages make short videos.';
  if (text) {
    try {
      line = `The video will be about ${Math.round(frameCount(encodeMessage(text, grid)) / FPS)} seconds long.`;
    } catch (e) {
      line = e.message;
    }
  }
  $('estimate').textContent = line;
  showTrail(text);
}
$('message').addEventListener('input', estimate);
estimate();

// Runs a slow job in a box: shows its progress, then the finished stage or the error.
async function run(id, job) {
  const bar = $(id).querySelector('progress');
  bar.value = 0;
  $(`${id}-error`).textContent = '';
  stage(id, 'work');
  busy = true;
  let error;
  try {
    await job((p) => { bar.value = p; });
  } catch (e) {
    error = e.message;
  }
  busy = false;
  stage(id, error ? 'ask' : 'done');
  if (error) $(`${id}-error`).textContent = error;
  return !error;
}

document.querySelector('#write form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (busy) return;
  const save = $('save');
  walker.pause();
  await run('write', async (progress) => {
    const blob = await makeVideo(encodeMessage($('message').value, grid), canvas, show, progress);
    if (save.href) URL.revokeObjectURL(save.href);
    save.href = URL.createObjectURL(blob);
    save.download = blob.type === 'video/mp4' ? 'walk.mp4' : 'walk.webm';
  });
  stroll();
});

const PROBLEMS = {
  signal: 'This doesn’t look like a walk made here, or its beginning was cut off.',
  short: 'The walk ends before the message does. The video may have been trimmed.',
};

async function read(file) {
  if (busy || !file) return;
  openBox('read');
  let text;
  const ok = await run('read', async (progress) => {
    const got = await readVideo(file, [grid], progress);
    if (!got.ok) throw new Error(PROBLEMS[got.reason] ?? 'Couldn’t read this video. Ask for the original file if you can.');
    text = got.text;
  });
  $('file').value = '';
  if (ok) typeOut($('result'), text);
}
$('file').addEventListener('change', (e) => read(e.target.files[0]));

const screen = document.querySelector('.screen');
for (const type of ['dragover', 'drop']) addEventListener(type, (e) => e.preventDefault());
addEventListener('dragover', () => screen.classList.add('over'));
addEventListener('dragleave', (e) => e.relatedTarget || screen.classList.remove('over'));
addEventListener('drop', (e) => {
  screen.classList.remove('over');
  read(e.dataTransfer.files[0]);
});

openTitle('press');
stroll();
createTitle($('intro'), () => $('title').open, calm);
