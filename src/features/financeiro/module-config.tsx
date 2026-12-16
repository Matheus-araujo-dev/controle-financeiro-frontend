import type { SummaryCardItem } from '../../components/data/ListSummaryCards';
import { cadastrosApi } from '../../services/http/cadastros-api';
import { financeiroApi } from '../../services/http/financeiro-api';
import { comprasPlanejadasApi } from '../../services/http/compras-planejadas-api';
import { checkContaPagarDuplicate, checkContaReceberDuplicate, type DuplicateItemSummary } from './financial-rules';
import { formatCurrencyBRL, roundCurrency, toCentavos } from '../../shared/currency';
import { pluralize } from '../../shared/format';
import { toMonthInputValue, todayIso } from '../../shared/date';
import { mapContaGerencialHierarchyData } from '../../shared/conta-gerencial';
import type { ComboBoxOption } from '../../components/forms/ComboBox';
import type { ContaGerencialTipo } from '../../types/cadastros';
import type {
  AlterarCategoriaPayload,
  ContaPagarDetalhe,
  ContaPagarFilters,
  ContaPagarPayload,
  ContaPagarResumo,
  ContaFinanceiraListSummary,
  ContaReceberDetalhe,
  ContaReceberFilters,
  ContaReceberPayload,
  ContaReceberResumo,
  LiquidacaoPayload,
  LiquidacaoLotePayload,
  LiquidacaoLoteResultado,
  RecorrenciaPayload,
  StatusContaCodigo,
  CancelarContaPagarPayload,
  ParticipanteConta
} from '../../types/financeiro';
import { buildDivisaoPayload, buildParticipantesPayload, type ModoDivisaoEscolha } from '../../shared/modo-divisao';

export type StatusCodigoConta = StatusContaCodigo;

export type FinanceiroResumo = {
  totalRegistros: number;
  valorTotal: number;
  totalPendente?: number;
  totalVencido?: number;
  totalVencendoHoje?: number;
  totalLiquidado?: number;
};

export type SelectOption = {
  label: string;
  value: string;
  contaGerencialDespesaId?: string | null;
  contaGerencialReceitaId?: string | null;
  /** Pessoa avulsa: só aparece na busca do combo, marcada como avulsa. */
  avulsa?: boolean;
};

export type FormaPagamentoOption = SelectOption & {
  ehCartao: boolean;
  baixarAutomaticamente: boolean;
};

export type RateioOption = ComboBoxOption & { responsavelPadraoId?: string | null };

export type FinanceiroRateioFormValue = {
  contaGerencialId: string;
  valor: number;
};

export type FinanceiroFormValues = {
  origemCompraPlanejadaId: string;
  numeroDocumento: string;
  pessoaId: string;
  responsavelId: string;
  dataEmissao: string;
  dataVencimento: string;
  formaPagamentoId: string;
  cartaoId: string;
  contaBancariaId: string;
  dataLiquidacao: string;
  dataCompra: string;
  valorOriginal: number;
  valorDesconto: number;
  valorJuros: number;
  valorMulta: number;
  quantidadeParcelas: number;
  descricao: string;
  observacao: string;
  rateios: FinanceiroRateioFormValue[];
  ehRecorrente: boolean;
  recorrenciaTipoPeriodicidade: 'Mensal';
  recorrenciaTipoDia: 'DiaFixo' | 'DiaUtil';
  recorrenciaDiaOrdemMensal: number;
  recorrenciaDataInicio: string;
  recorrenciaDataFim: string;
  recorrenciaPermiteEdicaoOcorrenciaIndividual: boolean;
  recorrenciaObservacao: string;
  responsaveisAdicionaisIds: string[];
  responsaveisValores: number[];
  /** Obrigatório com 2+ responsáveis: uma conta por pessoa ou conta única. */
  modoDivisao?: ModoDivisaoEscolha;
  /** Só conta a pagar: Pix copia e cola, chave Pix ou linha digitável. */
  codigoPagamento?: string;
};

export type MeioPagamento = {
  contaBancariaId: string;
  formaPagamentoId: string;
  valor: number;
};

export type FinanceiroLiquidacaoFormValues = {
  valorLiquidacao: number;
  dataLiquidacao: string;
  contaBancariaId: string;
  formaPagamentoId: string;
  atualizarValorConta: boolean;
  atualizarRecorrencia: boolean;
  cancelarValorRestante: boolean;
  meiosPagamento?: MeioPagamento[];
};

