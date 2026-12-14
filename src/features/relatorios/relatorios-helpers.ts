import type { RecorrenciaListItem } from '../../types/financeiro';
import type { PagedFinanceiro } from '../../types/financeiro';
import {
  MAX_REPORT_ROWS,
  origemLabels,
  statusLabels,
  type ReportKey,
  type ReportState
} from './relatorios-config';
import type { ReportWorkbookDefinition } from './report-export';
import { monthRangeIso, todayIso } from '../../shared/date';
import { formatCurrencyBRL } from '../../shared/currency';
import { formatPercent, pluralize } from '../../shared/format';

export type AlertSeverity = 'danger' | 'warning' | 'info';

export type AlertItem = {
  id: string;
  severity: AlertSeverity;
  title: string;
  description: string;
  icon: string;
};

export function buildAlertas(data: ReportState): AlertItem[] {
  const alertas: AlertItem[] = [];

  const contasVencidas = data.resumo?.contasVencidas ?? [];
  if (contasVencidas.length > 0) {
    const total = contasVencidas.reduce((s, i) => s + i.valor, 0);
    alertas.push({
      id: 'contas-vencidas',
      severity: 'danger',
      title: pluralize(contasVencidas.length, 'conta vencida', 'contas vencidas'),
      description: `Total em aberto: ${formatCurrencyBRL(total)}. Regularize para evitar juros e negativação.`,
      icon: 'warning'
    });
  } else if (data.resumo) {
    // Só afirma "em dia" quando o resumo carregou; em falha/carregando não há o que afirmar (UX-W-05).
    alertas.push({
      id: 'sem-contas-vencidas',
      severity: 'info',
      title: 'Nenhuma conta vencida',
      description: 'Todas as contas do período estão em dia.',
      icon: 'check_circle'
    });
  }

  if ((data.resumo?.saldoAtual ?? 0) < 0) {
    alertas.push({
      id: 'saldo-negativo',
      severity: 'danger',
      title: 'Saldo atual negativo',
      description: `Saldo atual de ${formatCurrencyBRL(data.resumo?.saldoAtual ?? 0)}. Revise as movimentações.`,
      icon: 'account_balance_wallet'
    });
  }

  const fluxoDias = data.fluxoCaixa?.itens.filter((i) => i.riscoSaldoNegativo) ?? [];
  if (fluxoDias.length > 0) {
    alertas.push({
      id: 'fluxo-risco',
      severity: 'warning',
      title: `Risco de saldo negativo em ${pluralize(fluxoDias.length, 'dia', 'dias')}`,
      description: `A projeção de fluxo de caixa indica dias com saldo negativo nos próximos ${data.fluxoCaixa?.dias ?? 30} dias. Antecipe receitas ou adie despesas.`,
      icon: 'trending_down'
    });
  }

  const itensComparativo = data.comparativo?.itens ?? [];
  if (itensComparativo.length >= 2) {
    const atual = itensComparativo[itensComparativo.length - 1];
    if (atual.variacaoDespesas !== null && atual.variacaoDespesas > 20) {
      alertas.push({
        id: 'despesa-alta',
        severity: 'warning',
        title: `Despesas ${formatPercent(atual.variacaoDespesas)} acima do mês anterior`,
        description: `Em ${atual.competenciaLabel} as despesas subiram consideravelmente em relação ao período anterior. Verifique os lançamentos.`,
        icon: 'arrow_upward'
      });
    }

    if (atual.variacaoReceitas !== null && atual.variacaoReceitas < -20) {
      alertas.push({
        id: 'receita-queda',
        severity: 'warning',
        title: `Receitas ${formatPercent(Math.abs(atual.variacaoReceitas))} abaixo do mês anterior`,
        description: `As receitas em ${atual.competenciaLabel} caíram em relação ao mês anterior. Monitore o fluxo de entrada.`,
        icon: 'arrow_downward'
      });
    }
  }

  const recorrencias = data.recorrencias?.items ?? [];
  // Comprometimento é saída: só recorrências de contas a pagar ativas (BUG-44).
  const recorrenciasAtivas = recorrencias.filter((r) => r.ativa && !r.encerrada && r.contaOrigemTipo === 'ContaPagar');
  const totalRecorrencias = recorrenciasAtivas.reduce((s, r) => s + r.valorLiquido, 0);
  if (totalRecorrencias > 0) {
    alertas.push({
      id: 'recorrencias-ativas',
      severity: 'info',
      title: pluralize(recorrenciasAtivas.length, 'despesa recorrente ativa', 'despesas recorrentes ativas'),
      description: `Comprometimento mensal automático de ${formatCurrencyBRL(totalRecorrencias)}.`,
      icon: 'sync'
    });
  }

  return alertas.sort((a, b) => {
    const ordem: Record<AlertSeverity, number> = { danger: 0, warning: 1, info: 2 };
    return ordem[a.severity] - ordem[b.severity];
  });
}

