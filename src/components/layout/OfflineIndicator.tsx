import { useOnlineStatus } from '../../hooks/useOnlineStatus';

/** Aviso no shell quando o aparelho está sem conexão (PROD-11). */
export function OfflineIndicator() {
  const online = useOnlineStatus();
  if (online) return null;
  return (
    <div
      role="status"
      className="mb-4 flex items-center gap-2 rounded-xl border border-warning/30 bg-warning/10 px-4 py-2.5 text-sm font-medium text-on-surface"
    >
      <span className="material-symbols-outlined text-base text-warning" aria-hidden>
        cloud_off
      </span>
      Sem conexão. Os dados exibidos podem estar desatualizados e novas alterações não serão salvas até a conexão voltar.
    </div>
  );
}
