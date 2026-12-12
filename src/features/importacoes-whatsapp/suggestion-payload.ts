export type SuggestionPayload = {
  descricao?: string;
  valor?: number | null;
  dataIdentificada?: string | null;
  tipoMovimentacaoSugerido?: string | null;
  emissor?: string | null;
  titular?: string | null;
  cartaoFinal?: string | null;
  portador?: string | null;
  parcela?: string | null;
  dataVencimento?: string | null;
  periodoInicio?: string | null;
  periodoFim?: string | null;
  ehEstorno?: boolean | null;
  moedaOrigem?: string | null;
  valorMoedaOrigem?: number | null;
  cotacao?: number | null;
};

// O payload de cada item é lido várias vezes por render (filtro, totais, ordenação,
// colunas). Guardamos o resultado por texto para parsear cada JSON uma única vez.
const PAYLOAD_CACHE_LIMIT = 2000;
const payloadCache = new Map<string, SuggestionPayload | null>();

export function parsePayload(payload: string): SuggestionPayload | null {
  const cached = payloadCache.get(payload);
  if (cached !== undefined || payloadCache.has(payload)) return cached ?? null;

  let result: SuggestionPayload | null;
  try {
    const parsed = JSON.parse(payload);
    result = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as SuggestionPayload) : null;
  } catch {
    result = null;
  }

  if (payloadCache.size >= PAYLOAD_CACHE_LIMIT) payloadCache.clear();
  payloadCache.set(payload, result);
  return result;
}
