/**
 * Rótulos dos enums que a API devolve sem acento (UX-W-27): um mapa por enum, usado em
 * tabelas, cards, exportações e filtros, para não mostrar "Fisica", "Debito" ou "Economica".
 */
export const TIPO_PESSOA_LABELS: Record<string, string> = {
  Fisica: 'Física',
  Juridica: 'Jurídica',
};

export const TIPO_FORMA_PAGAMENTO_LABELS: Record<string, string> = {
  Dinheiro: 'Dinheiro',
  Pix: 'Pix',
  Boleto: 'Boleto',
  Transferencia: 'Transferência',
  Debito: 'Débito',
  Credito: 'Crédito',
  Outro: 'Outro',
};

export const NATUREZA_MOVIMENTACAO_LABELS: Record<string, string> = {
  Prevista: 'Prevista',
  Realizada: 'Realizada',
  Economica: 'Econômica',
};

export function enumLabel(labels: Record<string, string>, value: string | null | undefined): string {
  if (!value) return '—';
  return labels[value] ?? value;
}

/** Opções de select a partir do mapa (mesma ordem). */
export function enumOptions(labels: Record<string, string>) {
  return Object.entries(labels).map(([value, label]) => ({ value, label }));
}
