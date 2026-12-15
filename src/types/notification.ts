export type AppNotificationLevel = 'success' | 'info' | 'warning' | 'error';

export type AppNotification = {
  id: string;
  level: AppNotificationLevel;
  title: string;
  description?: string;
  /** Ação opcional exibida no aviso (ex.: "Desfazer"). */
  action?: { label: string; onClick: () => void };
  /** Duração própria em milissegundos (sobrepõe a padrão do nível). */
  durationMs?: number;
};