export function getCurrentReferenceMonth() {
  return todayIso().slice(0, 7);
}

export function getMonthRange(referenceMonth: string) {
  return monthRangeIso(`${referenceMonth}-01`);
}

export function emptyPaged<T, TSummary = unknown>(summary?: TSummary): PagedFinanceiro<T, TSummary> {
  return {
    items: [],
    page: 1,
    pageSize: MAX_REPORT_ROWS,
    totalItems: 0,
    totalPages: 0,
    summary: summary as TSummary
  };
}

export function daysOverdue(date: string) {
  // Datas puras comparadas em UTC, com "hoje" no fuso de Brasília (R2-FE-25).
  const due = Date.parse(`${date.slice(0, 10)}T00:00:00Z`);
  const today = Date.parse(`${todayIso()}T00:00:00Z`);
  if (Number.isNaN(due)) return 0;
  return Math.max(0, Math.round((today - due) / 86_400_000));
}

export function agingBucket(days: number) {
  if (days <= 7) return 'Até 7 dias';
  if (days <= 15) return '8 a 15 dias';
  if (days <= 30) return '16 a 30 dias';
  return 'Acima de 30 dias';
}

export function getRecorrenciaTipoLabel(tipo: RecorrenciaListItem['contaOrigemTipo']) {
  return tipo === 'ContaPagar' ? 'A pagar' : 'A receber';
}

export function exportarPdf() {
  window.print();
}

export function buildInadimplenciaRows(data: ReportState) {
  const pagar =
    data.contasPagarVencidas?.items.map((item) => ({
      id: item.id,
      tipo: 'A pagar',
      descricao: item.descricao,
      pessoa: item.recebedorNome,
      vencimento: item.dataVencimento,
      valor: item.valorLiquido,
      status: item.statusNome,
      dias: daysOverdue(item.dataVencimento)
    })) ?? [];

  const receber =
    data.contasReceberVencidas?.items.map((item) => ({
      id: item.id,
      tipo: 'A receber',
      descricao: item.descricao,
      pessoa: item.pagadorNome,
      vencimento: item.dataVencimento,
      valor: item.valorLiquido,
      status: item.statusNome,
      dias: daysOverdue(item.dataVencimento)
    })) ?? [];

  return [...pagar, ...receber].sort((a, b) => b.dias - a.dias || a.vencimento.localeCompare(b.vencimento));
}

/**
 * Monta a planilha do relatório ativo. `data` deve trazer as listas já filtradas como na tela
 * e `activeFilters` os filtros aplicados, para a planilha corresponder ao que o usuário vê.
 */
export function formatParcela(numeroParcela: number | undefined, quantidadeParcelas: number) {
  return quantidadeParcelas > 1 ? `${numeroParcela ?? '?'}/${quantidadeParcelas}` : '-';
}

export type LancamentoRow = {
  tipo: 'Pagar' | 'Receber';
  id: string;
  descricao: string;
  parcela: string;
  /** Contraparte: recebedor da conta a pagar, pagador da conta a receber. */
  pessoa: string | null;
  /** Pessoa da casa: pagador da conta a pagar, recebedor da conta a receber. */
  responsavelNome: string | null;
  dataEmissao: string;
  dataVencimento: string;
  dataLiquidacao: string | null;
  formaPagamentoNome: string;
  valorLiquido: number;
  statusNome: string;
  statusCodigo: string;
};

/**
 * Uma linha por conta (cada parcela é uma conta, exibida como "3/10"), para que a soma das
 * linhas e a contagem batam com os totais do servidor; tela e Excel usam a mesma lista.
 */
