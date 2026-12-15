/** Casamento de códigos lidos de um arquivo com contas (vencimento + valor) ou competências de recorrência. */
export type CandidatoCodigo = { codigo?: string | null; valor?: number | null; vencimento?: string | null };
export type CompetenciaCodigo = { competencia?: string | null; dataVencimento?: string | null; valor?: number | null; codigo?: string | null };

const mesmoValor = (a?: number | null, b?: number | null) => a != null && b != null && Math.abs(a - b) < 0.005;

/** O candidato corresponde à conta: mesmo valor e, quando o código traz vencimento, o mesmo vencimento. */
export function correspondeAConta(candidato: CandidatoCodigo, conta: { valor?: number | null; vencimento?: string | null }): boolean {
  if (!mesmoValor(candidato.valor, conta.valor)) return false;
  return !candidato.vencimento || !conta.vencimento || candidato.vencimento === conta.vencimento;
}

/**
 * Competência sugerida para um código: a ocorrência com o mesmo vencimento e valor; senão o mês
 * do vencimento do código; senão a primeira ocorrência sem código com o mesmo valor.
 */
export function sugerirCompetencia(candidato: CandidatoCodigo, itens: CompetenciaCodigo[]): string | null {
  if (candidato.vencimento) {
    const exata = itens.find((item) => item.dataVencimento === candidato.vencimento && (candidato.valor == null || mesmoValor(item.valor, candidato.valor)));
    return exata?.competencia ?? candidato.vencimento.slice(0, 7);
  }
  if (candidato.valor != null) {
    const porValor = itens.find((item) => !item.codigo && mesmoValor(item.valor, candidato.valor));
    if (porValor?.competencia) return porValor.competencia;
  }
  return null;
}

export function competenciaValida(competencia: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(competencia);
}
