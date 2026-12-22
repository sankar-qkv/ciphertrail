// Step 3: real H.264 files, recompressed with ffmpeg, then read back.
//   node tests/compression.js [clips=20] [copies=normal,heavy,...]
//   node tests/compression.js 8,18,    (just these clip numbers)
// Clips run in parallel. Messages are seeded, so a failure can be repeated.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { encodeMessage } from '../src/codec.js';
import { createRenderer, grid, walkFrames } from '../src/world.js';
import { createReader, findPicture, toGameSize } from '../src/reader.js';

const x264 = (crf) => ['-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-crf', `${crf}`];
const COPIES = {
  normal: { w: 720, h: 480, args: ['-r', '30', ...x264(28)] },
  heavy: { w: 720, h: 480, args: ['-r', '30', ...x264(40)] },
  harsh: { w: 720, h: 480, args: ['-r', '30', ...x264(46)] },
  worst: { w: 720, h: 480, args: ['-r', '30', ...x264(51)] }, // the codec's lowest quality
  bars: { w: 854, h: 480, args: ['-vf', 'pad=854:480:67:0', '-r', '30', ...x264(32)] },
  fps24: { w: 720, h: 480, args: ['-r', '24', ...x264(32)] },
  fps15: { w: 720, h: 480, args: ['-r', '15', ...x264(32)] },
  small: { w: 480, h: 320, args: ['-vf', 'scale=480:320', '-r', '30', ...x264(35)] },
};

function message(seed) { // 16 printable characters
  let s = seed * 7919 + 1;
  return Array.from({ length: 16 }, () => {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    return String.fromCharCode(32 + ((s >>> 16) % 95));
  }).join('');
}

const FF = ['-v', 'error', '-y', '-threads', '1'];

const draw = createRenderer();

async function writeMaster(steps, file) {
  const ff = spawn('ffmpeg', [...FF, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', '240x160', '-r', '60', '-i', '-',
    '-vf', 'scale=720:480:flags=neighbor', ...x264(18), '-preset', 'ultrafast', '-threads', '1', file], { stdio: ['pipe', 'ignore', 'inherit'] });
  const closed = once(ff, 'close');
  for (const f of walkFrames(steps)) {
    const rgba = new Uint32Array(240 * 160);
    draw(rgba, f.px, f.py, f.facing, f.leg, f.frame);
    if (!ff.stdin.write(new Uint8Array(rgba.buffer))) await once(ff.stdin, 'drain');
  }
  ff.stdin.end();
  if ((await closed)[0]) throw new Error('ffmpeg could not write the clip');
}

async function* lumaFrames(file, size, extra = []) {
  const ff = spawn('ffmpeg', [...FF, '-i', file, ...extra, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { stdio: ['ignore', 'pipe', 'inherit'] });
  let frame = new Uint8Array(size), have = 0;
  for await (const chunk of ff.stdout) {
    for (let at = 0; at < chunk.length; ) {
      const n = Math.min(size - have, chunk.length - at);
      frame.set(chunk.subarray(at, at + n), have);
      have += n;
      at += n;
      if (have === size) {
        yield frame;
        frame = new Uint8Array(size);
        have = 0;
      }
    }
  }
}

async function read(file, w, h, fps) {
  const samples = [];
  for await (const f of lumaFrames(file, w * h, ['-vf', 'fps=0.5'])) samples.push(f);
  const rect = findPicture(samples, w, h);
  const reader = createReader(grid);
  let n = 0;
  for await (const f of lumaFrames(file, w * h)) reader.push(toGameSize(f, w, rect), n++ / fps);
  return reader.result();
}

if (isMainThread) {
  const which = process.argv[2] ?? '20';
  const seeds = which.includes(',') ? which.split(',').filter(Boolean).map(Number) : [...Array(Number(which)).keys()];
  const clips = seeds.length;
  const names = (process.argv[3] ?? Object.keys(COPIES).join(',')).split(',');
  const dir = mkdtempSync(join(tmpdir(), 'walk-'));
  const score = Object.fromEntries(names.map((n) => [n, { exact: 0, wrong: 0, unread: 0, bytes: 0 }]));
  const started = Date.now();
  let next = 0;
  const workers = Math.min(clips, Math.max(1, Math.floor(availableParallelism() / 2)));
  try {
    await Promise.all(Array.from({ length: workers }, () => new Promise((done, fail) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: { dir, names } });
      worker.on('error', fail);
      worker.on('message', (m) => {
        if (m.name) {
          score[m.name][m.result]++;
          score[m.name].bytes += m.bytes;
          if (m.result !== 'exact') console.log(`clip ${m.seed}, ${m.name}: ${m.result} (${m.reason})`);
        } else if (next < clips) worker.postMessage(seeds[next++]);
        else worker.terminate().then(done);
      });
    })));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  for (const s of Object.values(score)) s.bytes = `${Math.round(s.bytes / clips / 1024)} KB`;
  console.table(score);
  console.log(`${clips} clips in ${Math.round((Date.now() - started) / 1000)} s`);
  if (names.some((n) => score[n].exact < clips * 0.95 || score[n].wrong)) process.exitCode = 1;
} else {
  const { statSync } = await import('node:fs');
  parentPort.on('message', async (seed) => {
    const text = message(seed);
    const master = join(workerData.dir, `${seed}.mp4`);
    await writeMaster(encodeMessage(text, grid), master);
    const copyOf = (name) => join(workerData.dir, `${seed}-${name}.mp4`);
    // One ffmpeg run makes every copy, so the master is only decoded once.
    const ff = spawn('ffmpeg', [...FF, '-i', master,
      ...workerData.names.flatMap((n) => [...COPIES[n].args, '-threads', '1', copyOf(n)])], { stdio: ['ignore', 'ignore', 'inherit'] });
    if ((await once(ff, 'close'))[0]) throw new Error('ffmpeg could not make the copies');
    await Promise.all(workerData.names.map(async (name) => {
      const { w, h, args } = COPIES[name];
      const copy = copyOf(name);
      const got = await read(copy, w, h, Number(args[args.indexOf('-r') + 1]));
      const result = !got.ok ? 'unread' : got.text === text ? 'exact' : 'wrong';
      parentPort.postMessage({ seed, name, result, reason: got.reason, bytes: statSync(copy).size });
      rmSync(copy);
    }));
    rmSync(master);
    parentPort.postMessage({});
  });
  parentPort.postMessage({});
}
