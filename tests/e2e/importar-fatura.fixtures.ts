import type { Page } from '@playwright/test';

export const FATURA = {
  id: 'fat1', cartaoId: 'card1', cartaoNome: 'Nubank', competencia: '2026-04-01', dataFechamento: '2026-04-13', dataVencimento: '2026-04-20',
  valorTotal: 0, valorPago: 0, quantidadeItens: 0, statusCodigo: 'ABERTA', statusNome: 'Aberta', dataPagamento: null,
  contaBancariaPagamentoId: null, contaBancariaPagamentoNome: null, observacao: null, itens: []
};

const item = (id: string, descricaoOriginal: string, valor: number, extra: Record<string, unknown> = {}) => ({
  id, data: '2026-04-05', descricaoOriginal, valor, numeroParcela: 1, quantidadeParcelas: 1, status: 'Pendente',
  contaPagarVinculadaId: null, valorAnteriorSistema: null, candidatos: [], preferencias: null, rascunho: null, sugestao: null,
  atualizadoEmUtc: '2026-04-06T12:00:00Z', ...extra
});
const memoria = (contaGerencialId: string, recebedorId: string) => ({
  descricao: null, pagadorId: 'pag1', recebedorId, rateios: [{ contaGerencialId, proporcao: 1 }], ehRecorrente: false, gerarReembolso: false,
  reembolsoPagadoresIds: [], pagadoresAdicionaisIds: [], reembolsoFormaPagamentoId: null, reembolsoRateios: [], origem: 'memoria', confianca: 0.95
});

/** Sessão com os casos do dia a dia: memória, sugestão por IA, vínculo claro e um item sem dados. */
export function sessao() {
  return {
    id: 'sess1', faturaId: 'fat1', nomeArquivo: 'nubank-abril.pdf', status: 'EmRevisao', avisoLeitura: null, totalDocumento: 316.3,
    cartaoId: 'card1', pagadorPadraoId: 'pag1', leituraParcial: false, diferencaLeitura: null, leituraParcialAceita: false,
    contasSistema: [{
      id: 'conta1', dataCompra: '2026-04-05', descricao: 'Netflix', valor: 55.9, numeroParcela: 1, quantidadeParcelas: 1, pagadorId: 'pag1',
      recebedorId: 'rec1', formaPagamentoId: 'forma1', regraRecorrenciaId: null, grupoReembolsoId: null, rateios: [{ contaGerencialId: 'cg2', valor: 55.9 }]
    }],
    itens: [
      item('i1', 'SUPERMERCADO BOM PRECO', 182.4, { preferencias: memoria('cg1', 'rec2') }),
      item('i2', 'NETFLIX.COM', 55.9, { candidatos: [{ contaId: 'conta1', diferenca: 0, pontos: 100, motivo: 'Mesmo valor e data', correspondenciaClara: true, parcelamentoDivergente: false }] }),
      item('i3', 'UBER *TRIP', 23.5, { sugestao: { itemId: 'i3', descricao: 'Uber', recebedorId: 'rec3', pagadorId: null, contaGerencialId: 'cg3', confianca: 0.82, origem: 'ia' } }),
      item('i4', 'UBER *TRIP', 31.2, { sugestao: { itemId: 'i4', descricao: 'Uber', recebedorId: 'rec3', pagadorId: null, contaGerencialId: 'cg3', confianca: 0.82, origem: 'ia' } }),
      item('i5', 'LOJA DESCONHECIDA 123', 23.3)
    ]
  };
}

/** Fatura depois do processamento do PDF: vale o total do documento; parte dos itens já foi conferida. */
export const FATURA_COM_DOCUMENTO = { ...FATURA, valorTotal: 4012.35, valorDocumento: 4012.35, valorConferido: 1250.4, quantidadeItens: 3 };

/** Sobrepõe a fatura da lista e do detalhe com o total do documento importado. */
export async function mockFaturaComDocumento(page: Page) {
  await page.route(/\/api\/v1\/faturas(\/fat1)?(\?.*)?$/, async (route) => {
    const detalhe = /\/faturas\/fat1/.test(route.request().url());
    await route.fulfill({
      json: detalhe
        ? FATURA_COM_DOCUMENTO
        : { items: [FATURA_COM_DOCUMENTO], totalItems: 1, page: 1, pageSize: 20, totalPages: 1,
            summary: { totalRegistros: 1, valorTotal: 4012.35, porCartao: [], porCompetencia: [] } }
    });
  });
}

export type EstadoImportacao = { lote?: unknown; rascunhos: number; consultas: number };

