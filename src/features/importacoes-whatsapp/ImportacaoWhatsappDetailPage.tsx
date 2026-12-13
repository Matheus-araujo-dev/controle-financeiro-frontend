import { useEffect, useMemo, useState } from 'react';
import { formatForeignCurrency } from '../../shared/format';
import type { RevisarItemImportadoPayload } from '../../types/importacoes-whatsapp';
import { Button, Card, Checkbox, Input, Modal, Select, Space, Tag, Typography } from 'antd';
import { CheckOutlined, CloseOutlined } from '@ant-design/icons';
import { useNavigate, useParams } from 'react-router-dom';
import { isAxiosError } from 'axios';
import { AppDataTable } from '../../components/data/AppDataTable';
import { IconActionButton } from '../../components/data/IconActionButton';
import { DateInput } from '../../components/forms/DateInput';
import { ListSummaryCards } from '../../components/data/ListSummaryCards';
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';
import { pluralize } from '../../shared/format';
import { PageState } from '../../components/states/PageState';
import { cadastrosApi } from '../../services/http/cadastros-api';
import { getApiErrorMessage, getApiFieldErrors } from '../../services/http/api-error';
import { importacoesWhatsappApi } from '../../services/http/importacoes-whatsapp-api';
import { notify } from '../../store/notification-store';
import { filterContaGerencialLancavel, mapContaGerencialSelectOptionsWithData } from '../../shared/conta-gerencial';
import { formatCurrencyBRL } from '../../shared/currency';
import { formatDateBR } from '../../shared/date';
import type { ImportacaoWhatsappDetalhe, ItemImportadoWhatsapp } from '../../types/importacoes-whatsapp';
import { loadAllPages } from '../../shared/load-all-pages';
import { parsePayload } from './suggestion-payload';
import './importacao-review.css';

type SelectOption = {
  label: string;
  value: string;
  data?: {
    membroPadraoId?: string | null;
    membroPadraoNome?: string | null;
  };
};

type CardSelectOption = {
  label: string;
  value: string;
  data: {
    numeroFinal: string;
  };
};

type ImportApprovalDraft = {
  recebedorFaturaId?: string;
  pagadorFaturaId?: string;
  cartaoIds: string[];
};


type ItemReviewDraft = {
  observacao: string;
  descricaoAjustada: string;
  contaGerencialId?: string;
  pagadorId?: string;
  dataVencimentoContaReceber: string;
  gerarContaReceber: boolean;
  marcarComoRecorrente: boolean;
};

function formatPayload(payload: string) {
  try {
    return JSON.stringify(JSON.parse(payload), null, 2);
  } catch {
    return payload;
  }
}

/** Item de compra de cartão só pode ser confirmado com conta, pagador e (se a receber sem data) vencimento. */
function podeConfirmarItem(record: ItemImportadoWhatsapp, draft: ItemReviewDraft) {
  if (record.tipoSugestaoCodigo !== 'COMPRA_CARTAO') return true;
  const payload = parsePayload(record.payloadSugeridoJson);
  if (!draft.contaGerencialId || !draft.pagadorId) return false;
  if (draft.gerarContaReceber && !payload?.dataVencimento && draft.dataVencimentoContaReceber.trim() === '') return false;
  return true;
}

function buildConfirmRequest(record: ItemImportadoWhatsapp, draft: ItemReviewDraft): RevisarItemImportadoPayload {
  const payload = parsePayload(record.payloadSugeridoJson);
  const cartao = record.tipoSugestaoCodigo === 'COMPRA_CARTAO';
  return {
    observacao: draft.observacao.trim() === '' ? null : draft.observacao.trim(),
    descricaoAjustada: cartao && draft.descricaoAjustada.trim() !== '' ? draft.descricaoAjustada.trim() : null,
    contaGerencialId: cartao ? draft.contaGerencialId ?? null : null,
    pagadorId: cartao ? draft.pagadorId ?? null : null,
    dataVencimentoContaReceber:
      cartao && draft.gerarContaReceber && !payload?.dataVencimento && draft.dataVencimentoContaReceber.trim() !== ''
        ? draft.dataVencimentoContaReceber
        : null,
    gerarContaReceber: cartao ? draft.gerarContaReceber : false,
    marcarComoRecorrente: cartao ? draft.marcarComoRecorrente : false
  };
}

type DraftTextInputProps = {
  value: string;
  placeholder: string;
  className?: string;
  onCommit: (value: string) => void;
};

/**
 * Campo de texto do rascunho de revisão com estado local: digitar não re-renderiza a
 * página nem a tabela inteira; o valor vai para o rascunho ao sair do campo ou com Enter.
 */
function DraftTextInput({ value, placeholder, className, onCommit }: DraftTextInputProps) {
  const [local, setLocal] = useState(value);
  const [origem, setOrigem] = useState(value);
  if (origem !== value) {
    setOrigem(value);
    setLocal(value);
  }

  function commit() {
    if (local !== value) onCommit(local);
  }

  return (
    <Input
      size="small"
      className={className}
      value={local}
      placeholder={placeholder}
      onChange={(event) => setLocal(event.target.value)}
      onBlur={commit}
      onPressEnter={commit}
    />
  );
}

function buildInitialDraft(record: ItemImportadoWhatsapp): ItemReviewDraft {
  const payload = parsePayload(record.payloadSugeridoJson);

  return {
    observacao: record.observacao ?? '',
    descricaoAjustada: record.descricaoAjustada ?? record.predicao?.descricaoAjustada ?? payload?.descricao ?? '',
    contaGerencialId: record.contaGerencialId ?? record.predicao?.contaGerencialId ?? undefined,
    pagadorId: record.pagadorId ?? record.predicao?.pagadorId ?? undefined,
    dataVencimentoContaReceber: payload?.dataVencimento ?? '',
    gerarContaReceber: record.contaReceberId !== null || record.predicao?.gerarContaReceber === true,
    marcarComoRecorrente: record.marcarComoRecorrente || record.predicao?.marcarComoRecorrente === true
  };
}