export function buildLancamentosRows(data: ReportState): LancamentoRow[] {
  const pagar: LancamentoRow[] = (data.contasPagarLancamentos?.items ?? []).map((p) => ({
    tipo: 'Pagar',
    id: p.id,
    descricao: p.descricao,
    parcela: formatParcela(p.numeroParcela, p.quantidadeParcelas),
    pessoa: p.recebedorNome ?? null,
    responsavelNome: p.pagadorNome ?? null,
    dataEmissao: p.dataEmissao,
    dataVencimento: p.dataVencimento,
    dataLiquidacao: p.dataLiquidacao ?? null,
    formaPagamentoNome: p.formaPagamentoNome,
    valorLiquido: p.valorLiquido,
    statusNome: p.statusNome,
    statusCodigo: p.statusCodigo
  }));
  const receber: LancamentoRow[] = (data.contasReceberLancamentos?.items ?? []).map((r) => ({
    tipo: 'Receber',
    id: r.id,
    descricao: r.descricao,
    parcela: formatParcela(r.numeroParcela, r.quantidadeParcelas),
    pessoa: r.pagadorNome ?? null,
    responsavelNome: r.recebedorNome ?? null,
    dataEmissao: r.dataEmissao,
    dataVencimento: r.dataVencimento,
    dataLiquidacao: r.dataLiquidacao ?? null,
    formaPagamentoNome: r.formaPagamentoNome,
    valorLiquido: r.valorLiquido,
    statusNome: r.statusNome,
    statusCodigo: r.statusCodigo
  }));
  return [...pagar, ...receber].sort((a, b) => {
    const resp = (a.responsavelNome ?? '').localeCompare(b.responsavelNome ?? '');
    if (resp !== 0) return resp;
    const emissao = b.dataEmissao.localeCompare(a.dataEmissao);
    if (emissao !== 0) return emissao;
    return a.dataVencimento.localeCompare(b.dataVencimento);
  });
}

/** Rótulos das opções marcadas em um filtro, para registrar na planilha. */
export function selectedLabels(values: string[], options: Array<{ value: string; label: string }>) {
  return values.map((value) => options.find((option) => option.value === value)?.label ?? value).join(', ');
}

