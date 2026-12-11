import { useState } from 'react';
import { Scissors, RotateCcw } from 'lucide-react';
import { Card, ErrorBanner, GhostButton, GoldButton, NoticeBanner, ProgressBar, SectionTitle } from '@/components/ui';
import { splitVideo, memoryWarningNeeded } from '@/lib/ffmpeg';
import type { StudioData } from '@/lib/useStudioData';
import type { VideoRow } from '@/lib/supabase';

export default function SplitView({
  studio,
  onDone,
}: {
  studio: StudioData;
  onDone: () => void;
}) {
  const [video, setVideo] = useState<VideoRow | null>(null);
  const [segment, setSegment] = useState<30 | 60>(30);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [memoryWarning, setMemoryWarning] = useState<string | null>(null);

  const run = async () => {
    if (!video) return;
    setBusy(true);
    setError(null);
    setProgress(0.02);
    setStage('Loading video');
    try {
      await studio.setVideoStatus(video.id, 'processing');
      const file = await studio.getVideoFile(video);
      const memWarning = memoryWarningNeeded(file.size);
      if (memWarning) setMemoryWarning(memWarning);

      const parts = await splitVideo(file, segment, (fraction, label) => {
        setProgress(fraction);
        setStage(label);
      });
      setStage('Saving clips');
      await studio.addClips(
        video.id,
        parts.map((p) => ({
          label: p.name,
          kind: 'split' as const,
          durationSeconds: segment,
          blob: p.blob,
        }))
      );
      await studio.setVideoStatus(video.id, 'ready', null, video.duration_seconds);
      onDone();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Splitting failed. Please try again.';
      setError(message);
      await studio.setVideoStatus(video.id, 'failed', message).catch(() => undefined);
    } finally {
      setBusy(false);
    }
  };

  const ready = studio.videos.filter((v) => v.status !== 'processing');

  return (
    <div>
      <SectionTitle
        title="Equal Split"
        subtitle="Cut a video into equal 30-second or 60-second parts — original quality preserved, no re-encoding."
      />

      {error && (
        <div className="mb-4 space-y-3">
          <ErrorBanner message={error} />
          <div className="flex justify-center">
            <GhostButton onClick={run}>
              <span className="inline-flex items-center gap-1.5"><RotateCcw size={14} /> Retry</span>
            </GhostButton>
          </div>
        </div>
      )}

      {memoryWarning && !error && (
        <div className="mb-4"><NoticeBanner>{memoryWarning}</NoticeBanner></div>
      )}

      <Card>
        <p className="mb-2 text-sm font-medium text-zinc-300">1. Choose a video</p>
        {studio.videos.length === 0 ? (
          <NoticeBanner>Upload a video first — the Split tool works on videos in your library.</NoticeBanner>
        ) : (
          <div className="space-y-2">
            {ready.map((v) => (
              <button
                key={v.id}
                onClick={() => setVideo(v)}
                className={`w-full rounded-xl border px-4 py-3 text-left transition ${
                  video?.id === v.id
                    ? 'border-gold-500 bg-gold-600/10'
                    : 'border-night-600 bg-night-800'
                }`}
              >
                <p className="truncate text-sm font-medium text-white">{v.title}</p>
                <p className="text-xs text-zinc-500">
                  {v.duration_seconds ? `${Math.round(Number(v.duration_seconds))}s` : 'Length unknown'}
                </p>
              </button>
            ))}
          </div>
        )}

        <p className="mb-2 mt-5 text-sm font-medium text-zinc-300">2. Clip length</p>
        <div className="grid grid-cols-2 gap-3">
          {([30, 60] as const).map((s) => (
            <button
              key={s}
              onClick={() => setSegment(s)}
              className={`rounded-2xl border px-4 py-4 text-center transition ${
                segment === s
                  ? 'border-gold-500 bg-gold-600/10 text-gold-300'
                  : 'border-night-600 bg-night-800 text-zinc-300'
              }`}
            >
              <span className="block text-2xl font-bold">{s}s</span>
              <span className="text-xs opacity-70">per clip</span>
            </button>
          ))}
        </div>

        {busy && (
          <div className="mt-5">
            <ProgressBar value={progress} label={stage} />
            <p className="mt-2 text-xs text-zinc-500">
              Processing on this device — keep this screen open. Long videos take a few minutes.
            </p>
          </div>
        )}

        <div className="mt-5">
          <GoldButton onClick={run} disabled={!video || busy}>
            {busy ? 'Splitting…' : `Split into ${segment}-second clips`}
          </GoldButton>
        </div>

        {!busy && video && (
          <p className="mt-3 text-center text-xs text-zinc-500">{video.title}</p>
        )}
      </Card>

      {!busy && studio.clips.length > 0 && (
        <Card className="mt-4">
          <p className="text-sm font-medium text-zinc-300">Recently created clips</p>
          <div className="mt-3 space-y-2">
            {studio.clips.slice(-4).reverse().map((c) => (
              <div key={c.id} className="rounded-xl bg-night-800 px-4 py-3">
                <p className="truncate text-sm text-white">{c.label}</p>
                <p className="text-xs text-zinc-500">{Math.round(Number(c.duration_seconds))}s clip</p>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="mt-4 flex items-center justify-center gap-2 text-xs text-zinc-600">
        <Scissors size={14} /> Real FFmpeg processing on this device — nothing simulated.
      </div>
    </div>
  );
}
