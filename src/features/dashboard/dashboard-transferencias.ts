import type { DashboardMovimentacaoResumo } from '../../types/dashboard';

/** Linha exibida: uma movimentação, ou as duas pernas de uma transferência entre contas. */
export type LinhaLancamento = DashboardMovimentacaoResumo & { transferencia?: boolean };

function semOrigem(m: DashboardMovimentacaoResumo) {
  return !m.contaPagarId && !m.contaReceberId && !m.faturaCartaoId;
}

/**
 * Uma transferência entre contas chega como duas movimentações avulsas (Saída e Entrada) do mesmo
 * dia, valor e descrição. Juntamos o par numa linha só; a navegação abre a perna de saída.
 */
export function agruparTransferencias(movimentacoes: DashboardMovimentacaoResumo[]): LinhaLancamento[] {
  const consumidas = new Set<string>();
  const linhas: LinhaLancamento[] = [];
  for (const mov of movimentacoes) {
    if (consumidas.has(mov.id)) continue;
    const par = semOrigem(mov)
      ? movimentacoes.find(
          (outra) =>
            outra.id !== mov.id &&
            !consumidas.has(outra.id) &&
            semOrigem(outra) &&
            outra.tipo !== mov.tipo &&
            outra.valor === mov.valor &&
            outra.dataMovimentacao === mov.dataMovimentacao &&
            (outra.observacaoResumida ?? '') === (mov.observacaoResumida ?? '')
        )
      : undefined;
    if (par) {
      consumidas.add(par.id);
      const saida = mov.tipo === 'Saida' ? mov : par;
      linhas.push({ ...saida, transferencia: true });
    } else {
      linhas.push(mov);
    }
  }
  return linhas;
}

