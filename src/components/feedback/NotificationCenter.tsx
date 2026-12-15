import { useEffect, useRef, useState } from 'react';
import { useNotificationStore } from '../../store/notification-store';
import type { AppNotification, AppNotificationLevel } from '../../types/notification';

type LiveAnnouncement = { text: string; assertive: boolean } | null;

const DURATION_MS: Record<AppNotificationLevel, number> = { success: 4000, info: 4000, warning: 6000, error: 7000 };

const levelStyle: Record<AppNotificationLevel, { icon: string; color: string }> = {
  success: { icon: 'check_circle', color: 'text-primary' },
  info: { icon: 'info', color: 'text-on-surface-variant' },
  warning: { icon: 'warning', color: 'text-warning' },
  error: { icon: 'error', color: 'text-error' }
};

function Toast({ item, onDismiss }: { item: AppNotification; onDismiss: (id: string) => void }) {
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return undefined;
    const timer = setTimeout(() => onDismiss(item.id), item.durationMs ?? DURATION_MS[item.level]);
    return () => clearTimeout(timer);
  }, [item.id, item.level, item.durationMs, onDismiss, paused]);

  const style = levelStyle[item.level];
  return (
    <div
      data-testid="toast"
      data-level={item.level}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="pointer-events-auto flex w-full items-start gap-3 rounded-2xl border border-on-surface/10 bg-surface-container-high p-4 shadow-2xl"
    >
      <span aria-hidden="true" className={`material-symbols-outlined mt-0.5 shrink-0 text-xl ${style.color}`} style={{ fontVariationSettings: "'FILL' 1" }}>
        {style.icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="break-words text-sm font-bold text-on-surface">{item.title}</p>
        {item.description ? <p className="mt-0.5 break-words text-sm text-on-surface-variant">{item.description}</p> : null}
        {item.action ? (
          <button
            type="button"
            data-testid="toast-action"
            onClick={() => {
              item.action?.onClick();
              onDismiss(item.id);
            }}
            className="mt-2 rounded-full px-3 py-1 text-sm font-bold text-primary transition-colors hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-primary"
          >
            {item.action.label}
          </button>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(item.id)}
        aria-label={`Fechar aviso: ${item.title}`}
        className="-m-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-on-surface/5 hover:text-on-surface focus-visible:outline-2 focus-visible:outline-primary"
      >
        <span aria-hidden="true" className="material-symbols-outlined text-lg">close</span>
      </button>
    </div>
  );
}

/**
 * Avisos (toasts) do app, sem depender do Ant Design — o `notification` dele puxava o núcleo do
 * antd para o carregamento inicial (R2-FE-06). O texto é anunciado pelas regiões live (polite
 * para sucesso/informação, assertive para erro/alerta); os cartões visuais ficam no topo, abaixo
 * do header, sem cobrir a barra inferior do celular.
 */
export function NotificationCenter() {
  const queue = useNotificationStore((state) => state.queue);
  const dismiss = useNotificationStore((state) => state.dismiss);
  const [announcement, setAnnouncement] = useState<LiveAnnouncement>(null);
  const announcedRef = useRef(new Set<string>());

  useEffect(() => {
    const latest = [...queue].reverse().find((item) => !announcedRef.current.has(item.id));
    if (!latest) return;
    for (const item of queue) announcedRef.current.add(item.id);
    setAnnouncement({
      text: latest.description ? `${latest.title}. ${latest.description}` : latest.title,
      assertive: latest.level === 'error' || latest.level === 'warning'
    });
  }, [queue]);

  return (
    <>
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement && !announcement.assertive ? announcement.text : ''}
      </div>
      <div className="sr-only" role="alert" aria-live="assertive" aria-atomic="true">
        {announcement && announcement.assertive ? announcement.text : ''}
      </div>
      {queue.length > 0 ? (
        <div
          // Os textos já são anunciados pelas regiões acima; aqui só o botão de fechar é interativo.
          className="pointer-events-none fixed inset-x-0 top-0 z-[1100] flex flex-col items-center gap-2 px-safe-4 pt-[calc(env(safe-area-inset-top)+0.75rem)] sm:inset-x-auto sm:right-0 sm:w-[24rem] sm:items-end sm:pr-6 sm:pt-[calc(env(safe-area-inset-top)+1rem)]"
        >
          {queue.map((item) => <Toast key={item.id} item={item} onDismiss={dismiss} />)}
        </div>
      ) : null}
    </>
  );
}