export type FinanceiroModuleConfig<TSummary extends object, TDetail, TFilters> = {
  key: string;
  /** Discriminante do eixo pagar/receber (CC-01): use-o em vez de comparar `key`/`routeBase`. */
  tipo: 'pagar' | 'receber';
  title: string;
  singularTitle: string;
  routeBase: string;
  /** Rótulo da pessoa nas listagens, filtros e exportações. */
  personLabel: string;
  /** Rótulo do campo principal de pessoa no formulário (padrão: `personLabel`). */
  formPersonLabel?: string;
  personRole: 'pagador' | 'recebedor';
  defaultFilters: TFilters;
  defaultValues: FinanceiroFormValues;
  list(filters: TFilters): Promise<{
    items: TSummary[];
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
    summary?: unknown;
  }>;
  detail(id: string): Promise<TDetail>;
  create(values: FinanceiroFormValues, opts?: { forcarProximaFatura?: boolean }): Promise<TDetail>;
  update(id: string, values: FinanceiroFormValues, opts?: { forcarProximaFatura?: boolean; propagarParaVinculada?: boolean }): Promise<TDetail>;
  alterarFuturas?(id: string, values: FinanceiroFormValues, opts?: { forcarProximaFatura?: boolean }): Promise<TDetail>;
  /** Prévia do alcance de "esta e as futuras" (backend): o mesmo resumo que o MCP mostra. */
  previaAlterarFuturas?(id: string): Promise<{ resumo: string }>;
  /** Só a categoria (rateio): conta liquidada, item de fatura fechada/paga ou mês fechado, sem estorno. */
  alterarCategoria?(id: string, values: FinanceiroFormValues): Promise<TDetail>;
  liquidar?(id: string, values: FinanceiroLiquidacaoFormValues): Promise<TDetail>;
  /** Liquida várias contas pelo saldo em aberto; o resultado vem por conta (S3). */
  liquidarLote?(payload: LiquidacaoLotePayload): Promise<LiquidacaoLoteResultado>;
  estornar?(id: string): Promise<TDetail>;
  cancelar?(id: string, options?: CancelarContaPagarPayload): Promise<TDetail>;
  removerDaFatura?(id: string): Promise<void>;
  toFormValues(detail: TDetail): FinanceiroFormValues;
  loadPessoaOptions(): Promise<SelectOption[]>;
  loadResponsavelOptions(): Promise<SelectOption[]>;
  loadFormaPagamentoOptions(): Promise<FormaPagamentoOption[]>;
  loadContaBancariaOptions(): Promise<SelectOption[]>;
  loadCartaoOptions(): Promise<SelectOption[]>;
  loadRateioOptions(): Promise<RateioOption[]>;
  resolveCreateDefaults?(searchParams: URLSearchParams): Promise<Partial<FinanceiroFormValues> | null>;
  buildSummaryItems?(summary: FinanceiroResumo): SummaryCardItem[];
  checkDuplicate?(descricao: string, dataVencimento: string, pessoaId?: string, valor?: number): Promise<DuplicateItemSummary[] | null>;
};

/**
 * Configuração de qualquer um dos dois módulos. As funções do tipo usam sintaxe de método
 * (bivariante), então as configs concretas de pagar e de receber são atribuíveis a ela sem `any`.
 */
export type AnyFinanceiroModuleConfig = FinanceiroModuleConfig<
  ContaPagarResumo | ContaReceberResumo,
  ContaPagarDetalhe | ContaReceberDetalhe,
  ContaPagarFilters | ContaReceberFilters
>;

const defaultValues: FinanceiroFormValues = {
  origemCompraPlanejadaId: '',
  numeroDocumento: '',
  pessoaId: '',
  responsavelId: '',
  dataEmissao: '',
  dataVencimento: '',
  formaPagamentoId: '',
  cartaoId: '',
  contaBancariaId: '',
  dataLiquidacao: '',
  dataCompra: '',
  valorOriginal: 0,
  valorDesconto: 0,
  valorJuros: 0,
  valorMulta: 0,
  quantidadeParcelas: 1,
  descricao: '',
  observacao: '',
  rateios: [{ contaGerencialId: '', valor: 0 }],
  ehRecorrente: false,
  recorrenciaTipoPeriodicidade: 'Mensal',
  recorrenciaTipoDia: 'DiaFixo',
  recorrenciaDiaOrdemMensal: 1,
  recorrenciaDataInicio: '',
  recorrenciaDataFim: '',
  recorrenciaPermiteEdicaoOcorrenciaIndividual: true,
  recorrenciaObservacao: '',
  responsaveisAdicionaisIds: [],
  responsaveisValores: [],
  modoDivisao: '',
  codigoPagamento: ''
};