export function buildExportDefinition(
  activeReport: ReportKey,
  referenceMonth: string,
  data: ReportState,
  activeFilters: Array<[string, string]> = []
): ReportWorkbookDefinition {
  // O comparativo consulta os últimos N meses a partir de hoje: o mês de referência não se aplica.
  const filters: Array<[string, string]> = activeReport === 'comparativo'
    ? activeFilters
    : [['Mês de referência', referenceMonth], ...activeFilters];

  if (activeReport === 'responsaveis') {
    return {
      title: 'Relatório por responsáveis',
      filename: `relatorio-responsaveis-${referenceMonth}`,
      sheets: [
        {
          name: 'Responsáveis',
          title: 'Relatório por responsáveis',
          filters,
          rows:
            data.responsaveis?.itens.map((item) => ({
              Responsável: item.responsavelNome,
              Despesas: item.totalDespesas,
              'Despesas cartão': item.totalDespesasCartao,
              Receitas: item.totalReceitas,
              Saldo: item.saldoLiquido,
              Lançamentos: item.quantidadeLancamentos
            })) ?? []
        }
      ]
    };
  }

  if (activeReport === 'contas-gerenciais') {
    return {
      title: 'Relatório por contas gerenciais',
      filename: `relatorio-contas-gerenciais-${referenceMonth}`,
      sheets: [
        {
          name: 'Contas gerenciais',
          title: 'Relatório por contas gerenciais',
          filters,
          rows:
            data.contasGerenciais?.itens.map((item) => ({
              Código: item.codigo ?? '',
              Descrição: item.descricao,
              Tipo: item.tipo,
              Valor: item.valorTotal,
              Lançamentos: item.quantidadeLancamentos,
              'Última movimentação': item.ultimaDataLancamento
            })) ?? []
        }
      ]
    };
  }

  if (activeReport === 'fluxo-caixa') {
    return {
      title: 'Relatório de fluxo de caixa',
      filename: `relatorio-fluxo-caixa-${referenceMonth}`,
      sheets: [
        {
          name: 'Fluxo de caixa',
          title: 'Relatório de fluxo de caixa',
          filters,
          rows:
            data.fluxoCaixa?.itens.map((item) => ({
              Data: item.data,
              'Saldo inicial': item.saldoInicial,
              Entradas: item.entradasPrevistas,
              Saídas: item.saidasPrevistas,
              'Saldo final': item.saldoFinalPrevisto,
              Risco: item.riscoSaldoNegativo ? 'Saldo negativo' : 'Normal'
            })) ?? []
        }
      ]
    };
  }

  if (activeReport === 'previsoes') {
    return {
      title: 'Relatório de previsões',
      filename: `relatorio-previsoes-${referenceMonth}`,
      sheets: [
        {
          name: 'Previsões',
          title: 'Relatório de previsões',
          filters,
          rows:
            data.previsoes?.itens.map((item) => ({
              Data: item.data,
              Origem: origemLabels[item.origem],
              Status: statusLabels[item.status],
              Tipo: item.tipoMovimentacao,
              Itens: item.quantidadeItens,
              Valor: item.valorTotal
            })) ?? []
        }
      ]
    };
  }

  if (activeReport === 'inadimplencia') {
    return {
      title: 'Relatório de inadimplência',
      filename: `relatorio-inadimplencia-${referenceMonth}`,
      sheets: [
        {
          name: 'Inadimplência',
          title: 'Relatório de inadimplência',
          filters,
          rows: buildInadimplenciaRows(data).map((item) => ({
            Tipo: item.tipo,
            Descrição: item.descricao,
            Pessoa: item.pessoa,
            Vencimento: item.vencimento,
            'Dias em atraso': item.dias,
            Faixa: agingBucket(item.dias),
            Status: item.status,
            Valor: item.valor
          }))
        }
      ]
    };
  }

  if (activeReport === 'faturas') {
    return {
      title: 'Relatório de faturas',
      filename: `relatorio-faturas-${referenceMonth}`,
      sheets: [
        {
          name: 'Faturas',
          title: 'Relatório de faturas',
          filters,
          rows:
            data.faturas?.items.map((item) => ({
              Cartão: item.cartaoNome,
              Competência: item.competencia,
              Fechamento: item.dataFechamento,
              Vencimento: item.dataVencimento,
              Status: item.statusNome,
              Itens: item.quantidadeItens,
              Valor: item.valorTotal
            })) ?? []
        }
      ]
    };
  }

  if (activeReport === 'recorrencias') {
    return {
      title: 'Relatório de recorrências',
      filename: `relatorio-recorrencias-${referenceMonth}`,
      sheets: [
        {
          name: 'Recorrências',
          title: 'Relatório de recorrências',
          filters,
          rows:
            data.recorrencias?.items.map((item) => ({
              Tipo: getRecorrenciaTipoLabel(item.contaOrigemTipo),
              Descrição: item.descricao,
              Pessoa: item.pessoaNome,
              Responsável: item.pessoaSecundariaNome ?? '-',
              Valor: item.valorLiquido,
              Início: item.dataInicio,
              Fim: item.dataFim ?? '',
              Dia: item.diaOrdemMensal,
              Ativa: item.ativa ? 'Sim' : 'Não'
            })) ?? []
        }
      ]
    };
  }

  if (activeReport === 'compras') {
    return {
      title: 'Relatório de compras planejadas',
      filename: `relatorio-compras-planejadas-${referenceMonth}`,
      sheets: [
        {
          name: 'Compras planejadas',
          title: 'Relatório de compras planejadas',
          filters,
          rows:
            data.compras?.items.map((item) => ({
              Título: item.titulo,
              Responsável: item.pagadorNome,
              'Conta gerencial': item.contaGerencialDescricao,
              Prioridade: item.prioridade,
              Status: item.status,
              'Data desejada': item.dataDesejada ?? '',
              Parcelável: item.parcelavel ? 'Sim' : 'Não',
              Parcelas: item.quantidadeParcelasDesejada ?? '',
              Valor: item.valorEstimado,
              Link: item.link ?? ''
            })) ?? []
        }
      ]
    };
  }

  if (activeReport === 'comparativo') {
    return {
      title: 'Relatório comparativo mensal',
      filename: `relatorio-comparativo-mensal-${referenceMonth}`,
      sheets: [
        {
          name: 'Comparativo',
          title: 'Relatório comparativo mensal',
          filters,
          rows:
            data.comparativo?.itens.map((item) => ({
              Mês: item.competenciaLabel,
              Receitas: item.receitas,
              Despesas: item.despesas,
              Saldo: item.saldo,
              'Var. Receitas (%)': item.variacaoReceitas ?? '',
              'Var. Despesas (%)': item.variacaoDespesas ?? ''
            })) ?? []
        }
      ]
    };
  }

  if (activeReport === 'dre') {
    const receitas = data.contasGerenciais?.itens.filter((i) => i.tipo === 'Receita') ?? [];
    const despesas = data.contasGerenciais?.itens.filter((i) => i.tipo === 'Despesa') ?? [];
    return {
      title: 'DRE Doméstica',
      filename: `relatorio-dre-${referenceMonth}`,
      sheets: [
        {
          name: 'DRE',
          title: 'DRE Doméstica',
          filters,
          rows: [
            { Categoria: 'RECEITAS', Conta: '', Valor: '' },
            ...receitas.map((i) => ({ Categoria: '', Conta: i.descricao, Valor: i.valorTotal })),
            { Categoria: 'Total Receitas', Conta: '', Valor: data.contasGerenciais?.totalReceitas ?? 0 },
            { Categoria: '', Conta: '', Valor: '' },
            { Categoria: 'DESPESAS', Conta: '', Valor: '' },
            ...despesas.map((i) => ({ Categoria: '', Conta: i.descricao, Valor: i.valorTotal })),
            { Categoria: 'Total Despesas', Conta: '', Valor: data.contasGerenciais?.totalDespesas ?? 0 },
            { Categoria: '', Conta: '', Valor: '' },
            { Categoria: 'RESULTADO', Conta: '', Valor: data.contasGerenciais?.saldo ?? 0 }
          ]
        }
      ]
    };
  }

  if (activeReport === 'cartoes') {
    return {
      title: 'Relatório de cartões',
      filename: `relatorio-cartoes-${referenceMonth}`,
      sheets: [
        {
          name: 'Cartões',
          title: 'Relatório de cartões',
          filters,
          rows:
            (data.cartoes ?? []).map((c) => ({
              Nome: c.nome,
              Bandeira: c.bandeira,
              'Número final': c.numeroFinal,
              'Limite efetivo': c.limiteEfetivo ?? '',
              'Comprometido': c.limiteComprometido,
              'Disponível': c.limiteDisponivel ?? '',
              Ativo: c.ativo ? 'Sim' : 'Não'
            }))
        }
      ]
    };
  }

  if (activeReport === 'lancamentos') {
    return {
      title: 'Relatório de lançamentos',
      filename: `relatorio-lancamentos-${referenceMonth}`,
      sheets: [
        {
          name: 'Lançamentos',
          title: 'Relatório de lançamentos',
          filters,
          rows: buildLancamentosRows(data).map((item) => ({
            Tipo: item.tipo,
            Descrição: item.descricao,
            Parcela: item.parcela,
            Pessoa: item.pessoa ?? '-',
            Responsável: item.responsavelNome ?? '-',
            Emissão: item.dataEmissao,
            Vencimento: item.dataVencimento,
            Liquidação: item.dataLiquidacao ?? '-',
            Forma: item.formaPagamentoNome,
            Valor: item.valorLiquido,
            Status: item.statusNome
          }))
        }
      ]
    };
  }

  if (activeReport === 'analises') {
    const despesas = (data.contasGerenciais?.itens ?? [])
      .filter((i) => i.tipo === 'Despesa')
      .sort((a, b) => b.valorTotal - a.valorTotal);
    const totalDespesas = data.contasGerenciais?.totalDespesas ?? 0;
    return {
      title: 'Análise de gastos',
      filename: `relatorio-analises-${referenceMonth}`,
      sheets: [
        {
          name: 'Análises',
          title: 'Despesas por categoria',
          filters,
          rows: [
            ...despesas.map((item) => ({
              Categoria: item.descricao,
              Valor: item.valorTotal,
              'Participação (%)': totalDespesas ? Number(((item.valorTotal / totalDespesas) * 100).toFixed(1)) : 0
            })),
            { Categoria: 'Total receitas', Valor: data.contasGerenciais?.totalReceitas ?? 0, 'Participação (%)': '' },
            { Categoria: 'Total despesas', Valor: totalDespesas, 'Participação (%)': '' },
            { Categoria: 'Resultado', Valor: data.contasGerenciais?.saldo ?? 0, 'Participação (%)': '' }
          ]
        }
      ]
    };
  }

  if (activeReport === 'alertas') {
    return {
      title: 'Alertas inteligentes',
      filename: `relatorio-alertas-${referenceMonth}`,
      sheets: [
        {
          name: 'Alertas',
          title: 'Alertas inteligentes',
          filters,
          rows: buildAlertas(data).map((alerta) => ({
            Severidade: alerta.severity === 'danger' ? 'Crítico' : alerta.severity === 'warning' ? 'Atenção' : 'Info',
            Título: alerta.title,
            Descrição: alerta.description
          }))
        }
      ]
    };
  }

  return {
    title: 'Relatório financeiro geral',
    filename: `relatorio-geral-${referenceMonth}`,
    sheets: [
      {
        name: 'Contas vencidas',
        title: 'Relatório financeiro geral',
        filters,
        rows:
          data.resumo?.contasVencidas.map((item) => ({
            Descrição: item.descricao,
            Pessoa: item.pessoaNome,
            Vencimento: item.dataVencimento,
            Status: item.statusNome,
            Valor: item.valor
          })) ?? []
      },
      {
        name: 'Movimentações recentes',
        title: 'Movimentações recentes',
        filters,
        rows:
          data.resumo?.movimentacoesRecentes.map((item) => ({
            Data: item.dataMovimentacao,
            Tipo: item.tipo,
            Natureza: item.natureza,
            Observação: item.observacaoResumida ?? '',
            Valor: item.valor
          })) ?? []
      }
    ]
  };
}
