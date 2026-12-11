/**
 * Resumable chunked uploads for Supabase Storage (TUS 1.0.0 protocol).
 *
 * The JS client (storage-js 2.x) only offers single-request uploads, which
 * fail on large iPhone videos. This module speaks the storage server's
 * resumable endpoint directly:
 *   POST  /storage/v1/upload/resumable   -> creates the upload, returns a Location URL
 *   PATCH <Location>                     -> appends chunks (Upload-Offset tracking)
 *   HEAD  <Location>                     -> asks the server for the current offset (resume)
 *
 * Chunk size is 6 MB (Supabase's own default): big enough to finish a 100 MB
 * file in ~17 requests, small enough that a dropped mobile connection only
 * loses one chunk.
 */

const CHUNK_SIZE = 6 * 1024 * 1024; // 6 MB — Supabase requires this exact size (for now)
// 1 MB headroom under the project's 50 MB platform upload cap
const MAX_FILE_SIZE = 49 * 1024 * 1024;
const MAX_CHUNK_RETRIES = 4;
const RESUME_KEY_PREFIX = 'rj-upload-resume:';

export interface ResumableUploadOptions {
  bucket: 'videos' | 'clips';
  path: string;
  file: File;
  authToken: string;
  storageUrl: string;
  onProgress?: (uploadedBytes: number, totalBytes: number) => void;
  onStage?: (stage: string) => void;
  signal?: AbortSignal;
}

export interface ResumableUploadResult {
  path: string;
}

interface ResumeRecord {
  url: string;
  name: string;
  size: number;
  lastModified: number;
}

function storeResumeKey(file: File, path: string, url: string | null): void {
  const key = RESUME_KEY_PREFIX + path;
  if (!url) {
    localStorage.removeItem(key);
    return;
  }
  const record: ResumeRecord = {
    url,
    name: file.name,
    size: file.size,
    lastModified: file.lastModified,
  };
  try {
    localStorage.setItem(key, JSON.stringify(record));
  } catch {
    // storage full/blocked — resume simply won't survive a reload
  }
}

function loadResumeRecord(path: string, file: File): string | null {
  try {
    const raw = localStorage.getItem(RESUME_KEY_PREFIX + path);
    if (!raw) return null;
    const record = JSON.parse(raw) as ResumeRecord;
    if (
      record.name === file.name &&
      record.size === file.size &&
      record.lastModified === file.lastModified
    ) {
      return record.url;
    }
    localStorage.removeItem(RESUME_KEY_PREFIX + path);
    return null;
  } catch {
    return null;
  }
}