/**
 * UX-W-14: faixa compacta com 3 KPIs. "Registros filtrados" vira legenda do pendente e o
 * "Valor total filtrado" (pendente + liquidado) saiu por repetir os outros dois.
 */
function buildContaFinanceiraSummaryItems(summary: FinanceiroResumo): SummaryCardItem[] {
  const registros = summary.totalRegistros ?? 0;
  return [
    {
      key: 'total-pendente',
      label: 'Pendente',
      value: formatCurrencyBRL(summary.totalPendente ?? 0),
      caption: `${pluralize(registros, 'registro', 'registros')} no filtro`,
      tone: (summary.totalPendente ?? 0) > 0 ? 'danger' : 'neutral'
    },
    {
      key: 'total-hoje',
      label: 'Vence hoje',
      value: formatCurrencyBRL(summary.totalVencendoHoje ?? 0),
      tone: (summary.totalVencendoHoje ?? 0) > 0 ? 'warning' : 'neutral'
    },
    {
      key: 'total-liquidado',
      label: 'Liquidado',
      value: formatCurrencyBRL(summary.totalLiquidado ?? 0),
      tone: 'success'
    }
  ];
}

function normalizeNullableId(value: string) {
  return value.trim() === '' ? null : value;
}

function normalizeNullableText(value: string) {
  return value.trim() === '' ? null : value.trim();
}

function resolveRecorrenciaDateForMonth(values: FinanceiroFormValues, monthReference: string) {
  const match = /^(\d{4})-(\d{2})$/.exec(monthReference.trim());

  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);

  if (!year || !month) {
    return null;
  }

  if (values.recorrenciaTipoDia === 'DiaUtil') {
    return `${match[1]}-${match[2]}-01`;
  }

  const lastDay = new Date(year, month, 0).getDate();
  const day = String(Math.min(values.recorrenciaDiaOrdemMensal, lastDay)).padStart(2, '0');
  return `${match[1]}-${match[2]}-${day}`;
}

function buildRecorrenciaPayload(values: FinanceiroFormValues): RecorrenciaPayload | null {
  if (!values.ehRecorrente) {
    return null;
  }

  return {
    tipoPeriodicidade: values.recorrenciaTipoPeriodicidade,
    tipoDia: values.recorrenciaTipoDia,
    diaOrdemMensal: values.recorrenciaDiaOrdemMensal,
    dataInicio: values.recorrenciaDataInicio.trim() === '' ? null : resolveRecorrenciaDateForMonth(values, values.recorrenciaDataInicio),
    dataFim: values.recorrenciaDataFim.trim() === '' ? null : resolveRecorrenciaDateForMonth(values, values.recorrenciaDataFim),
    permiteEdicaoOcorrenciaIndividual: values.recorrenciaPermiteEdicaoOcorrenciaIndividual,
    observacao: normalizeNullableText(values.recorrenciaObservacao)
  };
}

/**
 * Monta o payload de liquidação. `meiosPagamento` só é enviado quando o usuário divide em 2+ meios;
 * com um único meio o backend mantém o contrato antigo (uma movimentação na conta do topo).
 * Regras do backend espelhadas aqui: valores com 2 casas, soma igual a `valorLiquidacao`, conta do
 * topo presente na lista e `formaPagamentoId` vazio omitido (string vazia não desserializa como uuid).
 */
