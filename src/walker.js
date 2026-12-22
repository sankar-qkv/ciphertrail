// Lets people stroll around on the screen while no video is being made.
import { DIRS } from './codec.js';
import { FPS, FRAMES_PER_TILE, grid } from './world.js';

const KEYS = { ArrowUp: 'U', ArrowDown: 'D', ArrowLeft: 'L', ArrowRight: 'R' };

/** blocked() says when the D-pad belongs to a menu instead of the walker. */
export function createWalker(show, pad, blocked) {
  let on = true;
  let demo = null; // steps to stroll by itself behind the title
  let demoAt = 0;
  let speed = 1;
  let tile, facing, moving, step, frame = 0, queued = null, last = 0;
  const held = [];
  const reset = () => {
    tile = { ...grid.start };
    facing = 'D';
    moving = 0;
    step = 0;
    demoAt = 0;
  };
  reset();

  const press = (d) => {
    pad.querySelector(`[data-dir=${d}]`).classList.add('held');
    if (blocked()) return;
    queued = d; // a quick tap still counts as one step
    if (!held.includes(d)) held.unshift(d);
  };
  const release = (d) => {
    if (held.includes(d)) held.splice(held.indexOf(d), 1);
    pad.querySelector(`[data-dir=${d}]`).classList.remove('held');
  };

  function tick() {
    if (!moving) {
      if (demo && demoAt >= demo.length) reset();
      const d = demo ? demo[demoAt++] : held[0] ?? queued;
      queued = null;
      if (d) {
        facing = d;
        const x = tile.x + DIRS[d].dx, y = tile.y + DIRS[d].dy;
        if (grid.walkable(x, y)) {
          tile = { x, y };
          moving = FRAMES_PER_TILE;
          step++;
        }
      }
    }
    if (moving) moving--;
    frame++;
  }

  function loop(now) {
    requestAnimationFrame(loop);
    if (!on || now - last < 1000 / FPS - 2) return;
    let due = Math.min(4, Math.max(1, Math.round(((now - last) * FPS) / 1000)));
    last = now;
    if (!demo) due *= speed;
    while (due--) tick();
    show({
      px: tile.x * 16 - DIRS[facing].dx * moving,
      py: tile.y * 16 - DIRS[facing].dy * moving,
      facing, leg: moving > 8 ? 1 + (step & 1) : 0, frame,
    });
  }
  requestAnimationFrame(loop);

  for (const b of pad.querySelectorAll('button')) {
    const d = b.dataset.dir;
    b.addEventListener('pointerdown', () => press(d));
    for (const type of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(type, () => release(d));
    b.addEventListener('click', (e) => { if (e.detail === 0 && !blocked()) queued = d; }); // Enter or Space
  }
  const typing = (e) => e.target.closest?.('textarea, input');
  addEventListener('keydown', (e) => {
    if (!KEYS[e.key] || blocked() || typing(e) || e.ctrlKey || e.altKey || e.metaKey) return;
    e.preventDefault();
    if (!e.repeat) press(KEYS[e.key]);
  });
  addEventListener('keyup', (e) => KEYS[e.key] && release(KEYS[e.key]));
  addEventListener('blur', () => Object.values(KEYS).forEach(release));

  return {
    pause() { on = false; },
    /** Only for walking around: videos are always made at normal speed. */
    setSpeed(times) { speed = times; },
    /** Back to the start tile; strolls by itself if given steps. */
    restart(steps = null) {
      demo = steps;
      queued = null;
      held.length = 0;
      reset();
      on = true;
    },
  };
}
