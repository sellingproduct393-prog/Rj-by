/**
 * Device-local video storage using the Origin Private File System (OPFS).
 *
 * Video files never leave the iPhone — they are kept in the browser's private
 * file storage, which Safari iOS supports from version 15.2+. FFmpeg reads
 * the file lazily from OPFS via a WORKERFS mount, so even a 1 GB video never
 * loads into the WASM heap or browser memory at once.
 */

const VIDEOS_DIR = 'videos';
const CLIPS_DIR = 'clips';

export function opfsSupported(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.storage?.getDirectory;
}

async function ensureDir(
  base: FileSystemDirectoryHandle,
  name: string
): Promise<FileSystemDirectoryHandle> {
  return base.getDirectoryHandle(name, { create: true });
}

async function videosDir(): Promise<FileSystemDirectoryHandle> {
  const root = await navigator.storage.getDirectory();
  return ensureDir(root, VIDEOS_DIR);
}

async function clipsDir(): Promise<FileSystemDirectoryHandle> {
  const root = await navigator.storage.getDirectory();
  return ensureDir(root, CLIPS_DIR);
}

/** Persists a picked video file to OPFS without loading it fully into memory. */
export async function saveVideoLocally(id: string, file: File): Promise<void> {
  const dir = await videosDir();
  const handle = await dir.getFileHandle(`${id}.mp4`, { create: true });
  const writable = await handle.createWritable();
  await file.stream().pipeTo(writable);
}

/** Persists a rendered clip blob to OPFS. Clips are small so this is cheap. */
export async function saveClipLocally(id: string, blob: Blob): Promise<void> {
  const dir = await clipsDir();
  const handle = await dir.getFileHandle(`${id}.mp4`, { create: true });
  const writable = await handle.createWritable();
  await writable.write(blob);
  await writable.close();
}

/** Returns the stored video as a File, ready for a WORKERFS mount. */
export async function loadVideoFile(id: string, title: string): Promise<File> {
  const dir = await videosDir();
  const handle = await dir.getFileHandle(`${id}.mp4`);
  const file = await handle.getFile();
  return new File([file], title || `${id}.mp4`, { type: 'video/mp4' });
}

export async function loadClipFile(id: string): Promise<File | null> {
  try {
    const dir = await clipsDir();
    const handle = await dir.getFileHandle(`${id}.mp4`);
    return await handle.getFile();
  } catch {
    return null;
  }
}

export async function deleteVideoLocally(id: string): Promise<void> {
  try {
    const dir = await videosDir();
    await dir.removeEntry(`${id}.mp4`);
  } catch {
    // already gone
  }
}

export async function deleteClipLocally(id: string): Promise<void> {
  try {
    const dir = await clipsDir();
    await dir.removeEntry(`${id}.mp4`);
  } catch {
    // already gone
  }
}

/** Rough estimate of free storage space, when the browser reports it. */
export async function storageEstimate(): Promise<{ usage: number; quota: number } | null> {
  if (!opfsSupported() || !navigator.storage.estimate) return null;
  const est = await navigator.storage.estimate();
  return { usage: est.usage ?? 0, quota: est.quota ?? 0 };
}

/** URL for playing a clip in a <video> element. Revoked via the same URL. */
export async function clipObjectUrl(id: string): Promise<string | null> {
  const file = await loadClipFile(id);
  return file ? URL.createObjectURL(file) : null;
}