export function buildLiquidacaoPayload(values: FinanceiroLiquidacaoFormValues): LiquidacaoPayload {
  const payload: LiquidacaoPayload = {
    valorLiquidacao: values.valorLiquidacao,
    dataLiquidacao: values.dataLiquidacao,
    contaBancariaId: values.contaBancariaId,
    ...(values.formaPagamentoId ? { formaPagamentoId: values.formaPagamentoId } : {}),
    atualizarValorConta: values.atualizarValorConta,
    atualizarRecorrencia: values.atualizarRecorrencia,
    cancelarValorRestante: values.cancelarValorRestante
  };

  const meios = values.meiosPagamento ?? [];
  if (meios.length < 2) {
    return payload;
  }

  if (meios.some((meio) => !meio.contaBancariaId || !(toCentavos(meio.valor) > 0))) {
    throw new Error('Informe a conta bancária e um valor maior que zero em cada meio de pagamento.');
  }

  const somaCentavos = meios.reduce((soma, meio) => soma + toCentavos(meio.valor), 0);
  if (somaCentavos !== toCentavos(values.valorLiquidacao)) {
    throw new Error(
      `A soma dos meios de pagamento (${formatCurrencyBRL(somaCentavos / 100)}) deve ser igual ao valor da liquidação (${formatCurrencyBRL(values.valorLiquidacao)}).`
    );
  }

  return {
    ...payload,
    valorLiquidacao: somaCentavos / 100,
    contaBancariaId: meios[0].contaBancariaId,
    meiosPagamento: meios.map((meio) => ({
      contaBancariaId: meio.contaBancariaId,
      valor: roundCurrency(meio.valor),
      ...(meio.formaPagamentoId ? { formaPagamentoId: meio.formaPagamentoId } : {})
    }))
  };
}

export function calculateValorLiquido(values: Pick<FinanceiroFormValues, 'valorOriginal' | 'valorDesconto' | 'valorJuros' | 'valorMulta'>) {
  return roundCurrency(values.valorOriginal - values.valorDesconto + values.valorJuros + values.valorMulta);
}

export function resolveFormaPagamentoBehavior(formaPagamentoId: string, options: FormaPagamentoOption[]) {
  const option = options.find((item) => item.value === formaPagamentoId);
  return {
    ehCartao: option?.ehCartao ?? false,
    baixarAutomaticamente: option?.baixarAutomaticamente ?? false
  };
}

export function resolveStatusTone(statusCodigo: StatusContaCodigo) {
  if (statusCodigo === 'LIQUIDADA') return 'positive';
  if (statusCodigo === 'CANCELADA') return 'neutral';
  if (statusCodigo === 'EM_FATURA') return 'neutral';
  if (statusCodigo === 'FUTURO') return 'neutral';
  if (statusCodigo === 'VENCIDA') return 'negative';
  return 'warning';
}

async function loadRecebedorOptions() {
  const response = await cadastrosApi.pessoas.listar({
    page: 1,
    pageSize: 500,
    search: '',
    ativo: true,
    ehRecebedor: true
  });

  return response.items.map((item) => ({
    label: item.nome,
    value: item.id,
    avulsa: item.status === 'Avulsa',
    contaGerencialDespesaId: item.contaGerencialDespesaId,
    contaGerencialReceitaId: item.contaGerencialReceitaId
  }));
}

async function loadResponsavelOptions() {
  const response = await cadastrosApi.pessoas.listar({
    page: 1,
    pageSize: 500,
    search: '',
    ativo: true,
    ehPagador: true
  });

  return response.items.map((item) => ({ label: item.nome, value: item.id, avulsa: item.status === 'Avulsa' }));
}

async function loadFormaPagamentoOptions() {
  const response = await cadastrosApi.formasPagamento.listar({
    page: 1,
    pageSize: 500,
    search: '',
    ativo: true
  });

  return response.items.map((item) => ({
    label: item.nome,
    value: item.id,
    ehCartao: item.ehCartao,
    baixarAutomaticamente: item.baixarAutomaticamente
  }));
}

async function loadContaBancariaOptions() {
  const response = await cadastrosApi.contasBancarias.listar({
    page: 1,
    pageSize: 500,
    search: '',
    ativo: true
  });

  return response.items.map((item) => ({
    label: `${item.nome} - ${item.banco}`,
    value: item.id
  }));
}

async function loadCartaoOptions() {
  const response = await cadastrosApi.cartoes.listar({
    page: 1,
    pageSize: 500,
    search: '',
    ativo: true
  });

  return response.items.map((item) => ({
    label: `${item.nome} - final ${item.numeroFinal}`,
    value: item.id
  }));
}

async function loadRateioOptions(tipo: ContaGerencialTipo): Promise<RateioOption[]> {
  const response = await cadastrosApi.contasGerenciais.listar({
    page: 1,
    pageSize: 500,
    search: '',
    tipo,
    ativo: true
  });

  const responsavelMap = new Map(response.items.map((i) => [i.id, i.membroPadraoId ?? null]));

  return mapContaGerencialHierarchyData(response.items).map(({ value, main, chain, nome, codigo }) => ({
    value,
    displayText: nome,
      displayHint: codigo,
    responsavelPadraoId: responsavelMap.get(value) ?? null,
    label: chain ? (
      <>
        {main}{' '}
        <span className="text-on-surface-variant/50 text-xs font-normal">{chain}</span>
      </>
    ) : main
  }));
}

