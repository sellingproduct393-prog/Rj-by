import { useRef, useState } from 'react';
import { UploadCloud, CheckCircle2, HardDrive, Lock } from 'lucide-react';
import { Card, ErrorBanner, GoldButton, NoticeBanner, ProgressBar, SectionTitle, Spinner } from '@/components/ui';
import { readVideoDuration, memoryWarningNeeded } from '@/lib/ffmpeg';
import { opfsSupported } from '@/lib/localStore';
import { formatBytes, formatDuration } from '@/lib/utils';
import type { StudioData } from '@/lib/useStudioData';

export default function UploadView({
  studio,
  onDone,
}: {
  studio: StudioData;
  onDone: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [memoryWarning, setMemoryWarning] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [stage, setStage] = useState('');

  const pick = (f: File | null) => {
    setError(null);
    setMemoryWarning(null);
    setFile(f);
    setDuration(null);
    if (!f) return;
    if (!f.type.startsWith('video/') && !/\.(mp4|mov|m4v|webm|avi|mkv)$/i.test(f.name)) {
      setError('That does not look like a video file. Please choose a video from your library.');
      setFile(null);
      return;
    }
    const memWarning = memoryWarningNeeded(f.size);
    if (memWarning) setMemoryWarning(memWarning);
    readVideoDuration(f)
      .then(setDuration)
      .catch((err: Error) => {
        setError(err.message);
        setFile(null);
      });
  };

  const upload = async () => {
    if (!file) return;
    setError(null);
    setProgress(0.02);
    setStage('Preparing');
    try {
      await studio.addVideo({
        title: file.name,
        file,
        durationSeconds: duration,
        onProgress: (fraction, stageLabel) => {
          setProgress(fraction);
          setStage(stageLabel);
        },
      });
      setProgress(1);
      setStage('Saved on this device');
      setFile(null);
      if (inputRef.current) inputRef.current.value = '';
      setTimeout(onDone, 900);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the video. Please try again.');
      setProgress(null);
      setStage('');
    }
  };

  return (
    <div>
      <SectionTitle
        title="Upload Video"
        subtitle="Your video stays on this iPhone — it is copied into the app's private storage and never sent to a server."
      />

      {!opfsSupported() && (
        <div className="mb-4">
          <NoticeBanner>
            This browser does not support on-device video storage. Please use Safari on iOS 15.2
            or later, or a recent Chrome or Edge.
          </NoticeBanner>
        </div>
      )}

      {error && <div className="mb-4"><ErrorBanner message={error} /></div>}
      {memoryWarning && (
        <div className="mb-4">
          <NoticeBanner>{memoryWarning}</NoticeBanner>
        </div>
      )}

      <Card>
        <input
          ref={inputRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={(e) => pick(e.target.files?.[0] ?? null)}
        />
        <button
          onClick={() => inputRef.current?.click()}
          className="flex w-full flex-col items-center rounded-2xl border-2 border-dashed border-night-600 px-6 py-10 transition hover:border-gold-600/60"
        >
          <UploadCloud size={44} className="text-gold-500" />
          <span className="mt-4 text-base font-semibold text-white">Choose Video</span>
          <span className="mt-1 text-xs text-zinc-500">MP4, MOV, WebM — processed on this device</span>
        </button>

        {file && (
          <div className="mt-4 rounded-2xl border border-night-700 bg-night-800 p-4">
            <p className="truncate text-sm font-medium text-white">{file.name}</p>
            <p className="mt-1 text-xs text-zinc-400">
              {formatBytes(file.size)}
              {duration !== null && ` • ${formatDuration(duration)}`}
            </p>
          </div>
        )}

        {progress !== null && progress < 1 && (
          <div className="mt-4">
            <ProgressBar value={progress} label={stage || 'Saving'} />
            <div className="mt-3 flex items-center justify-center gap-2 text-sm text-zinc-400">
              <Spinner className="size-4" /> Copying into private device storage…
            </div>
          </div>
        )}

        <div className="mt-5">
          <GoldButton onClick={upload} disabled={!file || (progress !== null && progress < 1) || duration === null}>
            {progress !== null && progress < 1 ? 'Saving…' : 'Save to Library'}
          </GoldButton>
        </div>

        {progress === 1 && (
          <div className="mt-3 flex items-center justify-center gap-2 text-sm text-emerald-400">
            <CheckCircle2 size={16} /> Saved — open the Dashboard to process it.
          </div>
        )}
      </Card>

      <Card className="mt-4">
        <div className="flex gap-3">
          <HardDrive size={20} className="mt-0.5 shrink-0 text-gold-400" />
          <div className="text-sm leading-relaxed text-zinc-300">
            <p className="font-medium text-white">On-device processing</p>
            <p className="mt-1">
              Videos are copied into the browser's private storage, so there is no upload wait and
              no size ceiling beyond your device's free space. Splitting and AI clips run entirely
              on this device with FFmpeg — original quality is preserved.
            </p>
            <p className="mt-2 flex items-start gap-1.5 text-zinc-400">
              <Lock size={13} className="mt-0.5 shrink-0" />
              Video bytes never leave your iPhone. Only titles, sizes and clip records are synced
              to your dashboard database.
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}
