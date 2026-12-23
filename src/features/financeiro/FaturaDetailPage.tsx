import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BarraLote } from '../../components/data/BarraLote';
import { useSelecaoLote } from '../../components/data/useSelecaoLote';
import { LoteDialog } from '../../components/feedback/LoteDialog';
import { EscolherCategoriaDialog } from '../../components/feedback/EscolherCategoriaDialog';
import { loteApi, type LoteResponse } from '../../services/http/lote-api';
import { avisarComDesfazer } from '../../shared/desfazer';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toTableSort } from '../../components/data/table-sort';
import { returnToState } from '../../shared/return-to';
import { escreverItensQuery, lerItensQuery, paramsDosFiltros, type ItensFiltros, type ItensQuery } from './fatura-itens-query';
import { FaturaItensFiltros } from './FaturaItensFiltros';
import { useDebouncedFilters } from '../../hooks/useDebouncedValue';
import { HistoricoAuditoria } from '../auditoria/HistoricoAuditoria';
import { FaturaItemMobileCard } from './FaturaItemMobileCard';
import { AppDataTable, type AppTableChange } from '../../components/data/AppDataTable';
import { ComboBox } from '../../components/forms/ComboBox';
import { DateInput } from '../../components/forms/DateInput';
import { StatusBadge, type StatusTone } from '../../components/data/StatusBadge';
import { loadAllItems } from '../../shared/load-all-pages';
import { pluralize } from '../../shared/format';
import { PageState } from '../../components/states/PageState';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';
import { cadastrosApi } from '../../services/http/cadastros-api';
import { financeiroApi } from '../../services/http/financeiro-api';
import { conciliacaoFaturaApi } from '../../services/http/conciliacao-fatura-api';
import { ImportarFaturaDropzone } from './ImportarFaturaDropzone';
import { FaturaCodigoPagamentoCard } from './FaturaCodigoPagamentoCard';
import { temPapel, usePapelAtual } from '../../security/papel';
import { CodigoPagamentoField } from '../../components/pagamento/CodigoPagamentoField';
import { analisarCodigoPagamento } from '../../shared/codigo-pagamento';
import { conferenciaFatura, textoConferencia } from './fatura-conferencia';
import { formatCurrencyBRL } from '../../shared/currency';
import { formatDateBR, formatMonthYearBR } from '../../shared/date';
import { downloadRichExport, type RichColumn } from '../../shared/export/richExport';
import { openPrintReport, type PrintColumn } from '../../shared/export/printReport';
import { openMobilePrintReport } from '../../shared/export/printReportMobile';
import { prefersCompactReport } from '../../shared/export/prefersCompactReport';
import { STYLE } from '../../shared/export/workbook';
import type { FaturaItem } from '../../types/financeiro';

type PaymentValues = {
  dataPagamento: string;
  contaBancariaPagamentoId: string;
  observacao: string;
};

function statusBadgeTone(statusCodigo: string): StatusTone {
  if (statusCodigo === 'PAGA') return 'success';
  if (statusCodigo === 'FECHADA') return 'neutral';
  return 'warning';
}

const itemStatusLabels: Record<string, string> = {
  PENDENTE: 'Pendente',
  VENCIDA: 'Vencida',
  FUTURO: 'Futuro',
  PARCIAL: 'Parcial',
  LIQUIDADA: 'Liquidada',
  CANCELADA: 'Cancelada',
  EM_FATURA: 'Em fatura'
};

/** Rótulo do status do item da fatura (estorno tem rótulo próprio). */
function faturaItemStatusLabel(item: Pick<FaturaItem, 'statusCodigo' | 'ehEstorno'>) {
  if (item.ehEstorno) return 'Estorno';
  return itemStatusLabels[item.statusCodigo] ?? item.statusCodigo;
}

/**
 * Valor do item no total da fatura: compra soma, estorno abate (a API já manda o estorno
 * negativo; o módulo protege contra qualquer convenção de sinal). Mesma regra em XLSX e PDF.
 */
function faturaItemAmount(item: Pick<FaturaItem, 'valorLiquido' | 'ehEstorno'>) {
  return item.ehEstorno ? -Math.abs(item.valorLiquido) : Math.abs(item.valorLiquido);
}

/** Valor com sinal de extrato: compra debita (negativo), estorno credita (positivo). */
function signedItemValue(item: Pick<FaturaItem, 'valorLiquido' | 'ehEstorno'>) {
  return -faturaItemAmount(item);
}

function gerouReembolsoLabel(item: Pick<FaturaItem, 'gerouReembolso' | 'ehEstorno'>) {
  return item.gerouReembolso && !item.ehEstorno ? 'Sim' : 'Não';
}

