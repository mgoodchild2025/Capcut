import { ALL_FORMATS, BlobSource, CanvasSink, Input } from 'mediabunny';
import type { Asset } from '../model/types';
import { trackPoint, type Anchor, type FollowPoint, type TrackFrame } from './trackCore';
import { blobAt } from '../engine/blobs';

const WIDTH = 256;
const RATE = 10; // frames per second

/**
 * Follows the player tapped at (x, y) at source time `at` (and at any corrections) through `from`..`to` of a video.
 * On-device, no download: small colour frames and template matching, a second or two per play.
 */
export async function trackPlayer(asset: Asset, from: number, to: number, at: Anchor | Anchor[], signal?: AbortSignal): Promise<FollowPoint[]> {
  const blob = await blobAt(asset.url);
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) throw new Error(`Can't decode "${asset.name}" in this browser.`);
    const first = await track.getFirstTimestamp();
    const h = Math.max(16, Math.round((WIDTH * (asset.height || 9)) / (asset.width || 16)));
    const sink = new CanvasSink(track, { width: WIDTH, height: h, fit: 'fill', poolSize: 2 });
    const end = Math.min(to, asset.duration);
    const times: number[] = [];
    for (let t = Math.max(0, from); t <= end + 1e-6; t += 1 / RATE) times.push(t);
    const frames: TrackFrame[] = [];
    let i = 0;
    for await (const frame of sink.canvasesAtTimestamps(times.map((t) => first + t))) {
      if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
      const t = times[i++];
      if (!frame) continue;
      const ctx = (frame.canvas as HTMLCanvasElement).getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
      frames.push({ t, rgba: ctx.getImageData(0, 0, WIDTH, h).data });
    }
    return trackPoint(frames, WIDTH, h, at);
  } finally {
    input.dispose();
  }
}

/** Small colour frames of a video at the given source times (for finding a player again across plays). */
export async function framesAt(asset: Asset, times: number[], signal?: AbortSignal): Promise<{ w: number; h: number; frames: TrackFrame[] }> {
  const blob = await blobAt(asset.url);
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) throw new Error(`Can't decode "${asset.name}" in this browser.`);
    const first = await track.getFirstTimestamp();
    const h = Math.max(16, Math.round((WIDTH * (asset.height || 9)) / (asset.width || 16)));
    const sink = new CanvasSink(track, { width: WIDTH, height: h, fit: 'fill', poolSize: 2 });
    const frames: TrackFrame[] = [];
    for (const t of times) {
      if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
      const frame = await sink.getCanvas(first + Math.min(t, asset.duration - 0.05));
      const ctx = frame ? ((frame.canvas as HTMLCanvasElement).getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D) : null;
      frames.push({ t, rgba: ctx ? ctx.getImageData(0, 0, WIDTH, h).data : new Uint8ClampedArray(WIDTH * h * 4) });
    }
    return { w: WIDTH, h, frames };
  } finally {
    input.dispose();
  }
}
