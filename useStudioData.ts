import { useCallback, useEffect, useState } from 'react';
import { supabase, type VideoRow, type ClipRow } from './supabase';
import {
  saveClipLocally,
  loadVideoFile,
  loadClipFile,
  deleteVideoLocally,
  deleteClipLocally,
} from './localStore';

export interface StudioData {
  videos: VideoRow[];
  clips: ClipRow[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  addVideo: (input: {
    title: string;
    file: File;
    durationSeconds: number | null;
    onProgress?: (fraction: number, stage: string) => void;
  }) => Promise<VideoRow>;
  addClips: (videoId: string, clips: {
    label: string;
    kind: 'split' | 'ai';
    durationSeconds: number;
    blob: Blob;
  }[]) => Promise<ClipRow[]>;
  setVideoStatus: (
    id: string,
    status: VideoRow['status'],
    errorMessage?: string | null,
    durationSeconds?: number | null
  ) => Promise<void>;
  deleteVideo: (id: string) => Promise<void>;
  getVideoFile: (video: VideoRow) => Promise<File>;
  getClipFile: (clip: ClipRow) => Promise<File | null>;
}

function truncate(message: string, length = 300): string {
  return message.length > length ? message.slice(0, length) : message;
}

/**
 * Coordinates device-local video files with metadata-only rows in Supabase.
 * No video bytes ever reach the server — the database holds titles, sizes,
 * statuses and clip records, so the Dashboard reflects real state.
 */
export function useStudioData(): StudioData {
  const [videos, setVideos] = useState<VideoRow[]>([]);
  const [clips, setClips] = useState<ClipRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setError(null);
    const [videosResult, clipsResult] = await Promise.all([
      supabase.from('videos').select('*').order('created_at', { ascending: false }),
      supabase.from('clips').select('*').order('created_at', { ascending: true }),
    ]);
    if (videosResult.error) {
      setError(videosResult.error.message);
      setVideos([]);
    } else {
      setVideos(videosResult.data as VideoRow[]);
    }
    if (clipsResult.error) {
      setError(clipsResult.error.message);
      setClips([]);
    } else {
      setClips(clipsResult.data as ClipRow[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const addVideo: StudioData['addVideo'] = useCallback(async (input) => {
    const id = crypto.randomUUID();
    input.onProgress?.(0.15, 'Copying to device storage');
    await saveVideoLocally(id, input.file);
    input.onProgress?.(0.85, 'Registering video');

    const insert = {
      id,
      title: input.title,
      local_file_key: id,
      size_bytes: input.file.size,
      duration_seconds: input.durationSeconds,
      status: 'uploaded' as const,
    };
    const { data, error: insertError } = await supabase
      .from('videos')
      .insert(insert)
      .select()
      .single();
    if (insertError) {
      await deleteVideoLocally(id);
      throw new Error(`Could not register the video: ${insertError.message}`);
    }
    const row = data as VideoRow;
    setVideos((prev) => [row, ...prev]);
    input.onProgress?.(1, 'Ready');
    return row;
  }, []);

  const addClips: StudioData['addClips'] = useCallback(async (videoId, list) => {
    const rows: ClipRow[] = [];
    for (const clip of list) {
      const clipId = crypto.randomUUID();
      await saveClipLocally(clipId, clip.blob);
      const { data, error: insertError } = await supabase
        .from('clips')
        .insert({
          id: clipId,
          video_id: videoId,
          label: clip.label,
          kind: clip.kind,
          duration_seconds: clip.durationSeconds,
          size_bytes: clip.blob.size,
          local_file_key: clipId,
        })
        .select()
        .single();
      if (insertError) {
        await deleteClipLocally(clipId);
        throw new Error(`Could not save clip: ${insertError.message}`);
      }
      rows.push(data as ClipRow);
    }
    setClips((prev) => [...prev, ...rows]);
    return rows;
  }, []);

  const setVideoStatus: StudioData['setVideoStatus'] = useCallback(async (
    id,
    status,
    errorMessage,
    durationSeconds
  ) => {
    const patch: Partial<VideoRow> = { status };
    if (errorMessage !== undefined) patch.error_message = errorMessage;
    if (durationSeconds !== undefined) patch.duration_seconds = durationSeconds;
    const { error: updateError } = await supabase
      .from('videos')
      .update(patch)
      .eq('id', id);
    if (updateError) throw new Error(truncate(updateError.message));
    setVideos((prev) =>
      prev.map((v) =>
        v.id === id
          ? { ...v, ...patch, error_message: errorMessage ?? null }
          : v
      )
    );
  }, []);

  const deleteVideo: StudioData['deleteVideo'] = useCallback(async (id) => {
    const { data: clipRows } = await supabase
      .from('clips')
      .select('id')
      .eq('video_id', id);
    if (clipRows) {
      for (const clip of clipRows) await deleteClipLocally(clip.id);
    }
    await deleteVideoLocally(id);
    await supabase.from('videos').delete().eq('id', id);
    setVideos((prev) => prev.filter((v) => v.id !== id));
    setClips((prev) => prev.filter((c) => c.video_id !== id));
  }, []);

  const getVideoFile: StudioData['getVideoFile'] = useCallback(async (video) => {
    try {
      return await loadVideoFile(video.local_file_key, video.title);
    } catch {
      throw new Error(
        'This video lives on the device it was added with. Open RJ STUDIO on that device to process it.'
      );
    }
  }, []);

  const getClipFile: StudioData['getClipFile'] = useCallback(async (clip) => {
    return loadClipFile(clip.local_file_key);
  }, []);

  return {
    videos,
    clips,
    loading,
    error,
    refresh,
    addVideo,
    addClips,
    setVideoStatus,
    deleteVideo,
    getVideoFile,
    getClipFile,
  };
}