function b64(value: string): string {
  // base64 of the UTF-8 bytes, as required by the TUS Upload-Metadata header
  return btoa(String.fromCharCode(...new TextEncoder().encode(value)));
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Uploads a file in resumable chunks. If a previous attempt for the same
 * path + file (name, size, modified time) exists, it continues from the
 * server-confirmed offset instead of restarting from zero.
 */
export async function resumableUpload(options: ResumableUploadOptions): Promise<ResumableUploadResult> {
  const { bucket, path, file, authToken, storageUrl, onProgress, onStage, signal } = options;

  if (file.size > MAX_FILE_SIZE) {
    throw new Error(
      'That video is larger than the 50 MB upload limit on this plan. ' +
      'Tip: trim the video or export it at a lower resolution first — quality is preserved once uploaded.'
    );
  }

  let uploadUrl = loadResumeRecord(path, file);
  let offset = 0;

  if (uploadUrl) {
    onStage?.('Resuming previous upload');
    offset = await fetchServerOffset(uploadUrl, authToken, signal);
  } else {
    onStage?.('Starting upload');
    uploadUrl = await createUpload(options);
    storeResumeKey(file, path, uploadUrl);
  }

  onProgress?.(offset, file.size);

  while (offset < file.size) {
    const end = Math.min(offset + CHUNK_SIZE, file.size);
    const chunk = file.slice(offset, end);
    offset = await uploadChunkWithRetry({
      uploadUrl,
      authToken,
      chunk,
      offset,
      chunkIndex: Math.floor(offset / CHUNK_SIZE),
      totalChunks: Math.ceil(file.size / CHUNK_SIZE),
      onStage,
      signal,
    });
    onProgress?.(offset, file.size);
  }

  storeResumeKey(file, path, null);
  onStage?.('Upload complete');
  return { path };
}

async function createUpload({
  bucket,
  path,
  file,
  authToken,
  storageUrl,
  signal,
}: ResumableUploadOptions): Promise<string> {
  const response = await fetch(`${storageUrl}/storage/v1/upload/resumable`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${authToken}`,
      'content-type': 'application/json',
      'x-upsert': 'true',
      'tus-resumable': '1.0.0',
      'upload-length': String(file.size),
      // GoCloud/TUS upload hints so the server can validate size up front
      'x-upload-content-length': String(file.size),
      'x-upload-content-type': file.type || 'video/mp4',
      // Supabase parses the destination from these metadata keys; without
      // them the create request is rejected with "Metadata header is required".
      'upload-metadata':
        `bucketName ${b64(bucket)},objectName ${b64(path)},` +
        `contentType ${b64(file.type || 'video/mp4')},cacheControl ${b64('3600')}`,
    },
    body: JSON.stringify({ bucketId: bucket, key: path }),
    signal,
  });

  if (!response.ok) {
    const detail = await safeErrorText(response);
    throw new Error(`Could not start the upload. ${detail}`);
  }

  const location = response.headers.get('location');
  if (!location) {
    throw new Error('Could not start the upload: the server did not return an upload session.');
  }
  return new URL(location, storageUrl).toString();
}

async function uploadChunkWithRetry(args: {
  uploadUrl: string;
  authToken: string;
  chunk: Blob;
  offset: number;
  chunkIndex: number;
  totalChunks: number;
  onStage?: (stage: string) => void;
  signal?: AbortSignal;
}): Promise<number> {
  const { uploadUrl, authToken, chunk, offset, chunkIndex, totalChunks, onStage, signal } = args;

  let lastError: Error | null = null;
  for (let attempt = 1; attempt <= MAX_CHUNK_RETRIES; attempt++) {
    if (signal?.aborted) throw new DOMException('Upload cancelled', 'AbortError');
    try {
      onStage?.(`Uploading chunk ${chunkIndex + 1} of ${totalChunks}`);
      const response = await fetch(uploadUrl, {
        method: 'PATCH',
        headers: {
          authorization: `Bearer ${authToken}`,
          'content-type': 'application/offset+octet-stream',
          'tus-resumable': '1.0.0',
          'upload-offset': String(offset),
        },
        body: chunk,
        signal,
      });

      if (response.status === 204) {
        const newOffset = response.headers.get('upload-offset');
        if (newOffset === null) {
          throw new Error('Upload server did not report progress.');
        }
        return parseInt(newOffset, 10);
      }

      // 409/460: offset mismatch — resync with the server and retry
      const serverOffset = await fetchServerOffset(uploadUrl, authToken, signal);
      if (serverOffset > offset) {
        return serverOffset; // chunk actually landed despite the error
      }
      // Fresh sessions can briefly report offset 0 right after a PATCH;
      // wait briefly and re-check before treating it as a real mismatch.
      if (serverOffset === 0 && offset > 0) {
        await sleep(1500);
        const recheck = await fetchServerOffset(uploadUrl, authToken, signal);
        if (recheck >= offset) return recheck;
      }
      lastError = new Error(`Chunk ${chunkIndex + 1} failed (status ${response.status}).`);
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') throw err;
      lastError = err instanceof Error ? err : new Error('Network error during upload.');
      try {
        const serverOffset = await fetchServerOffset(uploadUrl, authToken);
        if (serverOffset > offset) return serverOffset;
      } catch {
        // server unreachable; fall through to retry delay
      }
    }
    if (attempt < MAX_CHUNK_RETRIES) {
      onStage?.(`Retrying chunk ${chunkIndex + 1} (attempt ${attempt + 1})`);
      await sleep(1000 * attempt * attempt);
    }
  }
  throw new Error(
    lastError?.message
      ? `Upload kept failing: ${lastError.message}`
      : 'Upload kept failing due to network problems. Your progress is saved — press Retry.'
  );
}

/** Asks the server how many bytes it already holds (TUS HEAD). */
export async function fetchServerOffset(
  uploadUrl: string,
  authToken: string,
  signal?: AbortSignal
): Promise<number> {
  const response = await fetch(uploadUrl, {
    method: 'HEAD',
    headers: {
      authorization: `Bearer ${authToken}`,
      'tus-resumable': '1.0.0',
    },
    signal,
  });
  if (!response.ok) {
    throw new Error(`Upload session expired (status ${response.status}).`);
  }
  const header = response.headers.get('upload-offset');
  return header ? parseInt(header, 10) : 0;
}

async function safeErrorText(response: Response): Promise<string> {
  try {
    const data = await response.json();
    if (data && typeof data.message === 'string') return data.message;
    return `Server error ${response.status}`;
  } catch {
    return `Server error ${response.status}`;
  }
}
