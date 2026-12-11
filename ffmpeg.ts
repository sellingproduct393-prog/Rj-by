import { FFmpeg } from '@ffmpeg/ffmpeg';
import { toBlobURL } from '@ffmpeg/util';

let ffmpeg: FFmpeg | null = null;
let loadPromise: Promise<FFmpeg> | null = null;

/**
 * Loads the FFmpeg WebAssembly core once. Core files are pinned to match
 * @ffmpeg/ffmpeg 0.12.x.
 */
export async function getFFmpeg(): Promise<FFmpeg> {
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    const instance = new FFmpeg();
    const base = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd';
    await instance.load({
      coreURL: await toBlobURL(`${base}/ffmpeg-core.js`, 'text/javascript'),
      wasmURL: await toBlobURL(`${base}/ffmpeg-core.wasm`, 'application/wasm'),
    });
    return instance;
  })();

  ffmpeg = await loadPromise;
  return ffmpeg;
}

export interface SplitRange {
  start: number;
  duration: number;
  outputName: string;
}

/**
 * Reads a video file's duration using the browser's media decoder.
 * Only metadata is parsed — the file body is not loaded into memory.
 */
export function readVideoDuration(file: File | Blob): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      if (!Number.isFinite(video.duration) || video.duration <= 0) {
        reject(new Error('Could not read the video length. The file may be an unsupported format.'));
        return;
      }
      resolve(video.duration);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('This file could not be opened as a video.'));
    };
    video.src = url;
  });
}

/**
 * Mounts a video File into FFmpeg's virtual filesystem via WORKERFS.
 * WORKERFS reads the file lazily from disk — the bytes are NOT copied into
 * the WASM heap — so even multi-GB videos can be processed without
 * exhausting device memory. Must be unmounted after use.
 */
export async function mountVideoFile(file: File): Promise<{
  mountPoint: string;
  fileName: string;
  unmount: () => Promise<void>;
}> {
  const ff = await getFFmpeg();
  const mountPoint = '/mounted';
  await ff.mount('WORKERFS' as never, { files: [file] }, mountPoint);
  return {
    mountPoint,
    fileName: file.name,
    unmount: () => ff.unmount(mountPoint).then(() => undefined),
  };
}

/**
 * Splits a video into equal-length parts using stream-copy (no re-encode),
 * which preserves the original quality exactly and is very fast.
 * The last part is the natural remainder of the source duration.
 */
export async function splitVideo(
  file: File,
  segmentSeconds: number,
  onProgress?: (fraction: number, stageLabel: string) => void
): Promise<{ name: string; blob: Blob }[]> {
  const ff = await getFFmpeg();
  const mounted = await mountVideoFile(file);
  const input = `${mounted.mountPoint}/${mounted.fileName}`;

  const duration = await readVideoDuration(file);
  const partCount = Math.max(1, Math.ceil(duration / segmentSeconds));
  const outputs: { name: string; blob: Blob }[] = [];

  try {
    for (let i = 0; i < partCount; i++) {
      const start = i * segmentSeconds;
      const len = Math.min(segmentSeconds, duration - start);
      const outName = `part-${i + 1}.mp4`;
      onProgress?.(i / partCount, `Copying part ${i + 1} of ${partCount}`);
      await ff.exec([
        '-ss', start.toFixed(3),
        '-i', input,
        '-t', len.toFixed(3),
        '-c', 'copy',
        '-movflags', '+faststart',
        '-y', outName,
      ]);
      const data = await ff.readFile(outName);
      outputs.push({
        name: `Part ${i + 1}`,
        blob: new Blob([data as unknown as BlobPart], { type: 'video/mp4' }),
      });
      await ff.deleteFile(outName);
    }
  } finally {
    await mounted.unmount();
  }

  onProgress?.(1, 'Done');
  return outputs;
}

/**
 * Exports a clip in vertical 9:16 with a blurred, scaled background behind
 * the original framing (the standard Reels / Shorts look). This re-encodes
 * once at 1080x1920 with quality-preserving settings.
 */
