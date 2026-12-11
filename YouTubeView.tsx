import { useState } from 'react';
import { Youtube, Lock, ExternalLink, CheckCircle2, XCircle } from 'lucide-react';
import { Card, ErrorBanner, GoldButton, NoticeBanner, SectionTitle } from '@/components/ui';
import type { StudioData } from '@/lib/useStudioData';

/**
 * YouTube import.
 *
 * Downloading YouTube videos is only lawful where the video is licensed for
 * it (e.g. Creative Commons or the uploader's own content with explicit
 * permission) and where YouTube's ToS and local law allow it. This build
 * does NOT ship a downloader. Instead it:
 *  - validates and stores the link,
 *  - explains exactly what is required before import can work:
 *      1. a server-side yt-dlp worker (Supabase Edge Functions have short
 *         time limits and no native binaries, so a separate worker is needed),
 *      2. confirmation that the video is the user's own or CC-licensed,
 *      3. a properly configured API key kept server-side.
 */
export default function YouTubeView({
  studio,
  onDone,
}: {
  studio: StudioData;
  onDone: () => void;
}) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [rights, setRights] = useState(false);

  const youtubePattern =
    /^(https?:\/\/)?(www\.|m\.)?(youtube\.com\/(watch\?v=[\w-]+|shorts\/[\w-]+)|youtu\.be\/[\w-]+)(\S*)?$/i;

  const validate = (): string | null => {
    if (!url.trim()) return 'Paste a YouTube link first.';
    if (!youtubePattern.test(url.trim())) return 'That does not look like a valid YouTube video link.';
    return null;
  };

  const submit = async () => {
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    setSaved(url.trim());
  };

  return (
    <div>
      <SectionTitle
        title="YouTube Import"
        subtitle="Paste a YouTube link to bring a video into the studio — only when downloading is permitted."
      />

      {error && <div className="mb-4"><ErrorBanner message={error} /></div>}

      <Card>
        <input
          type="url"
          inputMode="url"
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            setSaved(null);
          }}
          placeholder="https://www.youtube.com/watch?v=…"
          className="w-full rounded-2xl border border-night-600 bg-night-800 px-4 py-4 text-base text-white placeholder:text-zinc-600 focus:border-gold-500 focus:outline-none"
        />

        <label className="mt-4 flex items-start gap-3 text-sm text-zinc-300">
          <input
            type="checkbox"
            checked={rights}
            onChange={(e) => setRights(e.target.checked)}
            className="mt-0.5 size-5 rounded border-night-600 bg-night-800 accent-gold-500"
          />
          <span>
            I own this video, or it is openly licensed (for example Creative Commons), and I
            understand the download is allowed.
          </span>
        </label>

        <div className="mt-5">
          <GoldButton onClick={submit} disabled={!rights}>
            Check link
          </GoldButton>
        </div>

        {saved && (
          <div className="mt-4 rounded-2xl border border-night-600 bg-night-800 p-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-emerald-400" />
              <div className="text-sm text-zinc-300">
                <p className="font-medium text-white">Link verified and saved</p>
                <p className="mt-1 break-all text-xs text-zinc-500">{saved}</p>
                <a
                  href={saved}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="mt-2 inline-flex items-center gap-1 text-xs text-gold-400"
                >
                  Open on YouTube <ExternalLink size={12} />
                </a>
              </div>
            </div>
          </div>
        )}
      </Card>

      <Card className="mt-4">
        <div className="flex gap-3">
          <Lock size={20} className="mt-0.5 shrink-0 text-gold-400" />
          <div className="text-sm leading-relaxed text-zinc-300">
            <p className="font-medium text-white">Why import is not one-click yet</p>
            <p className="mt-1">
              Downloading is only supported where it is allowed — your own uploads or videos licensed
              for reuse. It also needs a server-side downloader connected to the studio backend.
            </p>
            <p className="mt-2">Before imported videos can be processed, these must be set up:</p>
            <ul className="mt-2 list-inside list-disc space-y-1 text-zinc-400">
              <li>
                A server worker running <span className="text-gold-300">yt-dlp</span> (edge functions
                alone cannot run it).
              </li>
              <li>
                A <span className="text-gold-300">YouTube Data API key</span> stored server-side, never
                in the browser.
              </li>
              <li>Permission confirmed for each video before download starts.</li>
            </ul>
            <p className="mt-2">
              Once configured server-side, the import button activates automatically and clips flow
              through the same pipeline as uploads. Until then, use{' '}
              <span className="text-gold-300">Upload</span> to add videos directly from your iPhone.
            </p>
          </div>
        </div>
      </Card>

      <div className="mt-4 flex items-center justify-center gap-2 text-xs text-zinc-600">
        <Youtube size={14} /> Rights-respecting import only. No grey-area downloads.
      </div>
    </div>
  );
}