export async function mockImportacao(page: Page, estado: EstadoImportacao, atual = sessao()) {
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^.*\/api\/v1/, '');
    const method = request.method();
    let json: unknown = { items: [], totalItems: 0, page: 1, pageSize: 100, totalPages: 0 };
    let status = 200;
    if (path === '/faturas/importacoes' && method === 'POST') {
      status = 202;
      json = importacao('processando', 'fila');
    } else if (path === '/faturas/importacoes/imp1') {
      estado.consultas += 1;
      const etapas = ['leitura', 'deteccao', 'sugestoes'];
      json = estado.consultas <= etapas.length ? importacao('processando', etapas[estado.consultas - 1]) : importacao('concluida', 'concluida');
    } else if (path === '/faturas/fat1/conciliacoes/sess1/revisao' && method === 'POST') {
      estado.lote = request.postDataJSON();
      const pedidos = (estado.lote as { itens: { itemId: string; acao: string }[] }).itens;
      for (const pedido of pedidos) {
        const alvo = atual.itens.find((i) => i.id === pedido.itemId)!;
        alvo.status = pedido.acao === 'ignorar' ? 'Ignorado' : 'Conciliado';
      }
      json = {
        total: pedidos.length, concluidos: pedidos.length, falhas: 0, revisaoConcluida: atual.itens.every((i) => i.status !== 'Pendente'),
        resultados: pedidos.map((p) => ({ itemId: p.itemId, ok: true, erro: null })), sessao: atual
      };
    } else if (path === '/faturas/fat1/conciliacoes/sess1/rascunhos' && method === 'PUT') {
      estado.rascunhos += 1;
      const itens = (request.postDataJSON() as { itens: { itemId: string }[] }).itens;
      json = { resultados: itens.map((i) => ({ itemId: i.itemId, ok: true, atualizadoEmUtc: '2026-04-06T12:05:00Z', erro: null, conflito: false })) };
    } else if (path === '/faturas/fat1/conciliacoes/sess1') json = atual;
    else if (path === '/faturas/fat1/conciliacoes') json = [{ id: 'sess1', nomeArquivo: 'nubank-abril.pdf', status: 'EmRevisao', criadoEmUtc: '2026-04-06T12:00:00Z', totalItens: 5, itensConciliados: 0 }];
    else if (path === '/faturas/fat1') json = FATURA;
    else if (path === '/faturas') json = { items: [FATURA], totalItems: 1, page: 1, pageSize: 20, totalPages: 1, summary: { totalRegistros: 1, valorTotal: 0, porCartao: [], porCompetencia: [] } };
    else if (path === '/pessoas')
      json = { items: [{ id: 'pag1', nome: 'Matheus', ativo: true }, { id: 'rec1', nome: 'Netflix', ativo: true }, { id: 'rec2', nome: 'Supermercado Bom Preço', ativo: true }, { id: 'rec3', nome: 'Uber', ativo: true }], totalItems: 4, page: 1, pageSize: 500, totalPages: 1 };
    else if (path === '/formas-pagamento') json = { items: [{ id: 'forma1', nome: 'Cartão de crédito', tipo: 'CartaoCredito', ativo: true }], totalItems: 1, page: 1, pageSize: 500, totalPages: 1 };
    else if (path === '/contas-gerenciais')
      json = {
        items: [
          { id: 'cg1', codigo: '2.1', descricao: 'Mercado', tipo: 'Despesa', ativo: true, aceitaLancamentos: true },
          { id: 'cg2', codigo: '2.2', descricao: 'Assinaturas', tipo: 'Despesa', ativo: true, aceitaLancamentos: true },
          { id: 'cg3', codigo: '2.3', descricao: 'Transporte', tipo: 'Despesa', ativo: true, aceitaLancamentos: true }
        ], totalItems: 3, page: 1, pageSize: 500, totalPages: 1
      };
    await route.fulfill({ status, json });
  });
}

function importacao(status: string, etapa: string) {
  const concluida = status === 'concluida';
  return {
    id: 'imp1', status, etapa, nomeArquivo: 'nubank-abril.pdf', faturaId: concluida ? 'fat1' : null, conciliacaoId: concluida ? 'sess1' : null,
    cartaoDetectado: etapa === 'fila' || etapa === 'leitura' ? null : { id: 'card1', nome: 'Nubank', bandeira: 'Mastercard', numeroFinal: '4242', pagadorPadraoId: 'pag1' },
    criterioCartao: 'finalDoCartao', vencimentoDetectado: concluida ? '2026-04-20' : null, vencimentoInferido: false, faturaCriada: false,
    sessaoReutilizada: false, statusFatura: 'Aberta', totalItens: concluida ? 5 : 0, leituraParcial: false, diferencaLeitura: null,
    ambiguidade: null, erro: null, avisos: [], criadoEmUtc: '2026-04-06T12:00:00Z', atualizadoEmUtc: '2026-04-06T12:00:05Z'
  };
}

export async function entrar(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Usuário técnico').fill('e2e');
  await page.getByLabel('Nome de exibição').fill('Validação E2E');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/\/dashboard$/);
}


export const PDF = { name: 'nubank-abril.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 fatura de teste') };