/** Só o rateio: com uma linha, ela fecha o valor líquido (como na edição comum). */
export function buildAlterarCategoriaPayload(values: FinanceiroFormValues): AlterarCategoriaPayload {
  const liquido = calculateValorLiquido(values);
  return {
    rateios: values.rateios.map((item) => ({
      contaGerencialId: item.contaGerencialId,
      valor: values.rateios.length === 1 ? liquido : item.valor
    }))
  };
}

function buildContaPagarPayload(values: FinanceiroFormValues, opts?: PayloadOpts & { forcarProximaFatura?: boolean }): ContaPagarPayload {
  return {
    origemCompraPlanejadaId: normalizeNullableId(values.origemCompraPlanejadaId),
    numeroDocumento: normalizeNullableText(values.numeroDocumento),
    dataEmissao: values.dataEmissao || todayIso(),
    pagadorId: values.responsavelId,
    recebedorId: values.pessoaId,
    dataVencimento: values.dataVencimento,
    formaPagamentoId: values.formaPagamentoId,
    cartaoId: normalizeNullableId(values.cartaoId),
    contaBancariaId: normalizeNullableId(values.contaBancariaId),
    dataLiquidacao: normalizeNullableText(values.dataLiquidacao),
    dataCompra: normalizeNullableText(values.dataCompra),
    valorOriginal: values.valorOriginal,
    valorDesconto: values.valorDesconto,
    valorJuros: values.valorJuros,
    valorMulta: values.valorMulta,
    quantidadeParcelas: values.quantidadeParcelas,
    descricao: values.descricao.trim(),
    observacao: normalizeNullableText(values.observacao),
    rateios: values.rateios.map((item) => ({
      contaGerencialId: item.contaGerencialId,
      valor: item.valor
    })),
    recorrencia: buildRecorrenciaPayload(values),
    forcarProximaFatura: opts?.forcarProximaFatura,
    ...(opts?.propagarParaVinculada ? { propagarParaVinculada: true } : {}),
    ...buildPagadoresPayload(values, opts),
    ...buildCodigoPagamentoPayload(values.codigoPagamento, opts?.atualizacao)
  };
}

/** Criação: vazio não envia. Atualização: vazio envia "" (remove o código); campo ausente mantém. */
function buildCodigoPagamentoPayload(codigo: string | undefined, atualizacao?: boolean) {
  if (codigo === undefined) return {};
  const texto = codigo.trim();
  if (texto) return { codigoPagamento: texto };
  return atualizacao ? { codigoPagamento: '' } : {};
}

type PayloadOpts = { propagarParaVinculada?: boolean; atualizacao?: boolean };

function buildPagadoresPayload(values: FinanceiroFormValues, opts?: PayloadOpts) {
  const allIds = [values.responsavelId, ...values.responsaveisAdicionaisIds].filter(Boolean);
  // Atualização de conta única: as cotas vão em `participantes` (lista vazia remove a divisão).
  if (opts?.atualizacao && values.modoDivisao === 'ContaUnica') {
    return { participantes: buildParticipantesPayload(allIds, values.responsaveisValores, calculateValorLiquido(values)) };
  }
  return buildDivisaoPayload(allIds, values.responsaveisValores, values.modoDivisao);
}

function buildContaReceberPayload(values: FinanceiroFormValues, opts?: PayloadOpts): ContaReceberPayload {
  return {
    numeroDocumento: normalizeNullableText(values.numeroDocumento),
    dataEmissao: values.dataEmissao || todayIso(),
    // Mesmo mapeamento do lançamento rápido: campo principal = recebedor; chips = pagador(es).
    recebedorId: normalizeNullableId(values.pessoaId),
    pagadorId: values.responsavelId || '',
    dataVencimento: values.dataVencimento,
    formaPagamentoId: values.formaPagamentoId,
    cartaoId: normalizeNullableId(values.cartaoId),
    contaBancariaId: normalizeNullableId(values.contaBancariaId),
    dataLiquidacao: normalizeNullableText(values.dataLiquidacao),
    valorOriginal: values.valorOriginal,
    valorDesconto: values.valorDesconto,
    valorJuros: values.valorJuros,
    valorMulta: values.valorMulta,
    quantidadeParcelas: values.quantidadeParcelas,
    descricao: values.descricao.trim(),
    observacao: normalizeNullableText(values.observacao),
    rateios: values.rateios.map((item) => ({
      contaGerencialId: item.contaGerencialId,
      valor: item.valor
    })),
    recorrencia: buildRecorrenciaPayload(values),
    ...(opts?.propagarParaVinculada ? { propagarParaVinculada: true } : {}),
    ...buildPagadoresPayload(values, opts)
  };
}