export function FaturaDetailPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { id } = useParams();
  const [paymentValues, setPaymentValues] = useState<PaymentValues>({
    dataPagamento: '',
    contaBancariaPagamentoId: '',
    observacao: ''
  });
  const [actionError, setActionError] = useState<string>();
  const [confirmEstorno, setConfirmEstorno] = useState(false);
  const [confirmFechar, setConfirmFechar] = useState(false);
  const [codigoFechamento, setCodigoFechamento] = useState('');
  // Pagar, fechar, estornar e reabrir são só do Administrador (backend: [ApenasAdministrador]).
  // O código de pagamento é de Administrador e Membro (FaturaCodigoPagamentoCard).
  const papelAtual = usePapelAtual();
  const ehAdmin = temPapel(papelAtual, 'Administrador');
  const hasInitializedPayment = useRef(false);
  // Filtros, ordenação e paginação dos itens ficam na URL: ao abrir um item e voltar (salvar ou
  // descartar), a lista reaparece exatamente como estava.
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const itensQuery = lerItensQuery(searchParams);
  const { page: itemsPage, pageSize: itemsPageSize, sortBy: itemsSortBy, sortDirection: itemsSortDirection } = itensQuery;
  // Objeto estável enquanto a URL não muda (o debounce compara por referência).
  const itensFiltros = useMemo<ItensFiltros>(() => {
    const { page: _p, pageSize: _s, sortBy: _o, sortDirection: _d, ...filtros } = lerItensQuery(searchParams);
    return filtros;
  }, [searchParams]);
  // A busca por descrição é digitada: espera o usuário parar antes de consultar (como nas demais listas).
  const itensFiltrosDebounced = useDebouncedFilters(itensFiltros);
  const itensFiltrosParams = useMemo(() => paramsDosFiltros(itensFiltrosDebounced), [itensFiltrosDebounced]);
  const atualizarItensQuery = useCallback((mudancas: Partial<ItensQuery>) => {
    setSearchParams((atual) => escreverItensQuery(atual, { ...lerItensQuery(atual), ...mudancas }), { replace: true });
  }, [setSearchParams]);
  const abrirItem = useCallback((contaPagarId: string) => {
    navigate(`/contas-pagar/${contaPagarId}`, { state: returnToState(location) });
  }, [navigate, location]);
  const abrirReembolso = useCallback((item: FaturaItem) => {
    const contaReceberId = item.reembolsoContaReceberId ?? item.reembolsoContaReceberIds?.[0];
    if (contaReceberId) navigate(`/contas-receber/${contaReceberId}`, { state: returnToState(location) });
  }, [navigate, location]);

  const { data, isLoading, error } = useQuery({
    queryKey: ['faturas', 'detail', id],
    queryFn: async () => {
      if (!id) throw new Error('Fatura não informada.');
      const [fatura, contas, responsaveis] = await Promise.all([
        financeiroApi.faturas.obterPorId(id),
        cadastrosApi.contasBancarias.listar({ page: 1, pageSize: 100, search: '', ativo: true }),
        cadastrosApi.pessoas.listar({ page: 1, pageSize: 200, search: '' })
      ]);
      return {
        detail: fatura,
        contaOptions: contas.items.map((item) => ({ label: `${item.nome} — ${item.banco}`, value: item.id })),
        pagadorOptions: responsaveis.items.map((item) => ({ label: item.nome, value: item.id }))
      };
    },
    enabled: !!id,
    staleTime: 30_000
  });

  useEffect(() => {
    if (!data?.detail || hasInitializedPayment.current) return;
    setPaymentValues({
      dataPagamento: data.detail.dataPagamento ?? data.detail.dataVencimento,
      contaBancariaPagamentoId: data.detail.contaBancariaPagamentoId ?? '',
      observacao: data.detail.observacao ?? ''
    });
    hasInitializedPayment.current = true;
  }, [data?.detail]);

  // UX-W-08: além do detalhe, listas de faturas/itens, contas a pagar, extrato e dashboard mudam.
  function invalidateRelated() {
    // O detalhe já foi atualizado com a resposta da API; não precisa ser buscado de novo.
    void queryClient.invalidateQueries({ queryKey: ['faturas'], predicate: (query) => query.queryKey[1] !== 'detail' });
    for (const key of ['contas-pagar', 'movimentacoes', 'dashboard']) {
      void queryClient.invalidateQueries({ queryKey: [key], refetchType: 'none' });
    }
  }

  // Ações em lote nos itens: excluir (lixeira), alterar categoria e remover da fatura.
  const rotuloItem = useCallback((item: FaturaItem) => item.descricao ?? 'item', []);
  const itemSelecionavel = useCallback((item: FaturaItem) => !item.ehEstorno && item.statusCodigo !== 'CANCELADA', []);
  const chaveItem = useCallback((item: FaturaItem) => item.contaPagarId, []);
  const { selection: selecaoItens, itens: itensSelecionados, limpar: limparItens } = useSelecaoLote<FaturaItem>({
    getLabel: rotuloItem,
    isSelectable: itemSelecionavel,
    getKey: chaveItem
  });
  const [loteItens, setLoteItens] = useState<{ acao: 'excluir' | 'alterar_categoria' | 'remover_da_fatura'; alvos: FaturaItem[]; contaGerencialId?: string } | null>(null);
  const [escolhendoCategoria, setEscolhendoCategoria] = useState(false);
  const carregarCategorias = useCallback(async () => {
    const resposta = await cadastrosApi.contasGerenciais.listar({ page: 1, pageSize: 500, search: '', tipo: 'Despesa', ativo: true });
    return resposta.items.filter((item) => item.aceitaLancamentos).map((item) => ({ label: item.descricao, value: item.id }));
  }, []);

  function loteItensConcluido(resultado: LoteResponse) {
    if (!loteItens) return;
    limparItens();
    const recarregar = () => {
      void queryClient.invalidateQueries({ queryKey: ['faturas'] });
      invalidateRelated();
    };
    recarregar();
    if (resultado.ok === 0) return;
    const titulo = {
      excluir: `${pluralize(resultado.ok, 'item movido', 'itens movidos')} para a lixeira.`,
      alterar_categoria: `Categoria alterada em ${pluralize(resultado.ok, 'item', 'itens')}.`,
      remover_da_fatura: `${pluralize(resultado.ok, 'item removido', 'itens removidos')} da fatura.`
    }[loteItens.acao];
    avisarComDesfazer(titulo, resultado.operacaoId, recarregar);
  }

  const pagarMutation = useMutation({
    mutationFn: () =>
      financeiroApi.faturas.pagar(id!, {
        dataPagamento: paymentValues.dataPagamento,
        contaBancariaPagamentoId: paymentValues.contaBancariaPagamentoId,
        observacao: paymentValues.observacao.trim() === '' ? null : paymentValues.observacao.trim()
      }),
    onSuccess: (response) => {
      queryClient.setQueryData(['faturas', 'detail', id], (old: typeof data) => ({
        ...old,
        detail: response
      }));
      setPaymentValues({
        dataPagamento: response.dataPagamento ?? paymentValues.dataPagamento,
        contaBancariaPagamentoId: response.contaBancariaPagamentoId ?? paymentValues.contaBancariaPagamentoId,
        observacao: response.observacao ?? ''
      });
      setActionError(undefined);
      invalidateRelated();
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : 'Falha ao pagar a fatura.')
  });

  const fecharMutation = useMutation({
    mutationFn: (codigo: string | null) => financeiroApi.faturas.fechar(id!, codigo),
    onSuccess: (response) => {
      queryClient.setQueryData(['faturas', 'detail', id], (old: typeof data) => ({
        ...old,
        detail: response
      }));
      setActionError(undefined);
      // Só limpa o código digitado no fechamento quando deu certo: se falhar, ele continua no
      // diálogo para corrigir/tentar de novo.
      setCodigoFechamento('');
      invalidateRelated();
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : 'Falha ao fechar a fatura.')
  });

  const estornarMutation = useMutation({
    mutationFn: () => financeiroApi.faturas.estornar(id!),
    onSuccess: (response) => {
      queryClient.setQueryData(['faturas', 'detail', id], (old: typeof data) => ({
        ...old,
        detail: response
      }));
      setPaymentValues({
        dataPagamento: response.dataPagamento ?? response.dataVencimento,
        contaBancariaPagamentoId: response.contaBancariaPagamentoId ?? '',
        observacao: response.observacao ?? ''
      });
      setActionError(undefined);
      invalidateRelated();
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : 'Falha ao estornar o pagamento da fatura.')
  });

  const reabrirMutation = useMutation({
    mutationFn: () => financeiroApi.faturas.reabrir(id!),
    onSuccess: (response) => {
      queryClient.setQueryData(['faturas', 'detail', id], (old: typeof data) => ({
        ...old,
        detail: response
      }));
      setActionError(undefined);
      invalidateRelated();
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : 'Falha ao reabrir a fatura.')
  });

  const handleItensTableChange: AppTableChange<FaturaItem> = (pagination, _filters, sorter) => {
    // A troca de página também passa por aqui: preserva a página pedida (ordenação já manda current: 1).
    atualizarItensQuery({
      page: pagination.current ?? 1,
      ...(pagination.pageSize ? { pageSize: pagination.pageSize } : {}),
      sortBy: sorter.order ? (sorter.columnKey ?? undefined) : undefined,
      sortDirection: sorter.order === 'descend' ? 'Desc' : 'Asc'
    });
  };

  const { data: itensData, isFetching: loadingItens } = useQuery({
    queryKey: ['faturas', 'itens', id, itemsPage, itemsPageSize, itemsSortBy, itemsSortDirection, itensFiltrosParams],
    queryFn: () => financeiroApi.faturas.listarItens(id!, { page: itemsPage, pageSize: itemsPageSize, sortBy: itemsSortBy, sortDirection: itemsSortDirection, ...itensFiltrosParams }),
    enabled: !!data?.detail,
    staleTime: 30_000,
    placeholderData: (prev) => prev
  });

  // Revisões do arquivo desta fatura: o card de lançamentos mostra o que veio na importação.
  const { data: revisoes } = useQuery({
    queryKey: ['faturas', 'revisoes', id],
    queryFn: () => conciliacaoFaturaApi.listar(id!),
    enabled: !!data?.detail,
    staleTime: 30_000
  });
  const revisaoAtual = revisoes?.[0];

  const detail = data?.detail;
  const contaOptions = data?.contaOptions ?? [];
  const pagadorOptions = data?.pagadorOptions ?? [];
  const saving = pagarMutation.isPending || estornarMutation.isPending || fecharMutation.isPending || reabrirMutation.isPending;
  const errorMessage = actionError ?? (error instanceof Error ? error.message : error ? 'Falha ao carregar a fatura.' : undefined);

  const kpiCards = useMemo(() => {
    if (!detail) return [];
    const conferencia = conferenciaFatura(detail);
    return [
      {
        key: 'valor',
        eyebrow: detail.valorDocumento != null ? 'Total da fatura (PDF)' : 'Valor total',
        value: formatCurrencyBRL(detail.valorTotal),
        footer: conferencia ? textoConferencia(conferencia) : undefined
      },
      {
        key: 'vencimento',
        eyebrow: detail.dataPagamento ? 'Pago em' : 'Vencimento',
        value: formatDateBR(detail.dataPagamento ?? detail.dataVencimento)
      },
      {
        key: 'fechamento',
        eyebrow: 'Fechamento',
        value: formatDateBR(detail.dataFechamento)
      },
      {
        key: 'itens',
        eyebrow: 'Lançamentos',
        value: String(detail.itens?.length ?? 0),
        footer: revisaoAtual?.totalItens
          ? `${revisaoAtual.totalItens} na importação · ${revisaoAtual.itensConciliados ?? 0} ${revisaoAtual.itensConciliados === 1 ? 'confirmado' : 'confirmados'}`
          : undefined
      }
    ];
  }, [detail, revisaoAtual]);

  const richExportColumns: RichColumn<FaturaItem>[] = [
    { header: 'Descrição', value: (r) => r.descricao, cellStyle: STYLE.DATA_TEXT, width: 36 },
    { header: 'Recebedor', value: (r) => r.recebedorNome, cellStyle: STYLE.DATA_TEXT, width: 24 },
    { header: 'Pagador', value: (r) => r.pagadorNome ?? '—', cellStyle: STYLE.DATA_TEXT, width: 20 },
    { header: 'Data da compra', value: (r) => formatDateBR(r.dataCompra), cellStyle: STYLE.DATA_TEXT, width: 16 },
    { header: 'Valor (R$)', value: signedItemValue, cellStyle: STYLE.DATA_CURRENCY, totalValue: (rows) => rows.reduce((s, r) => s + signedItemValue(r), 0), width: 14 },
    { header: 'Gerou reembolso', value: gerouReembolsoLabel, cellStyle: STYLE.DATA_TEXT, width: 14 },
    { header: 'Recorrente', value: (r) => (r.ehRecorrente ? 'Sim' : 'Não'), cellStyle: STYLE.DATA_TEXT, width: 12 },
    { header: 'Parcela', value: (r) => `${r.numeroParcela}/${r.quantidadeParcelas}`, cellStyle: STYLE.DATA_TEXT, width: 10 },
  ];

  const printColumns: PrintColumn<FaturaItem>[] = [
    { header: 'Descrição', value: (r) => r.descricao },
    { header: 'Recebedor', value: (r) => r.recebedorNome },
    { header: 'Pagador', value: (r) => r.pagadorNome ?? '—' },
    { header: 'Data', value: (r) => formatDateBR(r.dataCompra) },
    // Estorno abate o total: o total do PDF bate com o "Total da fatura" do cabeçalho.
    { header: 'Valor (R$)', value: (r) => formatCurrencyBRL(faturaItemAmount(r)), align: 'right', totalValue: (rows) => formatCurrencyBRL(rows.reduce((s, r) => s + faturaItemAmount(r), 0)) },
    { header: 'Gerou reembolso', value: gerouReembolsoLabel },
    { header: 'Recorrente', value: (r) => (r.ehRecorrente ? 'Sim' : 'Não') },
  ];

  async function fetchAllItems(): Promise<FaturaItem[]> {
    if (!id) return [];
    // 1000 é o máximo que o backend aceita por página; faturas maiores vêm em várias páginas.
    return loadAllItems((page) => financeiroApi.faturas.listarItens(id, { page, pageSize: 1000, ...itensFiltrosParams }));
  }

  async function handleXlsxExport() {
    if (!detail) return;
    const rows = await fetchAllItems();
    downloadRichExport({ title: `Fatura ${detail.cartaoNome} — ${formatMonthYearBR(detail.competencia)}`, filename: 'fatura-itens', sheetName: 'Itens', columns: richExportColumns, rows, showTotals: true });
  }

  async function handlePdfExport() {
    if (!detail) return;
    try {
      const rows = await fetchAllItems();
      if (prefersCompactReport()) {
        openMobilePrintReport({
          title: `Fatura ${detail.cartaoNome} — ${formatMonthYearBR(detail.competencia)}`,
          rows,
          dateValue: (r) => r.dataCompra,
          descriptionValue: (r) => r.descricao,
          subtitleValue: (r) => r.recebedorNome,
          signedValue: signedItemValue,
        });
      } else {
        openPrintReport({
          title: `Fatura ${detail.cartaoNome} — ${formatMonthYearBR(detail.competencia)}`,
          summary: [
            { label: 'Total da fatura', value: formatCurrencyBRL(detail.valorTotal), type: 'neg' },
          ],
          columns: printColumns, rows, showTotals: true,
          groupByDate: true,
          dateValue: (r) => r.dataCompra,
          signedValue: signedItemValue,
        });
      }
    } catch {
      // falha ao buscar os itens já é notificada pelo interceptor HTTP
    }
  }

  if (isLoading) return <PageState state="loading" title="Carregando fatura..." />;
  if (!detail) return <PageState state="error" title="Falha ao carregar fatura" subtitle={errorMessage ?? 'Fatura não encontrada.'} />;

  const paymentPending = detail.statusCodigo === 'ABERTA' || detail.statusCodigo === 'FECHADA';
  const canSubmitPayment = paymentValues.dataPagamento.trim() !== '' && paymentValues.contaBancariaPagamentoId.trim() !== '';

  return (
    <div className="space-y-7 animate-in fade-in slide-in-from-bottom-4 duration-700">

      {/* Header: voltar ao lado do título, status na linha de contexto e ações do mesmo tamanho. */}
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <Link
            to="/faturas"
            aria-label="Voltar para faturas"
            className="mt-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-on-surface/12 bg-surface-container text-on-surface hover:bg-surface-container-high"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-xl leading-none">arrow_back</span>
          </Link>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">
                Fatura de cartão · {formatMonthYearBR(detail.competencia)}
              </p>
              <StatusBadge tone={statusBadgeTone(detail.statusCodigo)} label={detail.statusNome} />
            </div>
            <h1 className="truncate font-headline text-2xl font-bold text-on-surface">{detail.cartaoNome}</h1>
          </div>
        </div>
        {/* No celular as ações ficam empilhadas em largura total (duas colunas a partir de 420 px); nunca sobra um botão sozinho. */}
        <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 sm:flex sm:justify-end">
          <Button
            to={`/faturas/${id}/conciliar`}
            variant="secondary"
            size="md"
            className={detail.statusCodigo === 'PAGA' || !ehAdmin ? 'min-[420px]:col-span-2' : ''}
            icon={<span aria-hidden="true" className="material-symbols-outlined text-lg">fact_check</span>}
          >
            Revisar importação
          </Button>
          {ehAdmin && detail.statusCodigo === 'ABERTA' && (
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={saving}
              loading={fecharMutation.isPending}
              onClick={() => setConfirmFechar(true)}
              icon={<span aria-hidden="true" className="material-symbols-outlined text-lg">lock</span>}
            >
              Fechar fatura
            </Button>
          )}
          {ehAdmin && detail.statusCodigo === 'FECHADA' && (
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={saving}
              loading={reabrirMutation.isPending}
              onClick={() => reabrirMutation.mutate()}
              icon={<span aria-hidden="true" className="material-symbols-outlined text-lg">lock_open</span>}
            >
              Reabrir fatura
            </Button>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={confirmFechar}
        title="Fechar esta fatura?"
        body="Depois de fechada, a fatura não recebe novas compras e a conta a pagar da fatura é gerada com o valor atual. Dá para reabrir depois."
        icon="lock"
        confirmLabel="Fechar fatura"
        loading={fecharMutation.isPending}
        confirmDisabled={codigoFechamento.trim() !== '' && !analisarCodigoPagamento(codigoFechamento.trim()).ok}
        onClose={() => setConfirmFechar(false)}
        onConfirm={() => {
          const analise = codigoFechamento.trim() ? analisarCodigoPagamento(codigoFechamento.trim()) : null;
          setConfirmFechar(false);
          fecharMutation.mutate(analise?.ok ? analise.valor.codigo : null);
        }}
      >
        <CodigoPagamentoField
          value={codigoFechamento}
          onChange={setCodigoFechamento}
          referencia={{ valor: detail.valorTotal, vencimento: detail.dataVencimento }}
          inputClassName="h-10 rounded-xl border border-on-surface/12 bg-surface px-3 text-sm text-on-surface"
          ajuda="Opcional: linha digitável, código de barras ou Pix copia e cola da fatura."
        />
      </ConfirmDialog>

      <FaturaCodigoPagamentoCard
        fatura={detail}
        onAtualizada={(response) => {
          queryClient.setQueryData(['faturas', 'detail', id], (old: typeof data) => ({ ...old, detail: response }));
          invalidateRelated();
        }}
      />

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpiCards.map((card) => (
          <div
            key={card.key}
            className="rounded-2xl border border-on-surface/6 bg-surface-container-low p-4"
          >
            <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">{card.eyebrow}</p>
            <p className="mt-1 font-headline text-xl font-bold text-on-surface">
              {card.value}
            </p>
            {card.footer ? (
              <p className="mt-0.5 text-xs text-on-surface-variant" data-testid={card.key === 'valor' ? 'fatura-conferencia' : undefined}>{card.footer}</p>
            ) : null}
          </div>
        ))}
      </div>

      {/* Importar o arquivo do banco direto nesta fatura (a fatura já é enviada como destino). */}
      <ImportarFaturaDropzone faturaId={id} variant="compacta" />

      {/* Error */}
      {errorMessage ? (
        <div className="flex items-center gap-3 rounded-2xl border border-error/20 bg-error/10 p-4 text-error">
          <span className="material-symbols-outlined shrink-0" style={{ fontVariationSettings: "'FILL' 1" }}>warning</span>
          <p className="text-sm font-bold">{errorMessage}</p>
        </div>
      ) : null}

      {/* Payment section */}
      <div className="rounded-2xl border border-on-surface/6 bg-surface-container-low p-6">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">
              {paymentPending ? 'Pagamento pendente' : 'Pagamento registrado'}
            </p>
            <h2 className="mt-1 font-headline text-lg font-bold text-on-surface">
              {paymentPending ? 'Registrar pagamento' : 'Resumo do pagamento'}
            </h2>
            <p className="mt-0.5 text-sm text-on-surface-variant">
              {detail.statusCodigo === 'FECHADA'
                ? 'Fatura fechada. Novos lançamentos desta competência são redirecionados para a fatura do próximo mês. Registre o pagamento para quitá-la.'
                : paymentPending
                  ? 'Informe a data, a conta bancária e uma observação opcional para registrar a saída do caixa.'
                  : 'A fatura já foi liquidada. Dados do pagamento registrado abaixo.'}
            </p>
          </div>
          <StatusBadge tone={statusBadgeTone(detail.statusCodigo)} label={detail.statusNome} />
        </div>

        {paymentPending ? (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">
                  Data de pagamento
                </label>
                <DateInput
                  ariaLabel="Data de pagamento"
                  value={paymentValues.dataPagamento}
                  onChange={(value) => setPaymentValues((c) => ({ ...c, dataPagamento: value }))}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">
                  Conta bancária
                </label>
                <ComboBox
                  aria-label="Conta bancária"
                  value={paymentValues.contaBancariaPagamentoId}
                  options={contaOptions}
                  placeholder="Selecionar conta..."
                  onChange={(value) => setPaymentValues((c) => ({ ...c, contaBancariaPagamentoId: value }))}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">
                  Observação (opcional)
                </label>
                <input
                  type="text"
                  aria-label="Observação"
                  value={paymentValues.observacao}
                  placeholder="Notas sobre o pagamento..."
                  onChange={(e) => setPaymentValues((c) => ({ ...c, observacao: e.target.value }))}
                  className="h-control-lg w-full rounded-xl bg-surface-container px-4 font-medium text-on-surface ring-1 ring-on-surface/5 outline-none placeholder:text-outline/50 focus:ring-2 focus:ring-primary/40"
                />
              </div>
            </div>
            {ehAdmin ? (
              <Button
                type="button"
                variant="primary"
                size="lg"
                disabled={!canSubmitPayment || saving}
                loading={saving}
                onClick={() => pagarMutation.mutate()}
              >
                Confirmar pagamento
              </Button>
            ) : (
              <p className="text-sm text-on-surface-variant">Só administradores da família registram o pagamento da fatura.</p>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                { label: 'Data do pagamento', value: detail.dataPagamento ? formatDateBR(detail.dataPagamento) : '—' },
                { label: 'Conta bancária', value: detail.contaBancariaPagamentoNome ?? 'Não informada' },
                { label: 'Observação', value: detail.observacao?.trim() || 'Sem observações registradas.' }
              ].map((row) => (
                <div key={row.label} className="rounded-xl border border-on-surface/5 bg-surface-container p-4">
                  <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">{row.label}</p>
                  <p className="mt-1 text-sm font-bold text-on-surface">{row.value}</p>
                </div>
              ))}
            </div>
            {ehAdmin ? (
              <Button
                type="button"
                variant="danger"
                size="sm"
                disabled={saving}
                loading={saving}
                onClick={() => setConfirmEstorno(true)}
              >
                Estornar pagamento
              </Button>
            ) : null}
          </div>
        )}
      </div>

      {/* Items table */}
      <div className="rounded-2xl border border-on-surface/6 bg-surface-container-low p-3 sm:p-6">
        <div className="mb-3 flex items-center justify-between gap-2 sm:mb-5">
          <div className="min-w-0">
            <p className="hidden text-[10px] font-black uppercase tracking-widest text-on-surface-variant sm:block">Lançamentos do ciclo</p>
            <h2 className="truncate font-headline text-base font-bold text-on-surface sm:mt-1 sm:text-lg">
              <span className="hidden sm:inline">Itens vinculados a esta fatura</span>
              <span className="sm:hidden">Itens da fatura</span>
              <span className="font-semibold text-on-surface-variant"> · {itensData?.totalItems ?? detail.itens?.length ?? 0}</span>
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button type="button" onClick={() => void handleXlsxExport()} title="Exportar XLSX" className="h-9 rounded-xl border border-on-surface/5 bg-surface-container px-2.5 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant transition-all hover:bg-surface-container-high hover:text-on-surface">XLSX</button>
            <button type="button" onClick={() => void handlePdfExport()} title="Exportar PDF" className="h-9 rounded-xl border border-on-surface/5 bg-surface-container px-2.5 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant transition-all hover:bg-surface-container-high hover:text-on-surface">PDF</button>
          </div>
        </div>

        <FaturaItensFiltros
          filtros={itensFiltros}
          onChange={(mudancas: Partial<ItensFiltros>) => atualizarItensQuery({ ...mudancas, page: 1 })}
          recebedorOptions={pagadorOptions}
          pagadorOptions={pagadorOptions}
        />

        <AppDataTable<FaturaItem>
          rowKey={(record) => record.ehEstorno ? `${record.contaPagarId}_estorno` : record.contaPagarId}
          onRowClick={(record) => abrirItem(record.contaPagarId)}
          sort={toTableSort(itemsSortBy, itemsSortBy ? itemsSortDirection : undefined)}
          loading={loadingItens}
          selection={selecaoItens}
          mobileDayGroups={{ getDate: (record) => record.dataCompra, enabled: !itemsSortBy || itemsSortBy === 'dataCompra' }}
          renderMobileCard={(record, { selected, selectionMode, onToggleSelect, showDate }) => (
            <FaturaItemMobileCard
              item={record}
              selected={selected}
              selectionMode={selectionMode}
              onToggleSelect={onToggleSelect}
              showDate={showDate}
              statusLabel={faturaItemStatusLabel(record)}
              onAbrir={() => abrirItem(record.contaPagarId)}
              onAbrirReembolso={() => abrirReembolso(record)}
            />
          )}
          dataSource={itensData?.items ?? []}
          pagination={{
            current: itemsPage,
            pageSize: itemsPageSize,
            total: itensData?.totalItems ?? detail.itens?.length ?? 0,
            onChange: (page, size) => atualizarItensQuery({ page, pageSize: size })
          }}
          onTableChange={handleItensTableChange}
          columns={[
            {
              title: 'Descrição',
              dataIndex: 'descricao',
              key: 'descricao',
              sorter: true,
              mobileRole: 'title',
              render: (value, record) => (
                <div>
                  {/* PRD-01: compra cancelada + linha de estorno (valor negativo) somam zero, como no total da fatura. */}
                  <p className={`font-bold ${record.ehEstorno ? 'text-primary' : record.statusCodigo === 'CANCELADA' ? 'text-on-surface-variant line-through' : 'text-on-surface'}`}>{String(value)}</p>
                  <p className="text-xs text-on-surface-variant">
                    {record.ehEstorno ? 'Crédito de estorno' : record.statusCodigo === 'CANCELADA' ? 'Compra cancelada' : record.quantidadeParcelas > 1 ? 'Compra parcelada' : 'Lançamento avulso'}
                  </p>
                </div>
              )
            },
            { title: 'Recebedor', dataIndex: 'recebedorNome', key: 'recebedorNome', sorter: true, mobileRole: 'subtitle' },
            {
              title: 'Pagador',
              dataIndex: 'pagadorNome',
              key: 'pagadorNome',
              sorter: true,
              render: (value) => <span className="text-sm text-on-surface-variant">{value ?? '—'}</span>
            },
            {
              title: 'Data da compra',
              dataIndex: 'dataCompra',
              key: 'dataCompra',
              sorter: true,
              mobileRole: 'date',
              render: (value) => formatDateBR(String(value))
            },
            {
              title: 'Valor',
              dataIndex: 'valorLiquido',
              key: 'valorLiquido',
              sorter: true,
              mobileRole: 'value',
              render: (value, record) => (
                <span className={`font-bold ${record.ehEstorno ? 'text-primary' : ''}`}>
                  {formatCurrencyBRL(Number(value))}
                </span>
              )
            },
            {
              // O status dos itens é sempre "em fatura": a coluna útil aqui é se o item gerou reembolso.
              title: 'Gerou reembolso',
              dataIndex: 'gerouReembolso',
              key: 'gerouReembolso',
              sorter: false,
              render: (_value, record) => record.gerouReembolso && !record.ehEstorno ? (
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); abrirReembolso(record); }}
                  onKeyDown={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-xs font-bold text-primary hover:bg-primary/20"
                  title="Abrir o reembolso (conta a receber)"
                  aria-label={`Abrir reembolso de ${record.descricao}`}
                >
                  Sim
                  <span className="material-symbols-outlined text-[12px]" aria-hidden="true">open_in_new</span>
                </button>
              ) : (
                <span className="text-xs text-on-surface-variant">Não</span>
              )
            },
            {
              title: 'Recorrente',
              dataIndex: 'ehRecorrente',
              key: 'ehRecorrente',
              sorter: false,
              render: (_value, record) => record.ehRecorrente ? (
                <span
                  className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-xs font-bold text-primary"
                  title="Compra recorrente (gerada por uma regra de recorrência)"
                >
                  <span className="material-symbols-outlined text-[12px]" aria-hidden="true">autorenew</span>
                  Sim
                </span>
              ) : (
                <span className="text-xs text-on-surface-variant">Não</span>
              )
            },
            {
              title: 'Parcela',
              key: 'parcela',
              sorter: false,
              render: (_value, record) => (
                <span className="text-xs font-bold text-on-surface-variant">
                  {record.numeroParcela}/{record.quantidadeParcelas}
                </span>
              )
            },
          ]}
          emptyMessage="Nenhum item encontrado para esta fatura."
        />
        <BarraLote
          quantidade={itensSelecionados.length}
          rotulo="itens da fatura"
          onLimpar={limparItens}
          acoes={[
            { key: 'alterar_categoria', label: 'Alterar categoria', icon: 'label', onClick: () => setEscolhendoCategoria(true) },
            { key: 'remover_da_fatura', label: 'Remover da fatura', icon: 'link_off', onClick: () => setLoteItens({ acao: 'remover_da_fatura', alvos: itensSelecionados }) },
            { key: 'excluir', label: 'Excluir itens', icon: 'delete', variant: 'danger', onClick: () => setLoteItens({ acao: 'excluir', alvos: itensSelecionados }) }
          ]}
        />
      </div>
      {id ? <HistoricoAuditoria tipo="faturas" id={id} /> : null}
      <EscolherCategoriaDialog
        open={escolhendoCategoria}
        quantidade={itensSelecionados.length}
        carregarOpcoes={carregarCategorias}
        onClose={() => setEscolhendoCategoria(false)}
        onEscolher={(contaGerencialId) => {
          setEscolhendoCategoria(false);
          setLoteItens({ acao: 'alterar_categoria', alvos: itensSelecionados, contaGerencialId });
        }}
      />
      <LoteDialog
        open={loteItens !== null && loteItens.alvos.length > 0}
        titulo={{ excluir: 'Excluir itens da fatura', alterar_categoria: 'Alterar categoria', remover_da_fatura: 'Remover da fatura' }[loteItens?.acao ?? 'excluir']}
        acao={{ excluir: 'Excluir', alterar_categoria: 'Alterar', remover_da_fatura: 'Remover' }[loteItens?.acao ?? 'excluir']}
        confirmVariant={loteItens?.acao === 'alterar_categoria' ? 'primary' : 'danger'}
        rotulos={(loteItens?.alvos ?? []).map(rotuloItem)}
        executar={(simular) => loteApi.executar(
          'contas-pagar',
          (loteItens?.alvos ?? []).map((alvo) => ({
            acao: loteItens!.acao,
            id: alvo.contaPagarId,
            dados: loteItens!.contaGerencialId ? { contaGerencialId: loteItens!.contaGerencialId } : undefined
          })),
          { simular }
        )}
        onClose={() => setLoteItens(null)}
        onConcluido={loteItensConcluido}
      />
      <ConfirmDialog
        open={confirmEstorno}
        title="Estornar pagamento da fatura?"
        body="O pagamento registrado será desfeito e a fatura volta a ficar pendente. A saída do caixa também é removida."
        icon="undo"
        confirmLabel="Estornar pagamento"
        confirmVariant="danger"
        loading={estornarMutation.isPending}
        onClose={() => setConfirmEstorno(false)}
        onConfirm={() => estornarMutation.mutate(undefined, { onSettled: () => setConfirmEstorno(false) })}
      />
    </div>
  );
}
