import { useState } from 'react';
import { Sparkles, Info, RotateCcw } from 'lucide-react';
import { Card, ErrorBanner, GhostButton, GoldButton, NoticeBanner, ProgressBar, SectionTitle, Spinner } from '@/components/ui';
import { aiAutoClips, memoryWarningNeeded } from '@/lib/ffmpeg';
import type { StudioData } from '@/lib/useStudioData';
import type { VideoRow } from '@/lib/supabase';

export default function AiClipsView({
  studio,
  onDone,
}: {
  studio: StudioData;
  onDone: () => void;
}) {
  const [video, setVideo] = useState<VideoRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState('');
  const [error, setError] = useState<string | null>(null);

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
      if (memWarning) setStage(memWarning.slice(0, 60));

      const results = await aiAutoClips(file, (fraction, label) => {
        setProgress(fraction);
        setStage(label);
      });
      setStage('Saving clips');
      await studio.addClips(
        video.id,
        results.map((r) => ({
          label: r.name,
          kind: 'ai' as const,
          durationSeconds: r.duration,
          blob: r.blob,
        }))
      );
      await studio.setVideoStatus(video.id, 'ready', null, video.duration_seconds);
      onDone();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'AI clip creation failed. Please try again.';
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
        title="AI Auto Clips"
        subtitle="Pick a video and let the studio find its most engaging moments, then cut them into ready-to-post clips."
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

      <Card>
        <p className="mb-2 text-sm font-medium text-zinc-300">Choose a video</p>
        {studio.videos.length === 0 ? (
          <NoticeBanner>Upload a video first — AI Auto Clips works on videos in your library.</NoticeBanner>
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

        {busy && (
          <div className="mt-5">
            <ProgressBar value={progress} label={stage} />
            <div className="mt-3 flex items-center justify-center gap-2 text-sm text-zinc-400">
              <Spinner className="size-4" /> Processing on this device — keep this screen open.
            </div>
          </div>
        )}

        <div className="mt-5">
          <GoldButton onClick={run} disabled={!video || busy}>
            {busy ? 'Creating clips…' : 'Create AI Clips'}
          </GoldButton>
        </div>

        {!busy && video && (
          <p className="mt-3 text-center text-xs text-zinc-500">{video.title}</p>
        )}
      </Card>

      <Card className="mt-4">
        <div className="flex gap-3">
          <Info size={20} className="mt-0.5 shrink-0 text-gold-400" />
          <div className="text-sm leading-relaxed text-zinc-300">
            <p className="font-medium text-white">How the AI works here</p>
            <p className="mt-1">
              This build runs <span className="text-gold-300">on-device scene detection</span> with
              FFmpeg: it scans every scene change in one pass, cuts highlight windows around the
              strongest beats, and preserves the original quality with stream copying.
            </p>
            <p className="mt-2">
              <span className="text-gold-300">Transcript-based ranking, auto captions and semantic
              highlights</span> require connecting an external AI API from server settings. Until
              that key is configured, those features stay disabled — nothing pretends to use them.
            </p>
          </div>
        </div>
      </Card>

      <div className="mt-4 flex items-center justify-center gap-2 text-xs text-zinc-600">
        <Sparkles size={14} /> Real scene detection, on-device. No fake results.
      </div>
    </div>
  );
}
