import { useState } from 'react';
import {
  Download,
  Film,
  PlayCircle,
  Trash2,
  Package,
  AlertTriangle,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import JSZip from 'jszip';
import {
  Card,
  EmptyState,
  ErrorBanner,
  GhostButton,
  GoldButton,
  ProgressBar,
  Spinner,
} from '@/components/ui';
import { downloadBlob, formatBytes, formatDate, formatDuration } from '@/lib/utils';
import type { StudioData } from '@/lib/useStudioData';
import type { ClipRow, VideoRow } from '@/lib/supabase';
import type { Tab } from '@/App';

export default function Dashboard({
  studio,
  goTo,
}: {
  studio: StudioData;
  goTo: (tab: Tab) => void;
}) {
  const [zippingId, setZippingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const stats = {
    videos: studio.videos.length,
    clips: studio.clips.length,
    ready: studio.videos.filter((v) => v.status === 'ready').length,
  };

  const downloadAll = async (video: VideoRow, clips: ClipRow[]) => {
    setError(null);
    setZippingId(video.id);
    try {
      const zip = new JSZip();
      for (const clip of clips) {
        const res = await fetch(studio.getClipUrl(clip));
        if (!res.ok) throw new Error(`Could not fetch ${clip.label}`);
        zip.file(safeName(`${video.title}-${clip.label}`) + '.mp4', await res.blob());
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      await downloadBlob(blob, safeName(video.title) + '-clips.zip');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not build the zip file.');
    } finally {
      setZippingId(null);
    }
  };

  const clipsFor = (videoId: string) =>
    studio.clips.filter((c) => c.video_id === videoId);

  if (studio.loading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner className="size-8" />
      </div>
    );
  }

  return (
    <div>
      <h1 className="font-display text-3xl font-bold text-white">Dashboard</h1>
      <p className="mt-1 text-sm text-zinc-400">Your library, processing jobs and finished clips.</p>

      {studio.error && <div className="mt-4"><ErrorBanner message={studio.error} /></div>}
      {error && <div className="mt-4"><ErrorBanner message={error} /></div>}

      <div className="mt-5 grid grid-cols-3 gap-3">
        <StatCard label="Videos" value={stats.videos} />
        <StatCard label="Clips" value={stats.clips} />
        <StatCard label="Ready" value={stats.ready} />
      </div>

      <div className="mt-6 space-y-4">
        {studio.videos.length === 0 && (
          <EmptyState
            icon={<Film size={44} />}
            title="No videos yet"
            body="Upload your first video to start creating Reels and Shorts."
          />
        )}

        {studio.videos.map((video) => {
          const clips = clipsFor(video.id);
          return (
            <Card key={video.id}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-white">{video.title}</p>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {formatBytes(video.size_bytes)}
                    {video.duration_seconds && ` • ${formatDuration(Number(video.duration_seconds))}`}
                    {` • ${formatDate(video.created_at)}`}
                  </p>
                </div>
                <StatusBadge video={video} />
              </div>

              {video.status === 'processing' && (
                <div className="mt-4">
                  <ProgressBar value={0.5} label="Processing on this device" />
                  <p className="mt-2 text-xs text-zinc-500">
                    Rendering happens in the browser — open the tool you started from to watch progress.
                  </p>
                </div>
              )}

              {video.status === 'failed' && video.error_message && (
                <div className="mt-4 rounded-xl border border-red-900/50 bg-red-950/30 px-3 py-2 text-xs text-red-300">
                  <span className="inline-flex items-center gap-1 font-medium">
                    <AlertTriangle size={12} /> Failed
                  </span>
                  <p className="mt-1">{video.error_message}</p>
                </div>
              )}

              {clips.length > 0 && (
                <div className="mt-4 space-y-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                    {clips.length} clip{clips.length > 1 ? 's' : ''}
                  </p>
                  {clips.map((clip) => (
                    <ClipRowItem key={clip.id} clip={clip} getUrl={studio.getClipUrl} />
                  ))}
                  <div className="pt-2">
                    <GoldButton
                      onClick={() => downloadAll(video, clips)}
                      disabled={zippingId === video.id}
                    >
                      <span className="inline-flex items-center justify-center gap-2">
                        {zippingId === video.id ? (
                          <><Loader2 size={18} className="animate-spin" /> Preparing ZIP…</>
                        ) : (
                          <><Package size={18} /> Download all ({clips.length})</>
                        )}
                      </span>
                    </GoldButton>
                  </div>
                </div>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                {video.status === 'ready' && (
                  <GhostButton onClick={() => goTo('split')}>Make more clips</GhostButton>
                )}
                {video.status === 'uploaded' && (
                  <>
                    <GhostButton onClick={() => goTo('split')}>Split into clips</GhostButton>
                    <GhostButton onClick={() => goTo('ai')}>AI Auto Clips</GhostButton>
                  </>
                )}
                <GhostButton
                  onClick={() => studio.deleteVideo(video.id)}
                  className="!border-red-900/50 !text-red-400"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Trash2 size={14} /> Delete
                  </span>
                </GhostButton>
              </div>
            </Card>
          );
        })}
      </div>

      {studio.videos.length === 0 && (
        <div className="mt-6">
          <GoldButton onClick={() => goTo('upload')}>Upload your first video</GoldButton>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-night-700 bg-night-850 px-4 py-3 text-center">
      <p className="gold-text font-display text-2xl font-bold">{value}</p>
      <p className="mt-0.5 text-[11px] uppercase tracking-wide text-zinc-500">{label}</p>
    </div>
  );
}

function StatusBadge({ video }: { video: VideoRow }) {
  const map: Record<VideoRow['status'], { icon: typeof Film; text: string; cls: string }> = {
    uploaded: { icon: PlayCircle, text: 'Uploaded', cls: 'text-zinc-400 border-night-600' },
    processing: { icon: Loader2, text: 'Processing', cls: 'text-gold-400 border-gold-700/50' },
    ready: { icon: CheckCircle2, text: 'Ready', cls: 'text-emerald-400 border-emerald-800/50' },
    failed: { icon: AlertTriangle, text: 'Failed', cls: 'text-red-400 border-red-900/50' },
  };
  const { icon: Icon, text, cls } = map[video.status];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium ${cls}`}>
      <Icon size={12} className={video.status === 'processing' ? 'animate-spin' : ''} />
      {text}
    </span>
  );
}

function ClipRowItem({ clip, getUrl }: { clip: ClipRow; getUrl: (c: ClipRow) => string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-night-800 p-2">
      <video
        src={getUrl(clip)}
        controls
        playsInline
        preload="metadata"
        className="h-16 w-9 shrink-0 rounded-lg bg-black object-cover"
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-white">{clip.label}</p>
        <p className="text-xs text-zinc-500">
          {Math.round(Number(clip.duration_seconds))}s • {formatBytes(clip.size_bytes)} •{' '}
          {clip.kind === 'ai' ? 'AI highlight' : 'Split'}
        </p>
      </div>
      <button
        onClick={() => downloadBlobAsync(getUrl(clip), clip)}
        className="shrink-0 rounded-lg border border-night-600 p-2 text-zinc-300 transition hover:border-gold-600/50 hover:text-gold-400"
        aria-label={`Download ${clip.label}`}
      >
        <Download size={16} />
      </button>
    </div>
  );
}

async function downloadBlobAsync(url: string, clip: ClipRow) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('download failed');
    const blob = await res.blob();
    await downloadBlob(blob, safeName(clip.label) + '.mp4');
  } catch {
    window.open(url, '_blank');
  }
}

function safeName(name: string): string {
  return name.replace(/[^\w\- ]+/g, '').replace(/\s+/g, '-').slice(0, 60) || 'clip';
}
