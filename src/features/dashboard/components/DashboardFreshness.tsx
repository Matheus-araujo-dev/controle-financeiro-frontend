import { useEffect, useState } from 'react';

interface DashboardFreshnessProps {
  /** `dataUpdatedAt` da consulta principal (0 enquanto não há dados). */
  updatedAt: number;
  refreshing: boolean;
  onRefresh: () => void;
  className?: string;
}

export function formatFreshness(updatedAt: number, now: number) {
  const minutes = Math.floor(Math.max(0, now - updatedAt) / 60_000);
  if (minutes < 1) return 'Atualizado agora';
  if (minutes < 60) return `Atualizado há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Atualizado há ${hours} h`;
  const days = Math.floor(hours / 24);
  return `Atualizado há ${days} ${days === 1 ? 'dia' : 'dias'}`;
}

/** Mostra a idade dos números do dashboard e permite rebuscar tudo (R2-FE-08). */
export function DashboardFreshness({ updatedAt, refreshing, onRefresh, className = '' }: DashboardFreshnessProps) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  if (!updatedAt) return null;

  return (
    <div className={`flex items-center justify-end gap-1 text-xs font-semibold text-on-surface-variant ${className}`}>
      <span>{refreshing ? 'Atualizando…' : formatFreshness(updatedAt, Math.max(now, updatedAt))}</span>
      <button
        type="button"
        onClick={onRefresh}
        disabled={refreshing}
        aria-label="Atualizar dados do dashboard"
        title="Atualizar"
        className="tap-44 inline-flex h-11 w-11 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-on-surface/8 hover:text-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-60"
      >
        <span className={`material-symbols-outlined text-lg ${refreshing ? 'animate-spin motion-reduce:animate-none' : ''}`} aria-hidden="true">refresh</span>
      </button>
    </div>
  );
}
