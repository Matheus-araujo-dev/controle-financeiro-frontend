import type { ImportacaoWhatsappDetalhe, ItemImportadoWhatsapp } from '../../types/importacoes-whatsapp';

/** Item de importação "Sugerido" de compra em cartão, sem predição; sobrescreva só o que importa ao teste. */
export function makeItem(overrides: Partial<ItemImportadoWhatsapp> = {}): ItemImportadoWhatsapp {
  return {
    id: 'item1',
    importacaoWhatsappId: 'iw1',
    tipoSugestaoCodigo: 'COMPRA_CARTAO',
    tipoSugestaoNome: 'Compra em cartão',
    payloadSugeridoJson: '{"descricao":"Compra","valor":10,"dataIdentificada":"2026-04-05","tipoMovimentacaoSugerido":"Saida"}',
    statusCodigo: 'SUGERIDO',
    statusNome: 'Sugerido',
    descricaoAjustada: null,
    marcarComoRecorrente: false,
    contaGerencialId: null,
    contaGerencialDescricao: null,
    pagadorId: null,
    pagadorNome: null,
    contaReceberId: null,
    statusPrevisaoCodigo: null,
    statusPrevisaoNome: null,
    observacao: null,
    confirmadoEmUtc: null,
    rejeitadoEmUtc: null,
    predicao: null,
    ...overrides
  };
}

/** Importação de PDF "Pendente revisão"; sobrescreva só o que importa ao teste. */
export function makeImportacao(overrides: Partial<ImportacaoWhatsappDetalhe> = {}): ImportacaoWhatsappDetalhe {
  return {
    id: 'iw1',
    tipoOrigemCodigo: 'PDF',
    tipoOrigemNome: 'PDF',
    remetente: 'remetente-teste',
    textoBruto: null,
    nomeArquivo: 'fatura.pdf',
    caminhoArquivo: 'importacoes/fatura.pdf',
    mimeType: 'application/pdf',
    statusCodigo: 'PENDENTE_REVISAO',
    statusNome: 'Pendente revisão',
    confiancaExtracao: 0.9,
    mensagemErro: null,
    recebidoEmUtc: '2026-04-09T12:00:00Z',
    processadoEmUtc: '2026-04-09T12:01:00Z',
    confirmadoEmUtc: null,
    rejeitadoEmUtc: null,
    itens: [],
    ...overrides
  };
}

export function emptyPage(pageSize = 200) {
  return { items: [], page: 1, pageSize, totalItems: 0, totalPages: 0 };
}