function buildToFormValues(detail: {
  numeroDocumento: string | null;
  dataEmissao: string;
  dataVencimento: string;
  valorOriginal: number;
  valorDesconto: number;
  valorJuros: number;
  valorMulta: number;
  quantidadeParcelas: number;
  descricao: string;
  observacao: string | null;
  cartaoId: string | null;
  contaBancariaId: string | null;
  dataLiquidacao: string | null;
  dataCompra: string | null;
  rateios: Array<{ contaGerencialId: string; valor: number }>;
  pessoaId: string;
  responsavelId: string | null;
  participantes?: ParticipanteConta[] | null;
  ehRecorrente: boolean;
  recorrencia: {
    tipoPeriodicidade: 'Mensal';
    tipoDia: 'DiaFixo' | 'DiaUtil';
    diaOrdemMensal: number;
    dataInicio: string;
    dataFim: string | null;
    permiteEdicaoOcorrenciaIndividual: boolean;
    observacao: string | null;
  } | null;
}) {
  return {
    origemCompraPlanejadaId: '',
    numeroDocumento: detail.numeroDocumento ?? '',
    pessoaId: detail.pessoaId,
    dataEmissao: detail.dataEmissao,
    dataVencimento: detail.dataVencimento,
    formaPagamentoId: '',
    cartaoId: detail.cartaoId ?? '',
    contaBancariaId: detail.contaBancariaId ?? '',
    dataLiquidacao: detail.dataLiquidacao ?? '',
    dataCompra: detail.dataCompra ?? detail.dataLiquidacao ?? '',
    valorOriginal: detail.valorOriginal,
    valorDesconto: detail.valorDesconto,
    valorJuros: detail.valorJuros,
    valorMulta: detail.valorMulta,
    quantidadeParcelas: detail.quantidadeParcelas,
    descricao: detail.descricao,
    observacao: detail.observacao ?? '',
    rateios: detail.rateios.map((item) => ({
      contaGerencialId: item.contaGerencialId,
      valor: item.valor
    })),
    ehRecorrente: detail.ehRecorrente,
    recorrenciaTipoPeriodicidade: detail.recorrencia?.tipoPeriodicidade ?? 'Mensal',
    recorrenciaTipoDia: detail.recorrencia?.tipoDia ?? 'DiaFixo',
    recorrenciaDiaOrdemMensal: detail.recorrencia?.diaOrdemMensal ?? 1,
    recorrenciaDataInicio: toMonthInputValue(detail.recorrencia?.dataInicio) ?? '',
    recorrenciaDataFim: toMonthInputValue(detail.recorrencia?.dataFim),
    recorrenciaPermiteEdicaoOcorrenciaIndividual: detail.recorrencia?.permiteEdicaoOcorrenciaIndividual ?? true,
    recorrenciaObservacao: detail.recorrencia?.observacao ?? '',
    ...participantesToFormValues(detail.responsavelId, detail.participantes)
  };
}

/**
 * Conta única: o principal fica em `responsavelId` e os demais participantes nos chips, com as cotas
 * gravadas como valores (editáveis). Outras contas: sem chips adicionais, como antes.
 */
export function participantesToFormValues(
  principalId: string | null,
  participantes: ParticipanteConta[] | null | undefined
): Pick<FinanceiroFormValues, 'responsavelId' | 'responsaveisAdicionaisIds' | 'responsaveisValores' | 'modoDivisao'> {
  const lista = participantes ?? [];
  if (lista.length < 2) {
    return { responsavelId: principalId ?? '', responsaveisAdicionaisIds: [], responsaveisValores: [], modoDivisao: '' };
  }
  const indexPrincipal = Math.max(0, lista.findIndex((p) => p.pessoaId === principalId));
  const ordenados = [lista[indexPrincipal], ...lista.filter((_, i) => i !== indexPrincipal)];
  return {
    responsavelId: ordenados[0].pessoaId,
    responsaveisAdicionaisIds: ordenados.slice(1).map((p) => p.pessoaId),
    responsaveisValores: ordenados.map((p) => p.valor),
    modoDivisao: 'ContaUnica'
  };
}

