// Browser side: canvas -> video file, and video file -> frames.
import {
  ALL_FORMATS, BlobSource, BufferTarget, CanvasSource, Input, Mp4OutputFormat, Output,
  VideoSampleSink, WebMOutputFormat, getFirstEncodableVideoCodec,
} from 'mediabunny';
import { FPS, SCREEN, createRenderer, frameCount, walkFrames } from './world.js';
import { createReader, findPicture } from './reader.js';

const SCALE = 3; // 720x480, so a 480p copy needs no resizing

/** Returns show(frame), which draws one frame of the world on the canvas. */
export function createScreen(canvas) {
  const draw = createRenderer();
  canvas.width = SCREEN.w * SCALE;
  canvas.height = SCREEN.h * SCALE;
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = false;
  const small = new OffscreenCanvas(SCREEN.w, SCREEN.h);
  const smallCtx = small.getContext('2d');
  const image = smallCtx.createImageData(SCREEN.w, SCREEN.h);
  const pixels = new Uint32Array(image.data.buffer);
  return (f) => {
    draw(pixels, f.px, f.py, f.facing, f.leg, f.frame);
    smallCtx.putImageData(image, 0, 0);
    ctx.drawImage(small, 0, 0, canvas.width, canvas.height);
  };
}

async function openVideo(canvas) {
  const size = { width: canvas.width, height: canvas.height };
  const mp4 = (await getFirstEncodableVideoCodec(['avc'], size)) !== null;
  const codec = mp4 ? 'avc' : await getFirstEncodableVideoCodec(['vp9', 'vp8', 'av1'], size);
  if (!codec) throw new Error('This browser can’t make videos. Try the latest Chrome or Edge.');
  const target = new BufferTarget();
  const output = new Output({ format: mp4 ? new Mp4OutputFormat() : new WebMOutputFormat(), target });
  const source = new CanvasSource(canvas, { codec, bitrate: 2_000_000 });
  output.addVideoTrack(source, { frameRate: FPS });
  await output.start();
  return {
    add: (seconds) => source.add(seconds, 1 / FPS),
    cancel: () => output.cancel(),
    async finish() {
      await output.finalize();
      return new Blob([target.buffer], { type: mp4 ? 'video/mp4' : 'video/webm' });
    },
  };
}

/** Draws every frame of the walk and encodes it. Not real time, so no frame can be dropped. */
export async function makeVideo(steps, canvas, show, onProgress) {
  const video = await openVideo(canvas);
  const total = frameCount(steps);
  for (const f of walkFrames(steps)) {
    show(f);
    await video.add(f.frame / FPS);
    if (f.frame % 15 === 0) {
      onProgress(f.frame / total);
      await new Promise((r) => setTimeout(r));
    }
  }
  return video.finish();
}

function lumaOf(ctx, w, h) {
  const c = ctx.getImageData(0, 0, w, h).data;
  const out = new Uint8Array(w * h);
  for (let i = 0, p = 0; i < out.length; i++, p += 4) out[i] = (77 * c[p] + 150 * c[p + 1] + 29 * c[p + 2]) >> 8;
  return out;
}

export async function readVideo(file, grids, onProgress) {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack().catch(() => null);
    if (!track) throw new Error('That file isn’t a video this site can open.');
    if (!(await track.canDecode())) throw new Error('This browser can’t play that video’s format.');
    const start = await track.getFirstTimestamp();
    const end = await track.computeDuration();
    const sink = new VideoSampleSink(track);

    // Draws a sample (or the part of it in `rect`) at w x h and returns its brightness.
    const canvas = new OffscreenCanvas(1, 1);
    const ctx = canvas.getContext('2d', { willReadFrequently: true, alpha: false });
    const luma = (sample, w, h, rect) => {
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        ctx.imageSmoothingQuality = 'high';
      }
      if (rect) sample.draw(ctx, rect.x, rect.y, rect.w, rect.h, 0, 0, w, h);
      else sample.draw(ctx, 0, 0, w, h);
      return lumaOf(ctx, w, h);
    };

    // First look at a few frames to find the picture inside any black bars.
    const looks = [];
    let w, h;
    const times = Array.from({ length: 12 }, (_, i) => start + ((end - start) * (i + 0.5)) / 12);
    for await (const s of sink.samplesAtTimestamps(times)) {
      if (!s) continue;
      w ??= s.displayWidth;
      h ??= s.displayHeight;
      looks.push(luma(s, w, h));
      s.close();
    }
    if (!looks.length) throw new Error('That video has no frames in it.');
    const rect = findPicture(looks, w, h);

    const reader = createReader(...grids);
    let read = -1, shown = performance.now();
    for await (const s of sink.samples()) {
      const at = s.timestamp - start;
      // 30 frames a second is plenty, so 60 fps videos can skip every other frame.
      if (at - read > 0.025 || read < 0) {
        read = at;
        reader.push(luma(s, SCREEN.w, SCREEN.h, rect), at);
      }
      s.close();
      if (performance.now() - shown > 50) {
        onProgress(at / (end - start));
        await new Promise((r) => setTimeout(r));
        shown = performance.now();
      }
    }
    return reader.result();
  } finally {
    input.dispose();
  }
}
