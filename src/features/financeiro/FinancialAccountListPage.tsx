import { CopiarCodigoButton } from '../../components/pagamento/CopiarCodigoButton';
import { useMemo, useState } from 'react';
import { ParticipantesContaUnicaResumo } from './ParticipantesContaUnica';
import { FinancialAccountMobileCard } from './FinancialAccountMobileCard';
import { toTableSort } from '../../components/data/table-sort';
import { usePersistedFilters } from '../../hooks/usePersistedFilters';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { invalidateFinanceiro } from '../../shared/invalidate-financeiro';
import { PlusOutlined, SearchOutlined } from '@ant-design/icons';
import { DateInput } from '../../components/forms/DateInput';
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';
import { LiquidarModal } from './LiquidarModal';
import { LiquidarLoteModal, type LiquidarLoteValues } from './LiquidarLoteModal';
import { readLiquidacaoMemory, writeLiquidacaoMemory } from './liquidacao-memory';
import { useCurrentUser } from '../../store/auth-store';
import { getApiErrorMessage } from '../../services/http/api-error';
import { pluralize } from '../../shared/format';
import { roundCurrency, toCentavos } from '../../shared/currency';
import { openQuickLaunch } from '../../store/quick-launch-store';
import { AppDataTable, type TableColumnsType } from '../../components/data/AppDataTable';
import { Button } from '../../components/ui/Button';
import { ExportButton } from '../../components/data/ExportButton';
import { IconActionButton } from '../../components/data/IconActionButton';
import { ListSummaryCards } from '../../components/data/ListSummaryCards';
import { StatusBadge, type StatusTone } from '../../components/data/StatusBadge';
import { ComboBox } from '../../components/forms/ComboBox';
import { useContext } from 'react';
import { createPortal } from 'react-dom';
import {
  FilterCard,
  type FilterChip,
  FilterField,
  FilterInputWrapper,
  MultiSelectFilter,
  WorkspaceActionsSlotContext,
  filterInputClass
} from '../../components/layout';
import { SavedViewsDropdown } from '../../components/filters/SavedViewsDropdown';
import { formatCurrencyBRL } from '../../shared/currency';
import { formatDateBR, todayIso } from '../../shared/date';
import { periodFromPreset, periodPresetOptions, resolvePeriodFilters, selectedPeriodPreset } from './period-presets';
import { notify } from '../../store/notification-store';
import { downloadRichExport, type RichColumn } from '../../shared/export/richExport';
import { openPrintReport, type PrintColumn } from '../../shared/export/printReport';
import { openMobilePrintReport } from '../../shared/export/printReportMobile';
import { prefersCompactReport } from '../../shared/export/prefersCompactReport';
import { STYLE } from '../../shared/export/workbook';
import type { ContaFinanceiraListSummary, StatusContaCodigo } from '../../types/financeiro';
import type { AnyFinanceiroModuleConfig, FinanceiroLiquidacaoFormValues, FinanceiroResumo } from './module-config';
import { resolveStatusTone } from './module-config';
import { useDebouncedFilters } from '../../hooks/useDebouncedValue';
import { resolveRowActions, type FinancialRecord } from './account-row-actions';
import { LoteDialog } from '../../components/feedback/LoteDialog';
import { EscolherCategoriaDialog } from '../../components/feedback/EscolherCategoriaDialog';
import { loteApi, type LoteResponse, type RecursoLote } from '../../services/http/lote-api';
import { avisarComDesfazer } from '../../shared/desfazer';


type ListFilters = {
  page: number;
  pageSize: number;
  search: string;
  numeroDocumento?: string;
  descricao?: string;
  statusCodigo: StatusContaCodigo[];
  dataInicial?: string;
  dataFinal?: string;
  /** Preset escolhido no select de período (só estado de tela; não vai para a API). */
  periodoPreset?: string;
  ehRecorrente?: boolean;
  sortBy?: string;
  sortDirection?: 'Asc' | 'Desc';
  recebedorIds?: string[];
  pagadorIds?: string[];

  formaPagamentoIds?: string[];
};

const statusOptions: Array<{ label: string; value: StatusContaCodigo }> = [
  { label: 'Pendente', value: 'PENDENTE' },
  { label: 'Vencida', value: 'VENCIDA' },
  { label: 'Futuro', value: 'FUTURO' },
  { label: 'Parcial', value: 'PARCIAL' },
  { label: 'Liquidada', value: 'LIQUIDADA' },
  { label: 'Cancelada', value: 'CANCELADA' },
  { label: 'Em fatura', value: 'EM_FATURA' }
];

function statusTone(status?: StatusContaCodigo): StatusTone {
  const tone = status ? resolveStatusTone(status) : 'neutral';
  if (tone === 'positive') return 'success';
  if (tone === 'negative') return 'danger';
  if (tone === 'warning') return 'warning';
  return 'neutral';
}

/** Limite de ids por requisição de lote no servidor. */
const LOTE_MAXIMO = 100;

function saldoEmAberto(record: FinancialRecord) {
  return roundCurrency((record.valorLiquido ?? 0) - (record.valorPago ?? 0));
}

function readStatusLabel(status: StatusContaCodigo) {
  return statusOptions.find((item) => item.value === status)?.label ?? status;
}

