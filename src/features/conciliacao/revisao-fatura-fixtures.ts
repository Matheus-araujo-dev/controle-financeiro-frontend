import type { CandidatoConciliacao, ConciliacaoFatura, ContaConciliacao, ItemFaturaConciliacao, PreferenciasFatura } from '../../types/conciliacao-fatura';

/** Dados de exemplo compartilhados pelos testes da revisão de fatura. */
export function itemFatura(id: string, descricaoOriginal: string, valor: number, extra: Partial<ItemFaturaConciliacao> = {}): ItemFaturaConciliacao {
  return {
    id, data: '2026-04-05', descricaoOriginal, valor, numeroParcela: 1, quantidadeParcelas: 1, status: 'Pendente',
    contaPagarVinculadaId: null, valorAnteriorSistema: null, candidatos: [], preferencias: null, rascunho: null, sugestao: null,
    atualizadoEmUtc: '2026-04-06T12:00:00Z', ...extra
  };
}

export function memoriaFatura(extra: Partial<PreferenciasFatura> = {}): PreferenciasFatura {
  return {
    descricao: null, pagadorId: 'pag1', recebedorId: 'rec2', rateios: [{ contaGerencialId: 'cg1', proporcao: 1 }], ehRecorrente: false,
    gerarReembolso: false, reembolsoPagadoresIds: [], pagadoresAdicionaisIds: [], origem: 'memoria', confianca: 0.95, ...extra
  };
}

export function candidato(contaId: string, extra: Partial<CandidatoConciliacao> = {}): CandidatoConciliacao {
  return { contaId, diferenca: 0, pontos: 100, motivo: 'Mesmo valor e data', correspondenciaClara: true, parcelamentoDivergente: false, ...extra };
}

export function contaSistema(id: string, valor: number, extra: Partial<ContaConciliacao> = {}): ContaConciliacao {
  return {
    id, dataCompra: '2026-04-05', descricao: 'Netflix', valor, numeroParcela: 1, quantidadeParcelas: 1, pagadorId: 'pag1', recebedorId: 'rec1',
    formaPagamentoId: 'forma1', regraRecorrenciaId: null, grupoReembolsoId: null, rateios: [{ contaGerencialId: 'cg2', valor }], ...extra
  };
}

/** Sessão com memória (i1), vínculo claro (i2), duas sugestões do mesmo estabelecimento (i3, i4) e um item sem dados (i5). */
export function sessaoFatura(extra: Partial<ConciliacaoFatura> = {}): ConciliacaoFatura {
  const sugestao = (itemId: string) => ({ itemId, descricao: 'Uber', recebedorId: 'rec3', pagadorId: null, contaGerencialId: 'cg3', confianca: 0.82, origem: 'ia' as const });
  return {
    id: 'sess1', faturaId: 'fat1', nomeArquivo: 'nubank-abril.pdf', status: 'EmRevisao', avisoLeitura: null, totalDocumento: 316.3,
    cartaoId: 'card1', pagadorPadraoId: 'pag1', leituraParcial: false, diferencaLeitura: null, leituraParcialAceita: false,
    contasSistema: [contaSistema('conta1', 55.9)],
    itens: [
      itemFatura('i1', 'SUPERMERCADO BOM PRECO', 182.4, { preferencias: memoriaFatura() }),
      itemFatura('i2', 'NETFLIX.COM', 55.9, { candidatos: [candidato('conta1')] }),
      itemFatura('i3', 'UBER *TRIP', 23.5, { sugestao: sugestao('i3') }),
      itemFatura('i4', 'UBER *TRIP', 31.2, { sugestao: sugestao('i4') }),
      itemFatura('i5', 'LOJA DESCONHECIDA 123', 23.3)
    ],
    ...extra
  };
}

export const CONTEXTO_FATURA = { vencimento: '2026-04-20', formaPagamentoId: 'forma1' };