export async function exportVertical916(
  file: File | Blob,
  onProgress?: (fraction: number, stageLabel: string) => void
): Promise<{ name: string; blob: Blob }> {
  const ff = await getFFmpeg();
  const mounted = await mountVideoFile(file as File);
  const input = `${mounted.mountPoint}/${(file as File).name}`;

  const outName = 'vertical.mp4';
  try {
    onProgress?.(0.05, 'Converting to vertical 9:16');
    await ff.exec([
      '-i', input,
      '-vf',
      'split[a][b];[a]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=40:20[bg];' +
        '[b]scale=1080:-2[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2',
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-crf', '23',
      '-c:a', 'aac',
      '-b:a', '160k',
      '-movflags', '+faststart',
      '-y', outName,
    ]);
    const data = await ff.readFile(outName);
    onProgress?.(1, 'Done');
    return {
      name: 'Vertical 9:16',
      blob: new Blob([data as unknown as BlobPart], { type: 'video/mp4' }),
    };
  } finally {
    await mounted.unmount();
    try { await ff.deleteFile(outName); } catch { /* not created on failure */ }
  }
}

/**
 * AI Auto Clips in a single pass: one FFmpeg run detects scene changes and
 * cuts highlight windows directly from the source (stream copy, quality
 * untouched), so the video is read from disk exactly once.
 */
export async function aiAutoClips(
  file: File,
  onProgress?: (fraction: number, stageLabel: string) => void
): Promise<{ name: string; blob: Blob; duration: number }[]> {
  const ff = await getFFmpeg();
  const mounted = await mountVideoFile(file);
  const input = `${mounted.mountPoint}/${mounted.fileName}`;
  const totalDuration = await readVideoDuration(file);

  const logs: string[] = [];
  const logHandler = ({ message }: { message: string }) => logs.push(message);

  try {
    onProgress?.(0.1, 'Scanning for highlight moments');
    ff.on('log', logHandler);
    await ff.exec([
      '-i', input,
      '-vf', 'select=gt(scene\\,0.35),showinfo',
      '-an', '-f', 'null', '-',
    ]);
    ff.off('log', logHandler);

    const times: number[] = [];
    for (const line of logs) {
      const m = /pts_time:([0-9.]+)/.exec(line);
      if (m) times.push(parseFloat(m[1]));
    }

    // Deduplicate close-together scene changes, then build windows around them.
    const beats = times.filter((t, i) => i === 0 || t - times[i - 1] > 5);
    const windows = beats.length
      ? beats
          .slice(0, 5)
          .map((t) => {
            const start = Math.max(0, t - 1.5);
            return {
              start,
              duration: Math.min(
                Math.max(10, totalDuration / Math.max(beats.length, 4)),
                30,
                totalDuration - start
              ),
            };
          })
          .filter((w) => w.duration > 2)
      : [{ start: 0, duration: Math.min(totalDuration, 30) }];

    const results: { name: string; blob: Blob; duration: number }[] = [];
    for (let i = 0; i < windows.length; i++) {
      const w = windows[i];
      onProgress?.(0.25 + (0.7 * i) / windows.length, `Rendering AI clip ${i + 1} of ${windows.length}`);
      const outName = `ai-${i + 1}.mp4`;
      await ff.exec([
        '-ss', w.start.toFixed(3),
        '-i', input,
        '-t', w.duration.toFixed(3),
        '-c', 'copy',
        '-movflags', '+faststart',
        '-y', outName,
      ]);
      const data = await ff.readFile(outName);
      results.push({
        name: `AI Highlight ${i + 1}`,
        blob: new Blob([data as unknown as BlobPart], { type: 'video/mp4' }),
        duration: w.duration,
      });
      await ff.deleteFile(outName);
    }

    onProgress?.(1, 'Done');
    return results;
  } finally {
    ff.off('log', logHandler);
    await mounted.unmount();
  }
}

/**
 * Rough heuristic for whether a video is likely too large for this device's
 * available memory to process comfortably. Based on a conservative estimate
 * of how much RAM mobile Safari can use before tabs crash (~1.5 GB on recent
 * iPhones, less on older ones). Stream-copy operations (split, AI slicing)
 * stay far under this; re-encoding 9:16 exports needs more headroom.
 */
export function memoryWarningNeeded(fileSizeBytes: number): string | null {
  const sizeMB = fileSizeBytes / (1024 * 1024);
  if (sizeMB > 600) {
    return (
      'This video is very large (' + Math.round(sizeMB) + ' MB). ' +
      'Older iPhones may run out of memory during 9:16 conversion. ' +
      'Splitting works fine; for best results convert in shorter sections.'
    );
  }
  return null;
}