export function FinancialAccountListPage({
  config
}: {
  config: AnyFinanceiroModuleConfig;
}) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const actionsSlot = useContext(WorkspaceActionsSlotContext);
  const isInWorkspace = actionsSlot !== undefined;
  const [searchParams] = useSearchParams();
  const statusInicial = searchParams.get('status') as StatusContaCodigo | null;
  const isPagar = config.tipo === 'pagar';

  const [pendingLiquidacao, setPendingLiquidacao] = useState<FinancialRecord | null>(null);
  const [pendingEstorno, setPendingEstorno] = useState<FinancialRecord | null>(null);
  const [actionError, setActionError] = useState<string>();
  const currentUser = useCurrentUser();
  // Seleção para a liquidação em lote (S3). Guarda a linha inteira: a seleção atravessa páginas e
  // os totais não podem depender do que está na tela.
  const [selecionadas, setSelecionadas] = useState<Map<string, FinancialRecord>>(() => new Map());
  const [falhasLote, setFalhasLote] = useState<Map<string, string>>(() => new Map());
  const [loteAberto, setLoteAberto] = useState(false);
  const [loteErro, setLoteErro] = useState<string>();
  const [loteResultado, setLoteResultado] = useState<{ liquidadas: number; falhas: number } | null>(null);
  const [memoriaLiquidacao, setMemoriaLiquidacao] = useState(() => readLiquidacaoMemory(currentUser, config.tipo));

  const defaultListFilters: ListFilters = {
    page: 1,
    pageSize: 20,
    search: '',
    statusCodigo: (config.defaultFilters.statusCodigo as StatusContaCodigo[]) ?? [],
    dataInicial: undefined,
    dataFinal: undefined,
    sortBy: undefined,
    sortDirection: undefined
  };

  const { filters, setFilters, clearFilters, isModified, activeCount } = usePersistedFilters(
    `filters:${config.key}`,
    defaultListFilters,
    statusInicial ? { statusCodigo: [statusInicial] } : undefined
  );

  // PERF-02: texto espera a digitação parar; página e selects aplicam na hora.
  const deferredFilters = useDebouncedFilters(filters);
  const queryFilters = useMemo(() => resolvePeriodFilters(deferredFilters), [deferredFilters]);
  const periodFilters = resolvePeriodFilters(filters);
  const periodoSelecionado = selectedPeriodPreset(filters);
  // Visão com preset relativo ("Hoje", "Este mês") guarda só o preset: as datas são recalculadas
  // no dia em que ela for carregada (R2-FE-03).
  const viewFilters = useMemo(() => {
    const { dataInicial, dataFinal, ...rest } = filters;
    const relativo = Boolean(filters.periodoPreset) && filters.periodoPreset !== 'personalizado';
    return (relativo ? rest : { ...rest, dataInicial, dataFinal }) as unknown as Record<string, unknown>;
  }, [filters]);

  const { data, isFetching, error } = useQuery({
    queryKey: [config.key, 'list', queryFilters],
    queryFn: () => config.list(queryFilters),
    staleTime: 30_000,
    placeholderData: (prev, prevQuery) => (prevQuery?.queryKey[0] === config.key ? prev : undefined)
  });

  const { data: optionsData } = useQuery({
    queryKey: [config.key, 'filter-options'],
    queryFn: async () => {
      const [pessoas, membros, formas, contas] = await Promise.all([
        config.loadPessoaOptions(),
        config.loadResponsavelOptions(),
        config.loadFormaPagamentoOptions(),
        config.loadContaBancariaOptions()
      ]);
      return { pessoas, membros, formas, contas };
    },
    staleTime: 5 * 60_000
  });

  const pessoaOptions = useMemo(
    () => (optionsData?.pessoas ?? []).map((item) => ({ label: item.label, value: item.value })),
    [optionsData]
  );
  const membroOptions = useMemo(
    () => (optionsData?.membros ?? []).map((item) => ({ label: item.label, value: item.value })),
    [optionsData]
  );
  const formaPagamentoOptions = useMemo(
    () => (optionsData?.formas ?? []).map((item) => ({ label: item.label, value: item.value })),
    [optionsData]
  );
  const contaBancariaOptions = useMemo(
    () => (optionsData?.contas ?? []).map((item) => ({ label: item.label, value: item.value })),
    [optionsData]
  );
  // UX-W-08: só pré-seleciona a conta bancária quando não há escolha a fazer — ou quando a pessoa já
  // escolheu antes: a última conta usada para liquidar é lembrada (S4), se ainda estiver ativa.
  const contaLembrada = optionsData?.contas?.some((item) => item.value === memoriaLiquidacao.contaBancariaId)
    ? memoriaLiquidacao.contaBancariaId ?? ''
    : '';
  const formaLembrada = optionsData?.formas?.some((item) => item.value === memoriaLiquidacao.formaPagamentoId)
    ? memoriaLiquidacao.formaPagamentoId ?? ''
    : '';
  const defaultContaBancariaId = contaLembrada || (optionsData?.contas?.length === 1 ? optionsData.contas[0].value : '');
  const defaultFormaPagamentoId = optionsData?.formas?.[0]?.value ?? '';

  function lembrarLiquidacao(patch: { contaBancariaId?: string; formaPagamentoId?: string }) {
    const next = { ...memoriaLiquidacao, ...patch };
    setMemoriaLiquidacao(next);
    writeLiquidacaoMemory(currentUser, config.tipo, next);
  }

  const liquidarMutation = useMutation({
    mutationFn: (args: { id: string; values: FinanceiroLiquidacaoFormValues }) =>
      config.liquidar!(args.id, args.values),
    onSuccess: (_data, args) => {
      lembrarLiquidacao({ contaBancariaId: args.values.contaBancariaId });
      // A conta saiu da lista de pendentes: não faz sentido continuar selecionada para o lote.
      removerDaSelecao([args.id]);
      notify('success', 'Lançamento liquidado.');
      invalidateFinanceiro(queryClient);
      setPendingLiquidacao(null);
      setActionError(undefined);
    },
    onError: (err) =>
      setActionError(err instanceof Error ? err.message : 'Falha ao liquidar o lançamento.')
  });

  function removerDaSelecao(ids: string[]) {
    setSelecionadas((atual) => {
      if (!ids.some((id) => atual.has(id))) return atual;
      const next = new Map(atual);
      ids.forEach((id) => next.delete(id));
      return next;
    });
    setFalhasLote((atual) => {
      if (!ids.some((id) => atual.has(id))) return atual;
      const next = new Map(atual);
      ids.forEach((id) => next.delete(id));
      return next;
    });
  }

  function limparSelecao() {
    setSelecionadas(new Map());
    setFalhasLote(new Map());
    setLoteResultado(null);
    setLoteErro(undefined);
  }

  const loteMutation = useMutation({
    mutationFn: async (values: LiquidarLoteValues) => {
      const ids = [...selecionadas.keys()];
      const itens: Array<{ id: string; sucesso: boolean; erro: string | null }> = [];
      // O servidor aceita até 100 contas por pedido; cada conta tem transação própria.
      for (let inicio = 0; inicio < ids.length; inicio += LOTE_MAXIMO) {
        const resposta = await config.liquidarLote!({
          ids: ids.slice(inicio, inicio + LOTE_MAXIMO),
          dataLiquidacao: values.dataLiquidacao,
          contaBancariaId: values.contaBancariaId,
          ...(values.formaPagamentoId ? { formaPagamentoId: values.formaPagamentoId } : {})
        });
        itens.push(...resposta.itens);
      }
      return itens;
    },
    onSuccess: (itens, values) => {
      lembrarLiquidacao({ contaBancariaId: values.contaBancariaId, formaPagamentoId: values.formaPagamentoId });
      invalidateFinanceiro(queryClient);
      const falhas = itens.filter((item) => !item.sucesso);
      const liquidadas = itens.length - falhas.length;
      setLoteErro(undefined);
      // Só as que falharam continuam selecionadas, com o motivo.
      setSelecionadas((atual) => new Map(falhas.flatMap((item) => (atual.has(item.id) ? [[item.id, atual.get(item.id)!] as const] : []))));
      setFalhasLote(new Map(falhas.map((item) => [item.id, item.erro ?? 'Não foi possível liquidar esta conta.'])));
      if (falhas.length === 0) {
        setLoteResultado(null);
        setLoteAberto(false);
        notify('success', pluralize(liquidadas, 'conta liquidada.', 'contas liquidadas.'));
      } else {
        setLoteResultado({ liquidadas, falhas: falhas.length });
        notify(
          'warning',
          `${pluralize(liquidadas, 'conta liquidada', 'contas liquidadas')}, ${pluralize(falhas.length, 'com falha', 'com falha')}`,
          'As que falharam continuam selecionadas, com o motivo.'
        );
      }
    },
    onError: (err) => setLoteErro(getApiErrorMessage(err))
  });

  const itensSelecionados = useMemo(() => [...selecionadas.values()], [selecionadas]);

  // Excluir e alterar categoria em lote: prévia, uma confirmação e relatório por item (API de lote).
  const recursoLote: RecursoLote = isPagar ? 'contas-pagar' : 'contas-receber';
  const [loteGenerico, setLoteGenerico] = useState<{ acao: 'excluir' | 'alterar_categoria'; alvos: FinancialRecord[]; contaGerencialId?: string } | null>(null);
  const [escolhendoCategoria, setEscolhendoCategoria] = useState(false);
  const carregarCategorias = config.loadRateioOptions;

  function loteGenericoConcluido(resultado: LoteResponse) {
    if (!loteGenerico) return;
    const ids = loteGenerico.alvos.map((alvo) => alvo.id);
    const okIds = new Set(resultado.itens.filter((item) => item.status === 'ok').map((item) => ids[item.indice]));
    removerDaSelecao([...okIds]);
    invalidateFinanceiro(queryClient);
    if (resultado.ok === 0) return;
    const titulo = loteGenerico.acao === 'excluir'
      ? `${pluralize(resultado.ok, 'lançamento movido', 'lançamentos movidos')} para a lixeira.`
      : `Categoria alterada em ${pluralize(resultado.ok, 'lançamento', 'lançamentos')}.`;
    avisarComDesfazer(titulo, resultado.operacaoId, () => invalidateFinanceiro(queryClient));
  }
  const totalSelecionado = itensSelecionados.reduce((soma, item) => soma + toCentavos(saldoEmAberto(item)), 0) / 100;

  const estornarMutation = useMutation({
    mutationFn: (id: string) => config.estornar!(id),
    onSuccess: () => {
      notify('success', 'Lançamento estornado.');
      invalidateFinanceiro(queryClient);
      setPendingEstorno(null);
      setActionError(undefined);
    },
    onError: (err) =>
      setActionError(err instanceof Error ? err.message : 'Falha ao estornar o lançamento.')
  });

  const errorMessage = error instanceof Error ? error.message : error ? 'Falha ao carregar os lançamentos.' : undefined;
  const actionLoading = liquidarMutation.isPending || estornarMutation.isPending;

  const summary = data?.summary as ContaFinanceiraListSummary | FinanceiroResumo | undefined;
  const summaryItems = useMemo(() => {
    if (!summary) return [];

    if (config.buildSummaryItems) {
      return config.buildSummaryItems(summary);
    }

    return [
      { key: 'registros', label: 'Registros filtrados', value: String(summary.totalRegistros ?? data?.totalItems ?? 0) },
      { key: 'valor-total', label: 'Valor total filtrado', value: formatCurrencyBRL(summary.valorTotal ?? 0) }
    ];
  }, [config, data?.totalItems, summary]);

  const onCreate = () => navigate(`${config.routeBase}/novo`);
  const onEdit = (id: string) => navigate(`${config.routeBase}/${id}`);

  const pessoaSelecionada = (isPagar ? filters.recebedorIds : filters.pagadorIds) ?? [];

  function updatePersonFilter(values: string[]) {
    setFilters((current) => ({
      ...current,
      page: 1,
      ...(isPagar
        ? { recebedorIds: values.length ? values : undefined }
        : { pagadorIds: values.length ? values : undefined })
    }));
  }

  function updateMembroFilter(values: string[]) {
    setFilters((current) => ({
      ...current,
      page: 1,
      ...(isPagar
        ? { pagadorIds: values.length ? values : undefined }
        : { recebedorIds: values.length ? values : undefined })
    }));
  }

  function updateFormaPagamentoFilter(values: string[]) {
    setFilters((current) => ({
      ...current,
      page: 1,
      formaPagamentoIds: values.length ? values : undefined
    }));
  }

  function updateStatusFilter(values: string[]) {
    setFilters((current) => ({
      ...current,
      page: 1,
      statusCodigo: values as StatusContaCodigo[]
    }));
  }

  function updateRecorrenteFilter(value: string) {
    setFilters((current) => ({
      ...current,
      page: 1,
      ehRecorrente: value === 'sim' ? true : value === 'nao' ? false : undefined
    }));
  }

  function liquidarRapido(record: FinancialRecord) {
    if (!config.liquidar || !record.id) return;
    setActionError(undefined);
    setPendingLiquidacao(record);
  }

  // S11: abre o lançamento rápido já preenchido com os dados da linha (vencimento fica em aberto).
  function duplicar(record: FinancialRecord) {
    openQuickLaunch({
      tipo: isPagar ? 'pagar' : 'receber',
      initialValues: {
        tipo: isPagar ? 'pagar' : 'receber',
        descricao: record.descricao ?? undefined,
        valor: record.valorLiquido,
        pessoaId: (isPagar ? record.recebedorId : record.pagadorId) ?? undefined,
        pessoaNome: (isPagar ? record.recebedorNome : record.pagadorNome) ?? undefined,
        formaPagamentoId: record.formaPagamentoId ?? undefined
      }
    });
  }

  function estornar(record: FinancialRecord) {
    if (!config.estornar || !record.id) return;
    setActionError(undefined);
    setPendingEstorno(record);
  }

  const columns: TableColumnsType<FinancialRecord> = [
    {
      title: 'Descrição',
      dataIndex: 'descricao',
      key: 'descricao',
      sorter: true,
      mobileRole: 'title',
      render: (_value, record) => (
        <div>
          <div className="flex items-center gap-2">
            <span className="line-clamp-2 text-sm font-bold text-on-surface" title={record.descricao ?? undefined}>{record.descricao ?? '-'}</span>
            {record.ehContaDaFatura ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-on-surface/8 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">
                <span aria-hidden="true" className="material-symbols-outlined text-[11px]">receipt_long</span>
                Fatura
              </span>
            ) : null}
            {record.contaVinculadaId ? (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); navigate(`${isPagar ? '/contas-receber' : '/contas-pagar'}/${record.contaVinculadaId}`); }}
                className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary hover:bg-primary/20 transition-colors"
              >
                <span className="material-symbols-outlined text-[11px]" style={{ fontVariationSettings: "'FILL' 1" }}>link</span>
                Reembolso
              </button>
            ) : null}
          </div>
          {record.numeroDocumento ? (
            <div className="text-xs text-on-surface-variant">Doc. {record.numeroDocumento}</div>
          ) : null}
          <ParticipantesContaUnicaResumo participantes={record.participantes} />
          {falhasLote.has(record.id) ? (
            <div role="alert" className="mt-0.5 text-xs font-semibold text-error">Não liquidada: {falhasLote.get(record.id)}</div>
          ) : null}
        </div>
      )
    },
    {
      title: config.personLabel,
      dataIndex: isPagar ? 'recebedorNome' : 'pagadorNome',
      key: 'pessoa',
      mobileRole: 'subtitle',
      render: (_value, record) => (
        <span className="text-sm text-on-surface">{(isPagar ? record.recebedorNome : record.pagadorNome) ?? '—'}</span>
      )
    },
    {
      title: isPagar ? 'Pagador' : 'Recebedor',
      dataIndex: isPagar ? 'pagadorNome' : 'recebedorNome',
      key: 'membro',
      mobileRole: 'subtitle',
      render: (_value, record) => (
        <span className="text-sm text-on-surface-variant">{(isPagar ? record.pagadorNome : record.recebedorNome) ?? '—'}</span>
      )
    },
    {
      title: 'Vencimento',
      dataIndex: 'dataVencimento',
      key: 'dataVencimento',
      sorter: true,
      mobileRole: 'date',
      render: (value, record) => (
        <span className={`text-sm font-semibold ${record.statusCodigo === 'VENCIDA' ? 'text-error' : 'text-on-surface-variant'}`}>
          {formatDateBR(String(value ?? ''))}
        </span>
      )
    },
    {
      title: 'Forma',
      dataIndex: 'formaPagamentoNome',
      key: 'formaPagamentoNome',
      render: (value) => <span className="text-sm text-on-surface-variant">{(value as string) ?? '—'}</span>
    },
    {
      title: 'Parcela',
      dataIndex: 'numeroParcela',
      key: 'parcela',
      align: 'center',
      render: (_value, record) =>
        (record.quantidadeParcelas ?? 1) > 1 ? (
          <span className="text-xs font-semibold text-on-surface-variant">
            {record.numeroParcela}/{record.quantidadeParcelas}
          </span>
        ) : (
          <span className="text-xs text-on-surface-variant">—</span>
        )
    },
    {
      title: 'Valor',
      dataIndex: 'valorLiquido',
      key: 'valorLiquido',
      align: 'right',
      sorter: true,
      mobileRole: 'value',
      render: (value, record) => {
        const isParcial = record.statusCodigo === 'PARCIAL';
        const valorPago = record.valorPago;
        const valorRestante = isParcial && valorPago != null ? Number(value ?? 0) - valorPago : null;
        return (
          <div className="text-right">
            <span className={`font-bold ${record.statusCodigo === 'VENCIDA' ? 'text-error' : 'text-on-surface'}`}>
              {formatCurrencyBRL(Number(value ?? 0))}
            </span>
            {isParcial && valorPago != null && (
              <div className="text-xs text-on-surface-variant leading-tight">
                <span className="whitespace-nowrap text-primary">{formatCurrencyBRL(valorPago)} pago</span>
                {valorRestante != null && valorRestante > 0 && (
                  // No celular o restante vai para a linha de baixo: lado a lado espremia o título do card.
                  <span className="whitespace-nowrap max-sm:block"><span className="max-sm:hidden"> · </span>{formatCurrencyBRL(valorRestante)} restante</span>
                )}
              </div>
            )}
          </div>
        );
      }
    },
    {
      title: 'Status',
      dataIndex: 'statusCodigo',
      key: 'statusCodigo',
      sorter: true,
      mobileRole: 'status',
      render: (_value, record) => (
        <StatusBadge
          label={record.statusNome ?? readStatusLabel(record.statusCodigo ?? 'PENDENTE')}
          tone={statusTone(record.statusCodigo)}
        />
      )
    },
    {
      title: 'Ações',
      key: 'actions',
      align: 'center',
      render: (_value, record) => {
        const { isLiquidated, isParcial, canEstornar, canLiquidate, paidByInvoice, faturaPath } = resolveRowActions(record, isPagar);

        return (
          <div className="flex items-center justify-center gap-1">
            {isPagar && record.pagamento?.codigoEfetivo && !isLiquidated ? (
              <CopiarCodigoButton codigo={record.pagamento.codigoEfetivo} compact className="!h-8 !w-8" />
            ) : null}
            {canLiquidate ? (
              <IconActionButton
                label={isParcial ? 'Liquidar restante' : 'Liquidar'}
                icon={<span className="material-symbols-outlined text-[18px]" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>}
                onClick={() => void liquidarRapido(record)}
              />
            ) : null}
            {paidByInvoice ? (
              <IconActionButton
                label="Compra no cartão: pague pela fatura"
                icon={<span className="material-symbols-outlined text-[18px]">credit_card</span>}
                onClick={() => navigate(faturaPath)}
              />
            ) : null}
            {canEstornar ? (
              <IconActionButton
                label="Estornar"
                icon={<span className="material-symbols-outlined text-[18px]">undo</span>}
                onClick={() => void estornar(record)}
              />
            ) : null}
            {/* UX-W-07: o detalhe (histórico, reembolso) fica acessível também em contas liquidadas. */}
            {record.statusCodigo !== 'EM_FATURA' ? (
              <IconActionButton
                label="Duplicar"
                icon={<span className="material-symbols-outlined text-[18px]">add_circle</span>}
                onClick={() => duplicar(record)}
              />
            ) : null}
          </div>
        );
      }
    }
  ];

  const exportColumns = [
    { header: 'Descrição', value: (r: FinancialRecord) => r.descricao ?? '' },
    { header: 'Nº Documento', value: (r: FinancialRecord) => r.numeroDocumento ?? '' },
    { header: config.personLabel, value: (r: FinancialRecord) => (isPagar ? r.recebedorNome : r.pagadorNome) ?? '' },
    { header: isPagar ? 'Pagador' : 'Recebedor', value: (r: FinancialRecord) => (isPagar ? r.pagadorNome : r.recebedorNome) ?? '' },
    { header: 'Vencimento', value: (r: FinancialRecord) => r.dataVencimento ?? '' },
    { header: 'Status', value: (r: FinancialRecord) => r.statusNome ?? '' },
    { header: 'Forma de pagamento', value: (r: FinancialRecord) => r.formaPagamentoNome ?? '' },
    { header: 'Parcela', value: (r: FinancialRecord) => r.numeroParcela && r.quantidadeParcelas ? `${r.numeroParcela}/${r.quantidadeParcelas}` : '' },
    { header: 'Valor', value: (r: FinancialRecord) => r.valorLiquido ?? 0 },
  ];

  const richExportColumns: RichColumn<FinancialRecord>[] = [
    { header: 'Descrição', value: (r) => r.descricao ?? '', cellStyle: STYLE.DATA_TEXT, width: 42 },
    { header: 'Nº Documento', value: (r) => r.numeroDocumento ?? '', cellStyle: STYLE.DATA_TEXT, width: 16 },
    { header: config.personLabel, value: (r) => (isPagar ? r.recebedorNome : r.pagadorNome) ?? '', cellStyle: STYLE.DATA_TEXT, width: 22 },
    { header: isPagar ? 'Pagador' : 'Recebedor', value: (r) => (isPagar ? r.pagadorNome : r.recebedorNome) ?? '', cellStyle: STYLE.DATA_TEXT, width: 20 },
    { header: 'Vencimento', value: (r) => r.dataVencimento ? formatDateBR(r.dataVencimento) : '', cellStyle: STYLE.DATA_TEXT, width: 12 },
    { header: 'Parcela', value: (r) => r.numeroParcela && r.quantidadeParcelas ? `${r.numeroParcela}/${r.quantidadeParcelas}` : '', cellStyle: STYLE.DATA_TEXT, width: 10 },
    { header: 'Forma de Pagamento', value: (r) => r.formaPagamentoNome ?? '', cellStyle: STYLE.DATA_TEXT, width: 20 },
    {
      header: 'Valor (R$)',
      value: (r) => r.valorLiquido ?? 0,
      cellStyle: STYLE.DATA_CURRENCY,
      totalValue: (rows) => rows.reduce((acc, r) => acc + (r.valorLiquido ?? 0), 0),
      width: 16,
    },
    { header: 'Status', value: (r) => r.statusNome ?? '', cellStyle: STYLE.DATA_TEXT, width: 14 },
  ];

  const printColumns: PrintColumn<FinancialRecord>[] = [
    { header: 'Descrição', value: (r) => r.descricao ?? '' },
    { header: 'Nº Documento', value: (r) => r.numeroDocumento ?? '' },
    { header: config.personLabel, value: (r) => (isPagar ? r.recebedorNome : r.pagadorNome) ?? '' },
    { header: isPagar ? 'Pagador' : 'Recebedor', value: (r) => (isPagar ? r.pagadorNome : r.recebedorNome) ?? '' },
    { header: 'Vencimento', value: (r) => r.dataVencimento ? formatDateBR(r.dataVencimento) : '' },
    { header: 'Parcela', value: (r) => r.numeroParcela && r.quantidadeParcelas ? `${r.numeroParcela}/${r.quantidadeParcelas}` : '' },
    { header: 'Forma de Pgto', value: (r) => r.formaPagamentoNome ?? '' },
    {
      header: 'Valor (R$)',
      value: (r) => formatCurrencyBRL(r.valorLiquido ?? 0),
      align: 'right',
      totalValue: (rows) => formatCurrencyBRL(rows.reduce((acc, r) => acc + (r.valorLiquido ?? 0), 0)),
    },
    { header: 'Status', value: (r) => r.statusNome ?? '' },
  ];

  function buildExportFilters(): Array<[string, string]> {
    const result: Array<[string, string]> = [];
    if (periodFilters.dataInicial || periodFilters.dataFinal) {
      const from = periodFilters.dataInicial ? formatDateBR(periodFilters.dataInicial) : '—';
      const to = periodFilters.dataFinal ? formatDateBR(periodFilters.dataFinal) : '—';
      result.push(['Período:', `${from} a ${to}`]);
    }
    if (filters.statusCodigo.length) {
      result.push(['Status:', filters.statusCodigo.map(readStatusLabel).join(', ')]);
    }
    const pessoaIds = isPagar ? filters.recebedorIds : filters.pagadorIds;
    if (pessoaIds?.length) {
      const labels = pessoaIds
        .map((id) => pessoaOptions.find((o) => o.value === id)?.label ?? id)
        .join(', ');
      result.push([`${config.personLabel}:`, labels]);
    }
    const membroIds = isPagar ? filters.pagadorIds : filters.recebedorIds;
    if (membroIds?.length) {
      const labels = membroIds
        .map((id) => membroOptions.find((o) => o.value === id)?.label ?? id)
        .join(', ');
      result.push([isPagar ? 'Pagador:' : 'Recebedor:', labels]);
    }
    if (filters.formaPagamentoIds?.length) {
      const labels = filters.formaPagamentoIds
        .map((id) => formaPagamentoOptions.find((o) => o.value === id)?.label ?? id)
        .join(', ');
      result.push(['Forma de pagamento:', labels]);
    }
    if (filters.ehRecorrente !== undefined) {
      result.push(['Recorrência:', filters.ehRecorrente ? 'Somente recorrentes' : 'Não recorrentes']);
    }
    if (filters.numeroDocumento) {
      result.push(['Nº Documento:', filters.numeroDocumento]);
    }
    if (filters.descricao) {
      result.push(['Descrição:', filters.descricao]);
    }
    if (filters.search) {
      result.push(['Busca:', filters.search]);
    }
    return result;
  }

  // PROD-05: filtros ativos como chips removíveis, visíveis sem abrir o painel.
  function labelsOf(ids: string[] | undefined, options: Array<{ value: string; label: string }>) {
    return (ids ?? []).map((id) => options.find((o) => o.value === id)?.label ?? id).join(', ');
  }

  const filterChips: FilterChip[] = [];
  if (filters.statusCodigo.length) {
    filterChips.push({
      key: 'status',
      label: `Status: ${filters.statusCodigo.map(readStatusLabel).join(', ')}`,
      onRemove: () => updateStatusFilter([])
    });
  }
  if (pessoaSelecionada.length) {
    filterChips.push({
      key: 'pessoa',
      label: `${config.personLabel}: ${labelsOf(pessoaSelecionada, pessoaOptions)}`,
      onRemove: () => updatePersonFilter([])
    });
  }
  const membroSelecionado = (isPagar ? filters.pagadorIds : filters.recebedorIds) ?? [];
  if (membroSelecionado.length) {
    filterChips.push({
      key: 'membro',
      label: `${isPagar ? 'Pagador' : 'Recebedor'}: ${labelsOf(membroSelecionado, membroOptions)}`,
      onRemove: () => updateMembroFilter([])
    });
  }
  if (filters.formaPagamentoIds?.length) {
    filterChips.push({
      key: 'forma',
      label: `Forma: ${labelsOf(filters.formaPagamentoIds, formaPagamentoOptions)}`,
      onRemove: () => updateFormaPagamentoFilter([])
    });
  }
  if (filters.ehRecorrente !== undefined) {
    filterChips.push({
      key: 'recorrencia',
      label: filters.ehRecorrente ? 'Somente recorrentes' : 'Não recorrentes',
      onRemove: () => updateRecorrenteFilter('')
    });
  }
  if (periodFilters.dataInicial || periodFilters.dataFinal) {
    const preset = periodPresetOptions.find((option) => option.value === periodoSelecionado && option.value !== 'personalizado');
    const from = periodFilters.dataInicial ? formatDateBR(periodFilters.dataInicial) : '…';
    const to = periodFilters.dataFinal ? formatDateBR(periodFilters.dataFinal) : '…';
    filterChips.push({
      key: 'periodo',
      label: `Vencimento: ${preset?.value ? preset.label : `${from} a ${to}`}`,
      onRemove: () =>
        setFilters((current) => ({ ...current, periodoPreset: undefined, dataInicial: undefined, dataFinal: undefined, page: 1 }))
    });
  }
  if (filters.numeroDocumento) {
    filterChips.push({
      key: 'documento',
      label: `Documento: ${filters.numeroDocumento}`,
      onRemove: () => setFilters((current) => ({ ...current, numeroDocumento: undefined, page: 1 }))
    });
  }
  if (filters.descricao) {
    filterChips.push({
      key: 'descricao',
      label: `Descrição: ${filters.descricao}`,
      onRemove: () => setFilters((current) => ({ ...current, descricao: undefined, page: 1 }))
    });
  }

  function handleXlsxExport(rows: FinancialRecord[]) {
    const filename = config.routeBase.replace('/', '');
    downloadRichExport({
      title: config.title,
      filename,
      sheetName: config.singularTitle,
      filters: buildExportFilters(),
      columns: richExportColumns,
      rows,
      showTotals: true,
    });
  }

  function handlePdfExport(rows: FinancialRecord[]) {
    const totalPendente = rows
      .filter((r) => r.statusCodigo === 'PENDENTE' || r.statusCodigo === 'VENCIDA' || r.statusCodigo === 'PARCIAL')
      .reduce((acc, r) => acc + (r.valorLiquido ?? 0), 0);
    const totalLiquidado = rows
      .filter((r) => r.statusCodigo === 'LIQUIDADA')
      .reduce((acc, r) => acc + (r.valorLiquido ?? 0), 0);
    const totalGeral = rows.reduce((acc, r) => acc + (r.valorLiquido ?? 0), 0);

    const pendentLabel = isPagar ? 'A Pagar' : 'A Receber';
    const liquidadoLabel = isPagar ? 'Pago' : 'Recebido';

    openPrintReport({
      title: config.title,
      filters: buildExportFilters(),
      summary: [
        { label: pendentLabel, value: formatCurrencyBRL(totalPendente), type: isPagar ? 'neg' : 'pos' },
        { label: liquidadoLabel, value: formatCurrencyBRL(totalLiquidado), type: isPagar ? 'pos' : 'neutral' },
        { label: 'Total', value: formatCurrencyBRL(totalGeral), type: 'neutral' },
      ],
      columns: printColumns,
      rows,
      showTotals: true,
      groupByDate: true,
      dateValue: (r) => r.dataVencimento ?? '',
      signedValue: (r) => isPagar ? -(r.valorLiquido ?? 0) : (r.valorLiquido ?? 0),
    });
  }

  function handleMobileExport(rows: FinancialRecord[]) {
    openMobilePrintReport({
      title: config.title,
      filters: buildExportFilters(),
      rows,
      dateValue: (r) => r.dataVencimento ?? '',
      descriptionValue: (r) => r.descricao ?? '',
      subtitleValue: (r) => (isPagar ? r.recebedorNome : r.pagadorNome) ?? '',
      signedValue: (r) => isPagar ? -(r.valorLiquido ?? 0) : (r.valorLiquido ?? 0),
    });
  }

  const fetchPageTyped = config.list as (f: typeof filters) => Promise<{ items: FinancialRecord[]; totalItems: number; totalPages: number }>;

  const actionButtons = (
    <div className="flex flex-wrap items-center gap-2 min-w-0">
      <div className="flex gap-2">
        <ExportButton
          fetchPage={fetchPageTyped}
          // Mesmo período da listagem: preset resolvido hoje, sem `periodoPreset` (R2-FE-03).
          filters={periodFilters as typeof filters}
          columns={exportColumns}
          filename={config.routeBase.replace('/', '')}
          label="XLSX"
          onExport={handleXlsxExport}
        />
        <ExportButton
          fetchPage={fetchPageTyped}
          // Mesmo período da listagem: preset resolvido hoje, sem `periodoPreset` (R2-FE-03).
          filters={periodFilters as typeof filters}
          columns={exportColumns}
          filename={config.routeBase.replace('/', '')}
          label="PDF"
          onExport={(rows) => prefersCompactReport() ? handleMobileExport(rows) : handlePdfExport(rows)}
        />
      </div>
      <Button onClick={onCreate} icon={<PlusOutlined aria-hidden />}>
        Nova {config.singularTitle.toLowerCase()}
      </Button>
    </div>
  );

  return (
    <div className="financial-account-list space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-700">
      {isInWorkspace
        ? actionsSlot ? createPortal(actionButtons, actionsSlot) : null
        : (
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-end">
            {actionButtons}
          </div>
        )
      }

      <ListSummaryCards items={summaryItems} columns={3} />

      <FilterCard
        onClear={isModified ? clearFilters : undefined}
        activeCount={activeCount}
        chips={filterChips}
        toolbar={
          <SavedViewsDropdown
            moduleKey={config.key}
            currentFilters={viewFilters}
            // A visão substitui os filtros (R2-FE-17): o que ela não tinha volta ao padrão. Ordenação
            // e tamanho de página não fazem parte da visão e ficam como estão.
            onLoadView={(saved) => setFilters((current) => ({
              ...defaultListFilters,
              pageSize: current.pageSize,
              sortBy: current.sortBy,
              sortDirection: current.sortDirection,
              ...saved,
              page: 1
            }))}
          />
        }
        primary={
          <FilterInputWrapper icon={<SearchOutlined aria-hidden />}>
            <input
              type="search"
              aria-label="Buscar"
              className={filterInputClass}
              placeholder={`Buscar por ${config.personLabel.toLowerCase()}, descrição ou documento`}
              value={filters.search}
              onChange={(event) => setFilters((current) => ({ ...current, page: 1, search: event.target.value }))}
            />
          </FilterInputWrapper>
        }
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          <FilterField label="Status">
            <MultiSelectFilter
              ariaLabel="Status"
              placeholder="Todos"
              options={statusOptions}
              value={filters.statusCodigo}
              onChange={updateStatusFilter}
            />
          </FilterField>

          <FilterField label={config.personLabel}>
            <MultiSelectFilter
              ariaLabel={config.personLabel}
              placeholder="Todos"
              options={pessoaOptions}
              value={pessoaSelecionada}
              onChange={updatePersonFilter}
              searchable
            />
          </FilterField>

          <FilterField label={isPagar ? 'Pagador' : 'Recebedor'}>
            <MultiSelectFilter
              ariaLabel={isPagar ? 'Pagador' : 'Recebedor'}
              placeholder="Todos"
              options={membroOptions}
              value={(isPagar ? filters.pagadorIds : filters.recebedorIds) ?? []}
              onChange={updateMembroFilter}
              searchable
            />
          </FilterField>

          <FilterField label="Forma de pagamento">
            <MultiSelectFilter
              ariaLabel="Forma de pagamento"
              placeholder="Todas"
              options={formaPagamentoOptions}
              value={filters.formaPagamentoIds ?? []}
              onChange={updateFormaPagamentoFilter}
              searchable
            />
          </FilterField>

          <FilterField label="Recorrência">
            <ComboBox
              compact
              aria-label="Recorrência"
              value={filters.ehRecorrente === true ? 'sim' : filters.ehRecorrente === false ? 'nao' : ''}
              options={[
                { value: '', label: 'Todas' },
                { value: 'sim', label: 'Somente recorrentes' },
                { value: 'nao', label: 'Não recorrentes' }
              ]}
              onChange={updateRecorrenteFilter}
            />
          </FilterField>

          <FilterField label="Período de vencimento">
            <ComboBox
              compact
              aria-label="Período de vencimento"
              value={periodoSelecionado}
              options={periodPresetOptions}
              onChange={(value) => {
                if (value === 'personalizado') {
                  // Parte do intervalo em vigor (ou de hoje) e passa a mostrar os campos de data.
                  setFilters((current) => {
                    const atual = resolvePeriodFilters(current);
                    return {
                      ...current,
                      periodoPreset: 'personalizado',
                      dataInicial: atual.dataInicial || todayIso(),
                      dataFinal: atual.dataFinal || todayIso(),
                      page: 1
                    };
                  });
                } else {
                  setFilters((current) => ({
                    ...current,
                    periodoPreset: value || undefined,
                    ...periodFromPreset(value),
                    page: 1
                  }));
                }
              }}
            />
          </FilterField>

          {periodoSelecionado === 'personalizado' && (
            <FilterField label="Intervalo personalizado">
              <div className="flex items-center gap-2">
                <DateInput
                  ariaLabel="Data inicial"
                  value={filters.dataInicial ?? ''}
                  onChange={(value) =>
                    setFilters((current) => ({ ...current, periodoPreset: 'personalizado', dataInicial: value || undefined, page: 1 }))
                  }
                />
                <span className="text-xs text-on-surface-variant">a</span>
                <DateInput
                  ariaLabel="Data final"
                  value={filters.dataFinal ?? ''}
                  onChange={(value) =>
                    setFilters((current) => ({ ...current, periodoPreset: 'personalizado', dataFinal: value || undefined, page: 1 }))
                  }
                />
              </div>
            </FilterField>
          )}

          <FilterField label="Número do documento">
            <FilterInputWrapper>
              <input
                aria-label="Número do documento"
                className={filterInputClass}
                placeholder="Documento..."
                value={filters.numeroDocumento ?? ''}
                onChange={(event) =>
                  setFilters((current) => ({ ...current, page: 1, numeroDocumento: event.target.value }))
                }
              />
            </FilterInputWrapper>
          </FilterField>

          <FilterField label="Descrição">
            <FilterInputWrapper>
              <input
                aria-label="Descrição"
                className={filterInputClass}
                placeholder="Descrição..."
                value={filters.descricao ?? ''}
                onChange={(event) =>
                  setFilters((current) => ({ ...current, page: 1, descricao: event.target.value }))
                }
              />
            </FilterInputWrapper>
          </FilterField>

        </div>
      </FilterCard>

      <AppDataTable
        rowKey="id"
        loading={isFetching}
        errorMessage={errorMessage}
        emptyMessage={`Nenhuma ${config.singularTitle.toLowerCase()} encontrada.`}
        emptyDescription={config.key === 'contas-receber'
          ? 'Registre o que você tem a receber (salário, aluguel, reembolsos) para ver no fluxo de caixa.'
          : 'Registre o que você tem a pagar (contas, boletos, compras) para acompanhar vencimentos.'}
        emptyAction={{ label: `Nova ${config.singularTitle.toLowerCase()}`, onClick: onCreate }}
        onRetry={() => void queryClient.invalidateQueries({ queryKey: [config.key, 'list'] })}
        dataSource={(data?.items ?? []) as FinancialRecord[]}
        columns={columns}
        onRowClick={(record) => onEdit(record.id)}
        mobileDayGroups={{
          getDate: (record) => record.dataVencimento,
          enabled: !filters.sortBy || filters.sortBy === 'dataVencimento',
          isOverdue: (record) => record.statusCodigo === 'VENCIDA'
        }}
        renderMobileCard={(record, { selected, onToggleSelect, showDate }) => {
          const { faturaPath } = resolveRowActions(record, isPagar);
          return (
            <FinancialAccountMobileCard
              record={record}
              isPagar={isPagar}
              selected={selected}
              onToggleSelect={onToggleSelect}
              showDate={showDate}
              statusLabel={record.statusNome ?? readStatusLabel(record.statusCodigo ?? 'PENDENTE')}
              erroLote={falhasLote.get(record.id)}
              onLiquidar={() => liquidarRapido(record)}
              onVerFatura={() => navigate(faturaPath)}
              onEstornar={config.estornar ? () => estornar(record) : undefined}
              onDuplicar={() => duplicar(record)}
              onAbrir={() => onEdit(record.id)}
              onAbrirVinculada={record.contaVinculadaId ? () => navigate(`${isPagar ? '/contas-receber' : '/contas-pagar'}/${record.contaVinculadaId}`) : undefined}
            />
          );
        }}
        selection={config.liquidarLote ? {
          selectedKeys: new Set(selecionadas.keys()),
          isSelectable: (record) => resolveRowActions(record, isPagar).canLiquidate,
          getLabel: (record) => record.descricao ?? 'conta',
          onClear: limparSelecao,
          onChange: (keys, changed) => {
            setLoteResultado(null);
            setSelecionadas((atual) => {
              const next = new Map(atual);
              for (const record of changed) {
                if (keys.has(record.id)) next.set(record.id, record); else next.delete(record.id);
              }
              return next;
            });
            setFalhasLote((atual) => {
              const removidas = changed.filter((record) => !keys.has(record.id) && atual.has(record.id));
              if (removidas.length === 0) return atual;
              const next = new Map(atual);
              removidas.forEach((record) => next.delete(record.id));
              return next;
            });
          }
        } : undefined}
        sort={toTableSort(filters.sortBy, filters.sortDirection)}
        onTableChange={(pagination, _tableFilters, sorter) => {
          setFilters((current) => ({
            ...current,
            page: pagination.current ?? current.page,
            pageSize: pagination.pageSize ?? current.pageSize,
            sortBy: sorter.field,
            sortDirection: sorter.order === 'ascend' ? 'Asc' : sorter.order === 'descend' ? 'Desc' : undefined
          }));
        }}
        pagination={{
          current: data?.page ?? filters.page,
          pageSize: data?.pageSize ?? filters.pageSize,
          total: data?.totalItems ?? 0,
          showSizeChanger: true,
          onChange: (page, pageSize) => setFilters((current) => ({ ...current, page, pageSize }))
        }}
      />

      {selecionadas.size > 0 ? (
        <div
          role="region"
          aria-label="Liquidação em lote"
          data-testid="lote-bar"
          className="sticky bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] z-30 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-primary/30 bg-surface-container/95 px-4 py-3 shadow-[0_-8px_30px_rgba(0,0,0,0.25)] backdrop-blur-md lg:bottom-3"
        >
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-on-surface" aria-live="polite">
              {pluralize(selecionadas.size, 'selecionada', 'selecionadas')} · {formatCurrencyBRL(totalSelecionado)}
            </p>
            {falhasLote.size > 0 ? (
              <p className="text-xs font-semibold text-error">{pluralize(falhasLote.size, 'não foi liquidada', 'não foram liquidadas')}; veja o motivo na linha.</p>
            ) : (
              <p className="text-xs text-on-surface-variant">Saldo em aberto das contas marcadas.</p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2 max-sm:w-full">
            <Button variant="ghost" size="sm" className="max-sm:h-11" onClick={limparSelecao}>Limpar</Button>
            <Button
              size="sm"
              variant="secondary"
              className="max-sm:h-11"
              icon={<span aria-hidden="true" className="material-symbols-outlined text-lg">label</span>}
              onClick={() => setEscolhendoCategoria(true)}
            >
              Alterar categoria
            </Button>
            <Button
              size="sm"
              variant="danger"
              className="max-sm:h-11"
              icon={<span aria-hidden="true" className="material-symbols-outlined text-lg">delete</span>}
              onClick={() => setLoteGenerico({ acao: 'excluir', alvos: itensSelecionados })}
            >
              Excluir
            </Button>
            <Button
              size="sm"
              className="max-sm:h-11 max-sm:flex-1"
              icon={<span aria-hidden="true" className="material-symbols-outlined text-lg">checklist</span>}
              onClick={() => { setLoteErro(undefined); loteMutation.reset(); setLoteAberto(true); }}
            >
              Liquidar selecionadas
            </Button>
          </div>
        </div>
      ) : null}

      <EscolherCategoriaDialog
        open={escolhendoCategoria}
        quantidade={selecionadas.size}
        carregarOpcoes={carregarCategorias}
        onClose={() => setEscolhendoCategoria(false)}
        onEscolher={(contaGerencialId) => {
          setEscolhendoCategoria(false);
          setLoteGenerico({ acao: 'alterar_categoria', alvos: itensSelecionados, contaGerencialId });
        }}
      />

      <LoteDialog
        open={loteGenerico !== null && loteGenerico.alvos.length > 0}
        titulo={loteGenerico?.acao === 'excluir' ? 'Excluir lançamentos' : 'Alterar categoria'}
        acao={loteGenerico?.acao === 'excluir' ? 'Excluir' : 'Alterar'}
        confirmVariant={loteGenerico?.acao === 'excluir' ? 'danger' : 'primary'}
        rotulos={(loteGenerico?.alvos ?? []).map((alvo) => alvo.descricao ?? 'lançamento')}
        executar={(simular) => loteApi.executar(
          recursoLote,
          (loteGenerico?.alvos ?? []).map((alvo) => ({
            acao: loteGenerico!.acao,
            id: alvo.id,
            dados: loteGenerico!.contaGerencialId ? { contaGerencialId: loteGenerico!.contaGerencialId } : undefined
          })),
          { simular }
        )}
        onClose={() => setLoteGenerico(null)}
        onConcluido={loteGenericoConcluido}
      />

      <LiquidarLoteModal
        open={loteAberto && selecionadas.size > 0}
        tipo={config.tipo}
        itens={itensSelecionados.map((record) => ({
          id: record.id,
          descricao: record.descricao ?? '—',
          pessoa: isPagar ? record.recebedorNome : record.pagadorNome,
          dataVencimento: record.dataVencimento,
          saldo: saldoEmAberto(record),
          erro: falhasLote.get(record.id)
        }))}
        contaBancariaOptions={contaBancariaOptions}
        formaPagamentoOptions={formaPagamentoOptions}
        defaultContaBancariaId={defaultContaBancariaId}
        defaultFormaPagamentoId={formaLembrada}
        loading={loteMutation.isPending}
        error={loteErro}
        resultado={loteResultado}
        onClose={() => { if (!loteMutation.isPending) { setLoteAberto(false); setLoteErro(undefined); } }}
        onConfirmar={(values) => loteMutation.mutate(values)}
      />

      <LiquidarModal
        open={pendingLiquidacao !== null}
        descricao={pendingLiquidacao?.descricao ?? ''}
        valorLiquido={pendingLiquidacao?.valorLiquido ?? 0}
        valorPago={pendingLiquidacao?.valorPago}
        formaPagamentoId={pendingLiquidacao?.formaPagamentoId ?? defaultFormaPagamentoId}
        ehRecorrente={pendingLiquidacao?.ehRecorrente ?? false}
        contaBancariaOptions={contaBancariaOptions}
        formaPagamentoOptions={formaPagamentoOptions}
        defaultContaBancariaId={defaultContaBancariaId}
        loading={actionLoading}
        error={actionError}
        onClose={() => { if (!actionLoading) { setPendingLiquidacao(null); setActionError(undefined); } }}
        pagamento={isPagar ? pendingLiquidacao?.pagamento : null}
        onConfirmar={(values) => {
          if (!pendingLiquidacao) return;
          liquidarMutation.mutate({ id: pendingLiquidacao.id, values });
        }}
      />

      <ConfirmDialog
        open={pendingEstorno !== null}
        title="Estornar lançamento"
        eyebrow="Confirmar ação"
        icon="undo"
        confirmLabel="Sim, estornar"
        cancelLabel="Cancelar"
        confirmVariant="danger"
        loading={actionLoading}
        body={
          <div className="space-y-3">
            <p>Deseja estornar <strong className="text-on-surface">{pendingEstorno?.descricao}</strong>? O lançamento voltará para o status Pendente.</p>
            {actionError ? (
              <p className="text-sm font-medium text-error">{actionError}</p>
            ) : null}
          </div>
        }
        onClose={() => { if (!actionLoading) { setPendingEstorno(null); setActionError(undefined); } }}
        onConfirm={() => {
          if (!pendingEstorno) return;
          estornarMutation.mutate(pendingEstorno.id);
        }}
      />
    </div>
  );
}