export const contasPagarModuleConfig: FinanceiroModuleConfig<ContaPagarResumo, ContaPagarDetalhe, ContaPagarFilters> = {
  tipo: 'pagar',
  key: 'contas-pagar',
  title: 'Contas a pagar',
  singularTitle: 'Conta a pagar',
  routeBase: '/contas-pagar',
  personLabel: 'Recebedor',
  personRole: 'recebedor',
  defaultFilters: {
    page: 1,
    pageSize: 20,
    search: '',
    numeroDocumento: '',
    descricao: '',
    statusCodigo: ['PENDENTE', 'VENCIDA'],
    dataEmissaoInicial: undefined,
    dataEmissaoFinal: undefined,
    dataInicial: undefined,
    dataFinal: undefined,
    valorMinimo: undefined,
    valorMaximo: undefined,
    ehRecorrente: undefined
  },
  defaultValues,
  list: financeiroApi.contasPagar.listar,
  detail: financeiroApi.contasPagar.obterPorId,
  create: (values, opts) => financeiroApi.contasPagar.criar(buildContaPagarPayload(values, opts)),
  update: (id, values, opts) => financeiroApi.contasPagar.atualizar(id, buildContaPagarPayload(values, { ...opts, atualizacao: true })),
  alterarCategoria: (id, values) => financeiroApi.contasPagar.alterarCategoria(id, buildAlterarCategoriaPayload(values)),
  alterarFuturas: (id, values, opts) => financeiroApi.contasPagar.alterarFuturas(id, buildContaPagarPayload(values, { ...opts, atualizacao: true })),
  previaAlterarFuturas: (id) => financeiroApi.contasPagar.previaAlterarFuturas(id),
  liquidar: async (id, values) => financeiroApi.contasPagar.liquidar(id, buildLiquidacaoPayload(values)),
  liquidarLote: (payload) => financeiroApi.contasPagar.liquidarLote(payload),
  estornar: financeiroApi.contasPagar.estornar,
  cancelar: financeiroApi.contasPagar.cancelar,
  removerDaFatura: financeiroApi.contasPagar.removerDaFatura,
  toFormValues: (detail) => ({
    ...buildToFormValues({
      numeroDocumento: detail.numeroDocumento,
      dataEmissao: detail.dataEmissao,
      dataVencimento: detail.dataVencimento,
      valorOriginal: detail.valorOriginal,
      valorDesconto: detail.valorDesconto,
      valorJuros: detail.valorJuros,
      valorMulta: detail.valorMulta,
      quantidadeParcelas: detail.quantidadeParcelas,
      descricao: detail.descricao,
      observacao: detail.observacao,
      cartaoId: detail.cartaoId,
      contaBancariaId: detail.contaBancariaId,
      dataLiquidacao: detail.dataLiquidacao,
      dataCompra: detail.dataCompra,
      rateios: detail.rateios,
      pessoaId: detail.recebedorId,
      responsavelId: detail.pagadorId,
      participantes: detail.participantes,
      ehRecorrente: detail.ehRecorrente,
      recorrencia: detail.recorrencia
    }),
    origemCompraPlanejadaId: detail.origemCompraPlanejadaId ?? '',
    formaPagamentoId: detail.formaPagamentoId,
    codigoPagamento: detail.pagamento?.codigo ?? ''
  }),
  loadPessoaOptions: loadRecebedorOptions,
  loadResponsavelOptions,
  loadFormaPagamentoOptions,
  loadContaBancariaOptions,
  loadCartaoOptions,
  loadRateioOptions: () => loadRateioOptions('Despesa'),
  resolveCreateDefaults: async (searchParams) => {
    const origemCompraPlanejadaId = searchParams.get('origemCompraPlanejadaId');
    if (!origemCompraPlanejadaId) {
      return null;
    }

    const compraPlanejada = await comprasPlanejadasApi.obterPorId(origemCompraPlanejadaId);

    return {
      origemCompraPlanejadaId,
      descricao: compraPlanejada.titulo,
      observacao: compraPlanejada.link
        ? `Origem: compra planejada\n${compraPlanejada.link}`
        : 'Origem: compra planejada',
      valorOriginal: compraPlanejada.valorEstimado,
      quantidadeParcelas: compraPlanejada.quantidadeParcelasDesejada ?? 1,
      responsavelId: compraPlanejada.pagadorId,
      dataEmissao: compraPlanejada.dataDesejada ?? '',
      dataVencimento: compraPlanejada.dataDesejada ?? '',
      rateios: [
        {
          contaGerencialId: compraPlanejada.contaGerencialId,
          valor: compraPlanejada.valorEstimado
        }
      ]
    };
  },
  buildSummaryItems: (summary) => buildContaFinanceiraSummaryItems(summary as ContaFinanceiraListSummary),
  checkDuplicate: checkContaPagarDuplicate
};

