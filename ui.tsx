import { clsx } from '@/lib/utils';
import type { ReactNode } from 'react';

export function GoldButton({
  children,
  onClick,
  disabled,
  className,
  type = 'button',
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
  type?: 'button' | 'submit';
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={clsx(
        'w-full rounded-2xl bg-gradient-to-b from-gold-400 to-gold-600 px-5 py-4 text-base font-semibold text-night-950 shadow-gold transition active:scale-[0.98] disabled:opacity-40 disabled:active:scale-100',
        className
      )}
    >
      {children}
    </button>
  );
}

export function GhostButton({
  children,
  onClick,
  disabled,
  className,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={clsx(
        'rounded-xl border border-night-600 bg-night-800 px-4 py-2.5 text-sm font-medium text-zinc-200 transition hover:border-gold-600/50 hover:text-gold-400 disabled:opacity-40',
        className
      )}
    >
      {children}
    </button>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={clsx('rounded-3xl border border-night-700 bg-night-850 p-5 shadow-card', className)}>
      {children}
    </div>
  );
}

export function SectionTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mb-5">
      <h2 className="font-display text-2xl font-bold text-white">{title}</h2>
      {subtitle && <p className="mt-1 text-sm leading-relaxed text-zinc-400">{subtitle}</p>}
    </div>
  );
}

export function ProgressBar({ value, label }: { value: number; label?: string }) {
  const pct = Math.min(100, Math.max(0, Math.round(value * 100)));
  return (
    <div>
      {label && (
        <div className="mb-2 flex justify-between text-xs text-zinc-400">
          <span>{label}</span>
          <span className="text-gold-400">{pct}%</span>
        </div>
      )}
      <div className="h-2 overflow-hidden rounded-full bg-night-700">
        <div
          className="h-full rounded-full bg-gradient-to-r from-gold-500 to-gold-300 transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={clsx(
        'inline-block size-5 animate-spin rounded-full border-2 border-gold-500 border-t-transparent',
        className
      )}
    />
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="rounded-2xl border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm leading-relaxed text-red-300">
      {message}
    </div>
  );
}

export function NoticeBanner({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-gold-700/40 bg-gold-600/10 px-4 py-3 text-sm leading-relaxed text-gold-300">
      {children}
    </div>
  );
}

export function EmptyState({ icon, title, body }: { icon: ReactNode; title: string; body: string }) {
  return (
    <div className="flex flex-col items-center rounded-3xl border border-dashed border-night-600 px-6 py-12 text-center">
      <div className="mb-4 text-gold-500">{icon}</div>
      <p className="font-medium text-white">{title}</p>
      <p className="mt-1 max-w-xs text-sm text-zinc-500">{body}</p>
    </div>
  );
}