function normalizeMatchingText(value?: string | null) {
  return (value ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

function buildCardOptions(cards: Array<{ id: string; nome: string; numeroFinal: string }>): CardSelectOption[] {
  return cards.map((card) => ({
    label: `${card.nome} • final ${card.numeroFinal}`,
    value: card.id,
    data: {
      numeroFinal: card.numeroFinal
    }
  }));
}

function buildImportApprovalDraft(
  importacao: ImportacaoWhatsappDetalhe,
  peopleOptions: SelectOption[],
  cardOptions: CardSelectOption[],
  current?: ImportApprovalDraft
): ImportApprovalDraft {
  const confirmedCardItems = importacao.itens.filter(
    (item) => item.tipoSugestaoCodigo === 'COMPRA_CARTAO' && item.statusCodigo === 'CONFIRMADO'
  );

  if (confirmedCardItems.length === 0) {
    return current ?? { cartaoIds: [] };
  }

  const payloads = confirmedCardItems.map((item) => parsePayload(item.payloadSugeridoJson));

  const resolvedCardIds = Array.from(
    new Set(
      payloads
        .map((payload) => {
          if (payload?.cartaoFinal) {
            return cardOptions.find((option) => option.data.numeroFinal === payload.cartaoFinal)?.value;
          }

          if (cardOptions.length === 1) {
            return cardOptions[0]?.value;
          }

          return undefined;
        })
        .filter((value): value is string => Boolean(value))
    )
  );

  const pagadorIds = Array.from(
    new Set(confirmedCardItems.map((item) => item.pagadorId).filter((value): value is string => Boolean(value)))
  );

  const emissoresNormalizados = Array.from(
    new Set(payloads.map((payload) => normalizeMatchingText(payload?.emissor)).filter((value) => value.length > 0))
  );

  const recebedorCandidates = peopleOptions.filter((option) => {
    const nome = normalizeMatchingText(option.label);
    return emissoresNormalizados.some((emissor) => nome.includes(emissor) || emissor.includes(nome));
  });

  return {
    recebedorFaturaId:
      current?.recebedorFaturaId ??
      (recebedorCandidates.length === 1 ? recebedorCandidates[0].value : undefined),
    pagadorFaturaId:
      current?.pagadorFaturaId ??
      (pagadorIds.length === 1 ? pagadorIds[0] : undefined),
    cartaoIds: current?.cartaoIds?.length ? current.cartaoIds : resolvedCardIds
  };
}

function getReviewErrorMessage(error: unknown) {
  const firstFieldError = Object.values(getApiFieldErrors(error))
    .flat()
    .find((message) => message.trim().length > 0);

  return firstFieldError ?? getApiErrorMessage(error);
}

function isImportApproved(detail: ImportacaoWhatsappDetalhe) {
  return detail.statusCodigo === 'CONFIRMADO';
}

function getReviewStatusColor(statusCodigo: string) {
  switch (statusCodigo) {
    case 'CONFIRMADO':
      return 'green' as const;
    case 'REJEITADO':
      return 'red' as const;
    default:
      return 'gold' as const;
  }
}

function getPredictionStatusColor(statusCodigo: string | null) {
  switch (statusCodigo) {
    case 'PREVISTO':
      return 'green' as const;
    case 'SUBSTITUIDO':
      return 'default' as const;
    default:
      return 'default' as const;
  }
}

function getPredictionSourceLabel(record: ItemImportadoWhatsapp) {
  if (!record.predicao) {
    return null;
  }

  return record.predicao.quantidadeOcorrencias > 0 ? 'Histórico' : 'Sugestão automática';
}

function getSuggestionTypeMeta(record: ItemImportadoWhatsapp) {
  switch (record.tipoSugestaoCodigo) {
    case 'COMPRA_CARTAO':
      return { label: 'Cartão', color: 'magenta' as const };
    case 'ITEM_EXTRATO':
      return { label: 'Extrato', color: 'orange' as const };
    default:
      return { label: record.tipoSugestaoNome, color: 'default' as const };
  }
}

function renderReviewRecordSummary(
  record: ItemImportadoWhatsapp,
  draft: ItemReviewDraft,
  onOpenRawPayload: (payload: string) => void
) {
  const payload = parsePayload(record.payloadSugeridoJson);

  if (!payload) {
    return (
      <div className="review-row-summary">
        <Typography.Text type="secondary">Payload não estruturado.</Typography.Text>
        <Button type="link" size="small" style={{ paddingInline: 0, width: 'fit-content' }} onClick={() => onOpenRawPayload(record.payloadSugeridoJson)}>
          Ver payload bruto
        </Button>
      </div>
    );
  }

  const effectiveDescription = draft.descricaoAjustada.trim() || payload.descricao || record.tipoSugestaoNome;
  const compactMeta: string[] = [];

  if (payload.emissor) {
    compactMeta.push(payload.emissor);
  }
  if (payload.portador) {
    compactMeta.push(`Portador ${payload.portador}`);
  }
  if (payload.cartaoFinal) {
    compactMeta.push(`Final ${payload.cartaoFinal}`);
  }
  if (payload.parcela) {
    compactMeta.push(`Parcela ${payload.parcela}`);
  }
  if (payload.periodoInicio && payload.periodoFim) {
    compactMeta.push(`${payload.periodoInicio} a ${payload.periodoFim}`);
  }

  return (
    <div className="review-row-summary">
      <div className="review-row-summary__headline">
        <Typography.Text strong ellipsis={{ tooltip: effectiveDescription }}>
          {effectiveDescription}
        </Typography.Text>
        {payload.ehEstorno ? <Tag color="purple">Estorno</Tag> : null}
      </div>

      <Space wrap size={[8, 8]}>
        {payload.valor !== undefined && payload.valor !== null ? <Tag color="gold">{formatCurrencyBRL(payload.valor)}</Tag> : null}
        {payload.dataIdentificada ? <Tag>{formatDateBR(payload.dataIdentificada)}</Tag> : null}
        {payload.dataVencimento ? <Tag color="default">Vence {formatDateBR(payload.dataVencimento)}</Tag> : null}
        {payload.tipoMovimentacaoSugerido ? (
          <Tag color={payload.tipoMovimentacaoSugerido === 'Entrada' ? 'green' : 'volcano'}>{payload.tipoMovimentacaoSugerido}</Tag>
        ) : null}
      </Space>

      {compactMeta.length > 0 ? (
        <Typography.Text className="review-row-summary__meta" type="secondary">
          {compactMeta.join(' • ')}
        </Typography.Text>
      ) : null}

      {payload.descricao && effectiveDescription !== payload.descricao ? (
        <Typography.Text className="review-row-summary__meta" type="secondary">
          Original: {payload.descricao}
        </Typography.Text>
      ) : null}

      {payload.moedaOrigem ? (
        <Typography.Text className="review-row-summary__meta" type="secondary">
          Moeda origem: {payload.moedaOrigem}
          {payload.valorMoedaOrigem !== undefined && payload.valorMoedaOrigem !== null
            ? ` (${formatForeignCurrency(payload.valorMoedaOrigem, payload.moedaOrigem)})`
            : ''}
          {payload.cotacao !== undefined && payload.cotacao !== null ? ` • Cotação R$ ${new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(payload.cotacao)} por ${payload.moedaOrigem}` : ''}
        </Typography.Text>
      ) : null}

      <Button
        type="link"
        size="small"
        style={{ paddingInline: 0, width: 'fit-content' }}
        onClick={() => onOpenRawPayload(record.payloadSugeridoJson)}
      >
        Ver payload bruto
      </Button>
    </div>
  );
}

export function ImportacaoWhatsappDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [baixandoDocumento, setBaixandoDocumento] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>();
  const [detail, setDetail] = useState<ImportacaoWhatsappDetalhe>();
  const [selectedPayload, setSelectedPayload] = useState<string>();
  const [contasGerenciaisOptions, setContasGerenciaisOptions] = useState<SelectOption[]>([]);
  const [pagadorOptions, setPagadorOptions] = useState<SelectOption[]>([]);
  const [recebedorOptions, setRecebedorOptions] = useState<SelectOption[]>([]);
  const [cartaoOptions, setCartaoOptions] = useState<CardSelectOption[]>([]);
  const [approvalDraft, setApprovalDraft] = useState<ImportApprovalDraft>({ cartaoIds: [] });
  const [itemDrafts, setItemDrafts] = useState<Record<string, ItemReviewDraft>>({});
  const [localSearch, setLocalSearch] = useState('');
  const [localStatus, setLocalStatus] = useState<string>();
  // Salvamento e erro por linha (UX-W-23): confirmar um item não trava nem esconde os demais.
  const [savingIds, setSavingIds] = useState<ReadonlySet<string>>(new Set());
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [confirmandoAcao, setConfirmandoAcao] = useState<'reprocessar' | 'reabrir' | null>(null);
  const [confirmandoLote, setConfirmandoLote] = useState(false);

  const filteredItems = useMemo(() => {
    if (!detail) return [];

    let items = detail.itens;
    if (localStatus) {
      items = items.filter((item) => item.statusCodigo === localStatus);
    }
    if (localSearch) {
      const term = localSearch.toLowerCase();
      items = items.filter((item) => {
        const payload = parsePayload(item.payloadSugeridoJson);
        const description = item.descricaoAjustada || payload?.descricao || item.tipoSugestaoNome;
        const date = payload?.dataIdentificada || '';
        const value = payload?.valor != null ? String(payload.valor) : '';

        return description.toLowerCase().includes(term) || value.includes(term) || date.includes(term);
      });
    }

    return items;
  }, [detail, localSearch, localStatus]);

  const statusSummaryItems = useMemo(() => {
    if (!detail) {
      return [];
    }

    return [
      { key: 'SUGERIDO', label: 'Sugerido', tone: 'warning' as const },
      { key: 'CONFIRMADO', label: 'Confirmado', tone: 'success' as const },
      { key: 'REJEITADO', label: 'Rejeitado', tone: 'danger' as const }
    ].map((group) => {
      const items = detail.itens.filter((item) => item.statusCodigo === group.key);
      const total = items.reduce((sum, item) => sum + (parsePayload(item.payloadSugeridoJson)?.valor ?? 0), 0);

      return {
        key: group.key,
        label: group.label,
        value: formatCurrencyBRL(total),
        caption: pluralize(items.length, 'item', 'itens'),
        tone: group.tone
      };
    });
  }, [detail]);

  useEffect(() => {
    async function loadData(importacaoId: string) {
      setLoading(true);
      setErrorMessage(undefined);

      try {
        const [importacao, contasGerenciais, responsaveis, cartoes] = await Promise.all([
          importacoesWhatsappApi.obterPorId(importacaoId),
          loadAllPages((page) => cadastrosApi.contasGerenciais.listar({
            page,
            pageSize: 200,
            search: '',
            tipo: 'Despesa',
            aceitaLancamentos: true,
            ativo: true
          })),
          loadAllPages((page) => cadastrosApi.pessoas.listar({
            page,
            pageSize: 200,
            search: '',
            ativo: true,
            ehPagador: true
          })),
          loadAllPages((page) => cadastrosApi.cartoes.listar({
            page,
            pageSize: 200,
            search: '',
            ativo: true
          }))
        ]);

        const peopleOptions = responsaveis.items.map((item) => ({
          label: item.nome,
          value: item.id
        }));
        const builtCardOptions = buildCardOptions(cartoes.items);

        setDetail(importacao);
        setItemDrafts(
          Object.fromEntries(importacao.itens.map((item) => [item.id, buildInitialDraft(item)]))
        );
        setContasGerenciaisOptions(mapContaGerencialSelectOptionsWithData(filterContaGerencialLancavel(contasGerenciais.items)));
        setPagadorOptions(peopleOptions);
        setRecebedorOptions(peopleOptions);
        setCartaoOptions(builtCardOptions);
        setApprovalDraft(buildImportApprovalDraft(importacao, peopleOptions, builtCardOptions));
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : 'Falha ao carregar a importação.');
      } finally {
        setLoading(false);
      }
    }

    if (!id) {
      setLoading(false);
      setErrorMessage('Importação não informada.');
      return;
    }

    void loadData(id);
  }, [id]);

  function getDraft(record: ItemImportadoWhatsapp) {
    return itemDrafts[record.id] ?? buildInitialDraft(record);
  }

  function updateDraft(itemId: string, changes: Partial<ItemReviewDraft>) {
    setItemDrafts((current) => ({
      ...current,
      [itemId]: {
        ...current[itemId],
        ...changes
      }
    }));
  }

  async function executeReviewAction(
    action: () => Promise<ImportacaoWhatsappDetalhe>,
    itemId?: string,
    successNotification?: {
      title: string;
      description?: string;
    }
  ) {
    setSaving(true);
    setErrorMessage(undefined);

    try {
      const updated = await action();
      setDetail(updated);
      setItemDrafts((current) =>
        Object.fromEntries(
          updated.itens.map((item) => [
            item.id,
            item.id === itemId ? buildInitialDraft(item) : current[item.id] ?? buildInitialDraft(item)
          ])
        )
      );
      setApprovalDraft((current) => buildImportApprovalDraft(updated, recebedorOptions, cartaoOptions, current));
      if (successNotification) {
        notify('success', successNotification.title, successNotification.description);
      }
    } catch (error) {
      setErrorMessage(getReviewErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  function applyUpdatedDetail(updated: ImportacaoWhatsappDetalhe, itemId: string) {
    setDetail(updated);
    setItemDrafts((current) =>
      Object.fromEntries(
        updated.itens.map((item) => [item.id, item.id === itemId ? buildInitialDraft(item) : current[item.id] ?? buildInitialDraft(item)])
      )
    );
    setApprovalDraft((current) => buildImportApprovalDraft(updated, recebedorOptions, cartaoOptions, current));
  }

  async function executeItemAction(itemId: string, action: () => Promise<ImportacaoWhatsappDetalhe>) {
    setSavingIds((current) => new Set(current).add(itemId));
    setRowErrors(({ [itemId]: _removed, ...rest }) => rest);
    try {
      applyUpdatedDetail(await action(), itemId);
      return true;
    } catch (error) {
      setRowErrors((current) => ({ ...current, [itemId]: getReviewErrorMessage(error) }));
      return false;
    } finally {
      setSavingIds((current) => {
        const next = new Set(current);
        next.delete(itemId);
        return next;
      });
    }
  }

  async function confirmarProntos(itens: ItemImportadoWhatsapp[]) {
    setConfirmandoLote(false);
    setSaving(true);
    let confirmados = 0;
    for (const item of itens) {
      if (await executeItemAction(item.id, () => importacoesWhatsappApi.confirmarItem(item.id, buildConfirmRequest(item, getDraft(item))))) confirmados += 1;
    }
    setSaving(false);
    const falhas = itens.length - confirmados;
    notify(
      falhas ? 'warning' : 'success',
      `${pluralize(confirmados, 'item confirmado', 'itens confirmados')}`,
      falhas ? `${pluralize(falhas, 'item ficou', 'itens ficaram')} com erro; veja a mensagem na linha.` : undefined
    );
  }

  if (loading) {
    return <PageState state="loading" title="Carregando importação..." />;
  }

  if (!detail) {
    return <PageState state="error" title="Falha ao carregar importação" subtitle={errorMessage ?? 'Falha ao carregar a importação.'} />;
  }

  const importApproved = isImportApproved(detail);
  const allItemsReviewed = detail.itens.length > 0 && detail.itens.every((item) => item.statusCodigo !== 'SUGERIDO');
  const hasConfirmedCardItems = detail.itens.some(
    (item) => item.tipoSugestaoCodigo === 'COMPRA_CARTAO' && item.statusCodigo === 'CONFIRMADO'
  );
  const invoiceClosureCompleted = detail.possuiGeracaoFinanceira ?? false;
  const canCompleteInvoiceClosure = importApproved && hasConfirmedCardItems;
  const itensProntos = importApproved
    ? []
    : detail.itens.filter((item) => item.statusCodigo === 'SUGERIDO' && podeConfirmarItem(item, getDraft(item)));
  // UX-W-23: download com a sessão do usuário; o 404 de arquivo removido pela retenção (90 dias)
  // traz a explicação do backend, mostrada como aviso e não como falha técnica.
  async function baixarDocumentoOriginal() {
    if (!detail) return;
    setBaixandoDocumento(true);
    try {
      await importacoesWhatsappApi.baixarDocumento(detail.id, detail.nomeArquivo ?? detail.caminhoArquivo);
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 404) {
        notify('warning', 'Documento original indisponível', getApiErrorMessage(error));
      } else {
        notify('error', 'Não foi possível baixar o documento', getApiErrorMessage(error));
      }
    } finally {
      setBaixandoDocumento(false);
    }
  }

  const missingInvoiceApprovalData =
    hasConfirmedCardItems &&
    (!approvalDraft.recebedorFaturaId ||
      !approvalDraft.pagadorFaturaId ||
      approvalDraft.cartaoIds.length === 0);

  return (
    <Space orientation="vertical" size={24} style={{ width: '100%' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <Typography.Title level={3} style={{ margin: 0 }}>Revisão de Documento</Typography.Title>
          <Typography.Text type="secondary">
            Importação ({detail.tipoOrigemNome}) submetida por {detail.remetente}
          </Typography.Text>
        </div>
        <Space wrap>
          {!importApproved && allItemsReviewed ? (
            <Button
              size="large"
              loading={saving}
              type="primary"
              disabled={missingInvoiceApprovalData}
              onClick={() =>
                void executeReviewAction(() =>
                  hasConfirmedCardItems
                    ? importacoesWhatsappApi.aprovarImportacao(detail.id, {
                        recebedorFaturaId: approvalDraft.recebedorFaturaId ?? null,
                        pagadorFaturaId: approvalDraft.pagadorFaturaId ?? null,
                        cartaoIds: approvalDraft.cartaoIds
                      })
                    : importacoesWhatsappApi.aprovarImportacao(detail.id)
                )
              }
            >
              Aprovar importação
            </Button>
          ) : null}
          {canCompleteInvoiceClosure ? (
            <Button
              size="large"
              loading={saving}
              disabled={missingInvoiceApprovalData || invoiceClosureCompleted}
              onClick={() =>
                void executeReviewAction(() =>
                  importacoesWhatsappApi.completarFechamentoFatura(detail.id, {
                    recebedorFaturaId: approvalDraft.recebedorFaturaId ?? null,
                    pagadorFaturaId: approvalDraft.pagadorFaturaId ?? null,
                    cartaoIds: approvalDraft.cartaoIds
                  }),
                  undefined,
                  {
                    title: 'Fechamento da fatura concluído',
                    description: 'A materialização financeira foi gerada. Reabra a importação para editar ou refazer esse fechamento.'
                  }
                )
              }
            >
              {invoiceClosureCompleted ? 'Fechamento concluído' : 'Completar fechamento da fatura'}
            </Button>
          ) : null}
          {importApproved ? (
            <Button loading={saving} onClick={() => setConfirmandoAcao('reabrir')}>
              Reabrir para edição
            </Button>
          ) : null}
          {!importApproved ? (
            <Button loading={saving} onClick={() => setConfirmandoAcao('reprocessar')}>
              Reprocessar IA
            </Button>
          ) : null}
          {detail.caminhoArquivo ? (
            <Button loading={baixandoDocumento} onClick={() => void baixarDocumentoOriginal()}>
              Baixar original
            </Button>
          ) : null}
          <Button onClick={() => navigate('/importacoes-whatsapp')}>Voltar à lista</Button>
        </Space>
      </div>

      {errorMessage ? (
        <Card size="small" style={{ borderColor: 'var(--ant-color-error)', backgroundColor: 'var(--ant-color-error-bg)' }}>
          <Typography.Text type="danger">{errorMessage}</Typography.Text>
        </Card>
      ) : null}

      {hasConfirmedCardItems && invoiceClosureCompleted ? (
        <Card size="small" style={{ borderColor: 'var(--ant-color-success)', backgroundColor: 'rgba(63, 255, 139, 0.08)' }}>
          <Typography.Text>
            Fechamento da fatura concluído. Reabra a importação para edição se precisar refazer a materialização.
          </Typography.Text>
        </Card>
      ) : null}

      <Card size="small" className="review-import-card">
        <div className="review-import-card__header">
          <div className="review-import-card__copy">
            <Typography.Text className="review-import-card__eyebrow">Painel de revisão</Typography.Text>
            <Typography.Title level={4} style={{ margin: '6px 0 8px' }}>
              Contexto da importação
            </Typography.Title>
            <Typography.Text type="secondary">
              Arquivo {detail.nomeArquivo ?? 'Mensagem de texto'} • {detail.mimeType ?? 'Texto puro'}
            </Typography.Text>
          </div>

          <div className="review-import-card__actions">
            <Tag color={getReviewStatusColor(detail.statusCodigo)}>{detail.statusNome}</Tag>
            <Typography.Text type="secondary">
              {detail.confiancaExtracao === null ? 'Confiança indisponível' : `Confiança ${Math.round(detail.confiancaExtracao * 100)}%`}
            </Typography.Text>
          </div>
        </div>

        <div className="review-import-card__meta-grid">
          <div className="review-meta-pill">
            <Typography.Text type="secondary">Remetente</Typography.Text>
            <Typography.Text strong>{detail.remetente}</Typography.Text>
          </div>
          <div className="review-meta-pill">
            <Typography.Text type="secondary">Armazenamento</Typography.Text>
            <Typography.Text strong>{detail.caminhoArquivo ? 'Salvo no bucket' : 'Sem arquivo persistido'}</Typography.Text>
          </div>
          <div className="review-meta-pill">
            <Typography.Text type="secondary">Itens gerados</Typography.Text>
            <Typography.Text strong>{pluralize(detail.itens.length, 'item', 'itens')}</Typography.Text>
          </div>
          <div className="review-meta-pill">
            <Typography.Text type="secondary">Ação necessária</Typography.Text>
            <Typography.Text strong>{importApproved ? 'Importação aprovada' : 'Classificar e revisar itens'}</Typography.Text>
          </div>
        </div>

        {detail.textoBruto ? (
          <div className="review-import-card__source">
            <Typography.Text strong>Conteúdo original</Typography.Text>
            <Typography.Paragraph
              style={{ marginBottom: 0, marginTop: 8, whiteSpace: 'pre-wrap' }}
              ellipsis={{ rows: 4, expandable: true, symbol: 'Expandir' }}
            >
              {detail.textoBruto}
            </Typography.Paragraph>
          </div>
        ) : null}

        {detail.mensagemErro ? (
          <div style={{ marginTop: 12 }}>
            <Typography.Text type="danger">Falha reportada na extração: {detail.mensagemErro}</Typography.Text>
          </div>
        ) : null}
      </Card>

      <ListSummaryCards items={statusSummaryItems} />

      {hasConfirmedCardItems ? (
        <Card size="small" className="review-toolbar-card">
          <div className="review-toolbar">
            <div>
              <Typography.Title level={5} style={{ margin: 0 }}>Fechamento da fatura</Typography.Title>
              <Typography.Text type="secondary">
                Defina recebedor, pagador e cartões para gerar a conta da fatura e consolidar os rateios aprovados.
              </Typography.Text>
            </div>
          </div>

          <div className="review-classification__grid" style={{ marginTop: 16 }}>
            <Select
              size="middle"
              value={approvalDraft.recebedorFaturaId}
              placeholder="Recebedor da fatura"
              options={recebedorOptions}
              style={{ width: '100%' }}
              showSearch
              optionFilterProp="label"
              filterOption={(input, option) =>
                String(option?.label ?? '').toLowerCase().includes(input.toLowerCase())
              }
              onChange={(value) =>
                setApprovalDraft((current) => ({
                  ...current,
                  recebedorFaturaId: value
                }))
              }
            />

            <Select
              size="middle"
              value={approvalDraft.pagadorFaturaId}
              placeholder="Pagador pelo pagamento"
              options={pagadorOptions}
              style={{ width: '100%' }}
              showSearch
              optionFilterProp="label"
              filterOption={(input, option) =>
                String(option?.label ?? '').toLowerCase().includes(input.toLowerCase())
              }
              onChange={(value) =>
                setApprovalDraft((current) => ({
                  ...current,
                  pagadorFaturaId: value
                }))
              }
            />

            <Select
              mode="multiple"
              size="middle"
              value={approvalDraft.cartaoIds}
              placeholder="Cartões vinculados"
              options={cartaoOptions}
              style={{ width: '100%' }}
              showSearch
              optionFilterProp="label"
              filterOption={(input, option) =>
                String(option?.label ?? '').toLowerCase().includes(input.toLowerCase())
              }
              onChange={(value) =>
                setApprovalDraft((current) => ({
                  ...current,
                  cartaoIds: value
                }))
              }
            />
          </div>

          {missingInvoiceApprovalData ? (
            <Typography.Text type="warning" style={{ display: 'block', marginTop: 12 }}>
              Recebedor, pagador e pelo menos um cartão são obrigatórios para aprovar itens confirmados da fatura.
            </Typography.Text>
          ) : null}
        </Card>
      ) : null}

      <Card size="small" className="review-toolbar-card">
        <div className="review-toolbar">
          <div>
            <Typography.Title level={5} style={{ margin: 0 }}>Itens da revisão</Typography.Title>
            <Typography.Text type="secondary">
              {pluralize(filteredItems.length, 'item', 'itens')} no recorte atual • revise resumo e classificação lado a lado
            </Typography.Text>
          </div>

          <Space wrap>
            {itensProntos.length > 0 ? (
              <Button type="primary" loading={saving} onClick={() => setConfirmandoLote(true)}>
                Confirmar prontos ({itensProntos.length})
              </Button>
            ) : null}
            <Input
              aria-label="Buscar itens"
              placeholder="Buscar por data, valor ou descrição"
              value={localSearch}
              onChange={(event) => setLocalSearch(event.target.value)}
              style={{ width: 'min(320px, 100%)' }}
              allowClear
            />
            <Select
              allowClear
              placeholder="Todos os status"
              value={localStatus}
              onChange={(value) => setLocalStatus(value)}
              options={[
                { label: 'Sugerido', value: 'SUGERIDO' },
                { label: 'Confirmado', value: 'CONFIRMADO' },
                { label: 'Rejeitado', value: 'REJEITADO' }
              ]}
              style={{ width: 160 }}
            />
          </Space>
        </div>
      </Card>

      <div className="review-table-shell">
        <AppDataTable<ItemImportadoWhatsapp>
          rowKey="id"
          size="small"
          dataSource={filteredItems}
          emptyMessage="Nenhuma sugestão foi gerada para esta importação."
          pagination={{
            defaultPageSize: 20,
            showSizeChanger: true,
            size: 'small',
            pageSizeOptions: [20, 50, 100]
          }}
          columns={[
            {
              title: 'Tipo',
              key: 'tipoSugestaoNome',
              width: 64,
              mobileRole: 'subtitle',
              render: (_value, record) => {
                const typeMeta = getSuggestionTypeMeta(record);
                return <Tag color={typeMeta.color}>{typeMeta.label}</Tag>;
              }
            },
            {
              title: 'Status',
              key: 'status',
              width: 78,
              mobileRole: 'status',
              render: (_value, record) => <Tag color={getReviewStatusColor(record.statusCodigo)}>{record.statusNome}</Tag>
            },
            {
              title: 'Valor',
              key: 'valor',
              width: 120,
              mobileRole: 'value',
              align: 'right',
              sorter: (a, b) => {
                const payloadA = parsePayload(a.payloadSugeridoJson);
                const payloadB = parsePayload(b.payloadSugeridoJson);
                return (payloadA?.valor ?? 0) - (payloadB?.valor ?? 0);
              },
              render: (_value, record) => {
                const payload = parsePayload(record.payloadSugeridoJson);
                return <Typography.Text strong>{formatCurrencyBRL(payload?.valor ?? 0)}</Typography.Text>;
              }
            },
            {
              title: 'Resumo do lançamento',
              key: 'resumo',
              width: 300,
              mobileRole: 'title',
              sorter: (a, b) => {
                const payloadA = parsePayload(a.payloadSugeridoJson);
                const payloadB = parsePayload(b.payloadSugeridoJson);
                const descriptionA = a.descricaoAjustada || payloadA?.descricao || '';
                const descriptionB = b.descricaoAjustada || payloadB?.descricao || '';
                return descriptionA.localeCompare(descriptionB);
              },
              render: (_value, record) => renderReviewRecordSummary(record, getDraft(record), setSelectedPayload)
            },
            {
              title: 'Classificação',
              key: 'classificacao',
              width: 460,
              render: (_value, record) => {
                const draft = getDraft(record);
                const payload = parsePayload(record.payloadSugeridoJson);
                const requiresManualDueDate =
                  record.tipoSugestaoCodigo === 'COMPRA_CARTAO' &&
                  draft.gerarContaReceber &&
                  !payload?.dataVencimento;
                const predictionSourceLabel = getPredictionSourceLabel(record);

                return (
                  <div className="review-classification">
                    {record.predicao ? (
                      <div className="review-prediction-note">
                        <Tag color={record.predicao.quantidadeOcorrencias > 0 ? 'gold' : 'purple'}>
                          {predictionSourceLabel}
                        </Tag>
                        <Typography.Text type="secondary">
                          {record.predicao.descricaoAjustada ? record.predicao.descricaoAjustada : 'Sem nome ajustado'}
                          {record.predicao.contaGerencialDescricao ? ` • ${record.predicao.contaGerencialDescricao}` : ''}
                          {record.predicao.pagadorNome ? ` • ${record.predicao.pagadorNome}` : ''}
                          {record.predicao.gerarContaReceber ? ' • A receber' : ''}
                          {record.predicao.marcarComoRecorrente ? ' • Recorrente' : ''}
                          {` • Confiança ${Math.round(record.predicao.confiancaHistorico * 100)}%`}
                        </Typography.Text>
                      </div>
                    ) : null}

                    {record.tipoSugestaoCodigo === 'COMPRA_CARTAO' && record.statusPrevisaoNome ? (
                      <Tag color={getPredictionStatusColor(record.statusPrevisaoCodigo)}>{record.statusPrevisaoNome}</Tag>
                    ) : null}

                    {!importApproved ? (
                      <div className="review-classification__grid">
                        {record.tipoSugestaoCodigo === 'COMPRA_CARTAO' ? (
                          <>
                            <DraftTextInput
                              value={draft.descricaoAjustada}
                              placeholder="Nome amigável da compra"
                              onCommit={(descricaoAjustada) => updateDraft(record.id, { descricaoAjustada })}
                            />

                            <Select
                              size="small"
                              data-testid={`conta-gerencial-select-${record.id}`}
                              value={draft.contaGerencialId}
                              placeholder="Conta gerencial"
                              options={contasGerenciaisOptions}
                              style={{ width: '100%' }}
                              allowClear
                              showSearch
                              optionFilterProp="label"
                              filterOption={(input, option) =>
                                String(option?.label ?? '').toLowerCase().includes(input.toLowerCase())
                              }
                              onChange={(value) => {
                                const contaGerencialSelecionada = contasGerenciaisOptions.find((option) => option.value === value);

                                updateDraft(record.id, {
                                  contaGerencialId: value,
                                  pagadorId: contaGerencialSelecionada?.data?.membroPadraoId ?? draft.pagadorId
                                });
                              }}
                            />

                            <Select
                              size="small"
                              data-testid={`pagador-select-${record.id}`}
                              value={draft.pagadorId}
                              placeholder="Pagador"
                              options={pagadorOptions}
                              style={{ width: '100%' }}
                              allowClear
                              showSearch
                              optionFilterProp="label"
                              filterOption={(input, option) =>
                                String(option?.label ?? '').toLowerCase().includes(input.toLowerCase())
                              }
                              onChange={(value) => updateDraft(record.id, { pagadorId: value })}
                            />

                            <div className="review-classification__switches">
                              <Checkbox
                                style={{ fontSize: 13, userSelect: 'none' }}
                                checked={draft.gerarContaReceber}
                                onChange={(event) => updateDraft(record.id, { gerarContaReceber: event.target.checked })}
                              >
                                A receber
                              </Checkbox>

                              <Checkbox
                                style={{ fontSize: 13, userSelect: 'none' }}
                                checked={draft.marcarComoRecorrente}
                                onChange={(event) => updateDraft(record.id, { marcarComoRecorrente: event.target.checked })}
                              >
                                Recorrente
                              </Checkbox>
                            </div>

                            {requiresManualDueDate ? (
                              <DateInput
                                ariaLabel={`Vencimento do receber ${record.id}`}
                                value={draft.dataVencimentoContaReceber}
                                onChange={(value) => updateDraft(record.id, { dataVencimentoContaReceber: value })}
                              />
                            ) : null}
                          </>
                        ) : null}

                        <DraftTextInput
                          className="review-classification__note"
                          placeholder="Adicionar observação interna"
                          value={draft.observacao}
                          onCommit={(observacao) => updateDraft(record.id, { observacao })}
                        />

                        {(!draft.contaGerencialId || !draft.pagadorId) && record.tipoSugestaoCodigo === 'COMPRA_CARTAO' ? (
                          <Typography.Text type="danger" className="review-classification__warning">
                            * Conta e pagador obrigatórios
                          </Typography.Text>
                        ) : null}
                        {requiresManualDueDate ? (
                          <Typography.Text type="danger" className="review-classification__warning">
                            * Informe o vencimento do receber para esta compra
                          </Typography.Text>
                        ) : null}
                      </div>
                    ) : (
                      <div className="review-classification--readonly">
                        <Typography.Text type="secondary">
                          Nome amigável: {record.descricaoAjustada ?? parsePayload(record.payloadSugeridoJson)?.descricao ?? '-'}
                        </Typography.Text>
                        <Typography.Text type="secondary">
                          Conta gerencial: {record.contaGerencialDescricao ?? '-'}
                        </Typography.Text>
                        <Typography.Text type="secondary">
                          Pagador: {record.pagadorNome ?? '-'}
                        </Typography.Text>
                        <div className="review-classification__readonly-tags">
                          {record.statusPrevisaoNome ? (
                            <Tag color={getPredictionStatusColor(record.statusPrevisaoCodigo)}>{record.statusPrevisaoNome}</Tag>
                          ) : null}
                          {record.marcarComoRecorrente ? <Tag color="gold">Recorrente mensal</Tag> : null}
                          {record.contaReceberId ? <Tag color="green">Conta a receber gerada</Tag> : null}
                        </div>
                        {record.observacao ? <Typography.Text type="secondary">Obs.: {record.observacao}</Typography.Text> : null}
                      </div>
                    )}
                  </div>
                );
              }
            },
            {
              title: 'Ações',
              key: 'acoes',
              width: 92,
              fixed: 'right',
              render: (_value, record) => {
                const draft = getDraft(record);
                const itemSaving = savingIds.has(record.id);
                const rowError = rowErrors[record.id];
                return !importApproved ? (
                  <div className="review-actions">
                    <IconActionButton
                      label="Confirmar"
                      icon={<CheckOutlined />}
                      loading={itemSaving}
                      disabled={saving || !podeConfirmarItem(record, draft) || (draft.gerarContaReceber && !draft.pagadorId)}
                      onClick={() =>
                        void executeItemAction(record.id, () => importacoesWhatsappApi.confirmarItem(record.id, buildConfirmRequest(record, draft)))
                      }
                    />
                    <IconActionButton
                      label="Rejeitar"
                      icon={<CloseOutlined />}
                      danger
                      loading={itemSaving}
                      disabled={saving}
                      onClick={() =>
                        void executeItemAction(record.id, () =>
                          importacoesWhatsappApi.rejeitarItem(record.id, {
                            observacao: draft.observacao.trim() === '' ? null : draft.observacao.trim(),
                            descricaoAjustada: null,
                            contaGerencialId: null,
                            pagadorId: null,
                            dataVencimentoContaReceber: null,
                            gerarContaReceber: false,
                            marcarComoRecorrente: false
                          })
                        )
                      }
                    />
                    {rowError ? (
                      <p role="alert" className="w-full text-xs text-error">
                        {rowError}
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <Typography.Text type="secondary">{record.observacao ?? '-'}</Typography.Text>
                );
              }
            }
          ]}
        />
      </div>

      <Modal
        open={!!selectedPayload}
        title="Payload bruto do item"
        onCancel={() => setSelectedPayload(undefined)}
        footer={<Button onClick={() => setSelectedPayload(undefined)}>Fechar payload</Button>}
        width="min(720px, calc(100vw - 32px))"
      >
        <pre className="max-h-[60dvh] overflow-auto whitespace-pre-wrap break-all rounded-control bg-surface-container p-3 font-mono text-xs">
          {selectedPayload ? formatPayload(selectedPayload) : ''}
        </pre>
      </Modal>

      <ConfirmDialog
        open={confirmandoAcao !== null}
        title={confirmandoAcao === 'reprocessar' ? 'Reprocessar com IA?' : 'Reabrir importação para edição?'}
        body={
          confirmandoAcao === 'reprocessar'
            ? 'A IA vai ler o documento de novo e as sugestões atuais, inclusive ajustes ainda não confirmados, serão substituídas.'
            : 'A importação volta para revisão. Se o fechamento da fatura já foi gerado, ele precisará ser refeito.'
        }
        confirmLabel={confirmandoAcao === 'reprocessar' ? 'Reprocessar' : 'Reabrir'}
        confirmVariant="danger"
        loading={saving}
        onClose={() => setConfirmandoAcao(null)}
        onConfirm={() => {
          const acao = confirmandoAcao;
          setConfirmandoAcao(null);
          void executeReviewAction(() =>
            acao === 'reprocessar' ? importacoesWhatsappApi.reprocessar(detail.id) : importacoesWhatsappApi.reabrirImportacao(detail.id)
          );
        }}
      />

      <ConfirmDialog
        open={confirmandoLote}
        title="Confirmar itens prontos?"
        body={`${pluralize(itensProntos.length, 'item sugerido já tem', 'itens sugeridos já têm')} a classificação completa e ${itensProntos.length === 1 ? 'será confirmado' : 'serão confirmados'} um a um.`}
        confirmLabel={`Confirmar ${pluralize(itensProntos.length, 'item', 'itens')}`}
        loading={saving}
        onClose={() => setConfirmandoLote(false)}
        onConfirm={() => void confirmarProntos(itensProntos)}
      />
    </Space>
  );
}