export const contasReceberModuleConfig: FinanceiroModuleConfig<ContaReceberResumo, ContaReceberDetalhe, ContaReceberFilters> = {
  tipo: 'receber',
  key: 'contas-receber',
  title: 'Contas a receber',
  singularTitle: 'Conta a receber',
  routeBase: '/contas-receber',
  personLabel: 'Pagador',
  // No formulário o campo principal é o recebedor; os pagadores ficam nos chips (BUG-12).
  formPersonLabel: 'Recebedor',
  personRole: 'pagador',
  defaultFilters: {
    page: 1,
    pageSize: 20,
    search: '',
    numeroDocumento: '',
    descricao: '',
    statusCodigo: ['PENDENTE', 'VENCIDA'],
    dataEmissaoInicial: undefined,
    dataEmissaoFinal: undefined,
    dataInicial: undefined,
    dataFinal: undefined,
    valorMinimo: undefined,
    valorMaximo: undefined,
    ehRecorrente: undefined
  },
  defaultValues,
  list: financeiroApi.contasReceber.listar,
  detail: financeiroApi.contasReceber.obterPorId,
  create: (values) => financeiroApi.contasReceber.criar(buildContaReceberPayload(values)),
  update: (id, values, opts) => financeiroApi.contasReceber.atualizar(id, buildContaReceberPayload(values, { ...opts, atualizacao: true })),
  alterarCategoria: (id, values) => financeiroApi.contasReceber.alterarCategoria(id, buildAlterarCategoriaPayload(values)),
  alterarFuturas: (id, values) => financeiroApi.contasReceber.alterarFuturas(id, buildContaReceberPayload(values, { atualizacao: true })),
  previaAlterarFuturas: (id) => financeiroApi.contasReceber.previaAlterarFuturas(id),
  liquidar: async (id, values) => financeiroApi.contasReceber.liquidar(id, buildLiquidacaoPayload(values)),
  liquidarLote: (payload) => financeiroApi.contasReceber.liquidarLote(payload),
  estornar: financeiroApi.contasReceber.estornar,
  cancelar: financeiroApi.contasReceber.cancelar,
  toFormValues: (detail) => ({
    ...buildToFormValues({
      numeroDocumento: detail.numeroDocumento,
      dataEmissao: detail.dataEmissao,
      dataVencimento: detail.dataVencimento,
      valorOriginal: detail.valorOriginal,
      valorDesconto: detail.valorDesconto,
      valorJuros: detail.valorJuros,
      valorMulta: detail.valorMulta,
      quantidadeParcelas: detail.quantidadeParcelas,
      descricao: detail.descricao,
      observacao: detail.observacao,
      cartaoId: detail.cartaoId,
      contaBancariaId: detail.contaBancariaId,
      dataLiquidacao: detail.dataLiquidacao,
      dataCompra: null,
      rateios: detail.rateios,
      pessoaId: detail.recebedorId ?? '',
      responsavelId: detail.pagadorId,
      participantes: detail.participantes,
      ehRecorrente: detail.ehRecorrente,
      recorrencia: detail.recorrencia
    }),
    formaPagamentoId: detail.formaPagamentoId
  }),
  loadPessoaOptions: loadRecebedorOptions,
  loadResponsavelOptions,
  // Conta a receber não passa por fatura de cartão (BUG-42): só formas que não são cartão.
  loadFormaPagamentoOptions: async () => (await loadFormaPagamentoOptions()).filter((item) => !item.ehCartao),
  loadContaBancariaOptions,
  loadCartaoOptions,
  loadRateioOptions: () => loadRateioOptions('Receita'),
  buildSummaryItems: (summary) => buildContaFinanceiraSummaryItems(summary as ContaFinanceiraListSummary),
  checkDuplicate: checkContaReceberDuplicate
};

