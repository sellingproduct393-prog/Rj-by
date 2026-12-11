import { useState } from 'react';
import { LayoutDashboard, Upload, Scissors, Sparkles, Youtube } from 'lucide-react';
import { Logo, Wordmark } from '@/components/Logo';
import { clsx } from '@/lib/utils';
import { useStudioData } from '@/lib/useStudioData';
import Dashboard from '@/views/Dashboard';
import UploadView from '@/views/UploadView';
import SplitView from '@/views/SplitView';
import AiClipsView from '@/views/AiClipsView';
import YouTubeView from '@/views/YouTubeView';

export type Tab = 'dashboard' | 'upload' | 'split' | 'ai' | 'youtube';

const TABS: { id: Tab; label: string; icon: typeof Upload }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'upload', label: 'Upload', icon: Upload },
  { id: 'split', label: 'Split', icon: Scissors },
  { id: 'ai', label: 'AI Clips', icon: Sparkles },
  { id: 'youtube', label: 'YouTube', icon: Youtube },
];

export default function App() {
  const [tab, setTab] = useState<Tab>('dashboard');
  const studio = useStudioData();

  return (
    <div className="min-h-screen bg-night-950 text-zinc-100">
      {/* Ambient glow */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 top-0 h-72 bg-[radial-gradient(60%_100%_at_50%_0%,rgba(232,185,59,0.12),transparent_70%)]"
      />

      <header className="glass safe-top sticky top-0 z-40 border-b border-night-700">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
          <button onClick={() => setTab('dashboard')} className="flex items-center gap-3 text-left">
            <Logo size={40} />
            <Wordmark />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pb-28 pt-6">
        {tab === 'dashboard' && <Dashboard studio={studio} goTo={setTab} />}
        {tab === 'upload' && <UploadView studio={studio} onDone={() => setTab('dashboard')} />}
        {tab === 'split' && <SplitView studio={studio} onDone={() => setTab('dashboard')} />}
        {tab === 'ai' && <AiClipsView studio={studio} onDone={() => setTab('dashboard')} />}
        {tab === 'youtube' && <YouTubeView studio={studio} onDone={() => setTab('dashboard')} />}
      </main>

      <nav className="glass safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-night-700">
        <div className="mx-auto grid max-w-3xl grid-cols-5">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={clsx(
                'flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition',
                tab === id ? 'text-gold-400' : 'text-zinc-500'
              )}
            >
              <Icon size={22} strokeWidth={tab === id ? 2.4 : 1.8} />
              {label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
