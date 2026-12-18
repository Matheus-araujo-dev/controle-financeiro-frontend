import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { useLocation, useParams, useSearchParams } from 'react-router-dom';
import { readReturnTo } from '../../../shared/return-to';
import { useUnsavedChangesGuard } from '../../../hooks/useUnsavedChangesGuard';

import { applyApiErrorToForm } from '../../../services/forms/applyServerValidationErrors';

import { isFaturaIndisponivelError, getContasDuplicadas, getApiErrorMessage } from '../../../services/http/api-error';
import type {
  AnyFinanceiroModuleConfig,
  FinanceiroFormValues,
  FormaPagamentoOption,
  RateioOption,
  SelectOption
} from '../module-config';
import { calculateValorLiquido, resolveFormaPagamentoBehavior } from '../module-config';
import { financialAccountFormSchema } from '../schemas';
import { formatMonthYearBR, todayIso } from '../../../shared/date';
import { extractCardInvoicePreview, type CardInvoicePreview } from './card-invoice';
import type { CancelarContaPagarPayload, ContaPagarDetalhe, ContaReceberDetalhe, ContaVinculadaResumo, GrupoReembolsoInfo, GrupoPagadoresInfo, ParticipanteConta } from '../../../types/financeiro';
import type { DuplicateItemSummary } from '../financial-rules';
import { financeiroApi } from '../../../services/http/financeiro-api';
import { notify } from '../../../store/notification-store';

export const MENSAGEM_CONTA_LIQUIDACAO_OBRIGATORIA = 'Informe a conta bancária da liquidação: a conta já está paga.';
import { useInvalidateFinanceiro } from '../../../shared/invalidate-financeiro';
import { pluralize } from '../../../shared/format';
import { formatCurrencyBRL } from '../../../shared/currency';
import { formatDateBR } from '../../../shared/date';

export type PropagationDiff = {
  key: 'descricao' | 'dataVencimento' | 'valor';
  label: string;
  from: string;
  to: string;
};

/** Edição ainda não salva, aguardando a escolha de propagar (ou não) para a conta vinculada. */
export type PendingPropagation = {
  diff: PropagationDiff[];
  values: FinanceiroFormValues;
};
import type { QuickLaunchInitialValues } from '../../../components/quick-launch/QuickLaunchButton';

function buildPropagationDiff(orig: FinanceiroFormValues, next: FinanceiroFormValues): PropagationDiff[] {
  const diff: PropagationDiff[] = [];
  if (orig.descricao !== next.descricao) {
    diff.push({ key: 'descricao', label: 'Descrição', from: orig.descricao, to: next.descricao });
  }
  if (orig.dataVencimento !== next.dataVencimento) {
    diff.push({ key: 'dataVencimento', label: 'Vencimento', from: formatDateBR(orig.dataVencimento), to: formatDateBR(next.dataVencimento) });
  }
  const origLiquido = calculateValorLiquido(orig);
  const nextLiquido = calculateValorLiquido(next);
  if (Math.abs(origLiquido - nextLiquido) >= 0.005) {
    diff.push({ key: 'valor', label: 'Valor líquido', from: formatCurrencyBRL(origLiquido), to: formatCurrencyBRL(nextLiquido) });
  }
  return diff;
}

export function normalizeRecurringFormValues(values: FinanceiroFormValues): FinanceiroFormValues {
  if (!values.ehRecorrente || values.quantidadeParcelas === 1) {
    return values;
  }

  return {
    ...values,
    quantidadeParcelas: 1
  };
}
/** Status da fatura do cartão: só existe em contas a pagar. */
function faturaStatusOf(detail: ContaPagarDetalhe | ContaReceberDetalhe): string | null {
  return 'statusFaturaCartao' in detail ? detail.statusFaturaCartao : null;
}

export function useFinancialAccountForm(config: AnyFinanceiroModuleConfig) {
  const { id } = useParams();
  // `navigate` do guard: as saídas do próprio formulário (salvar, cancelar) não pedem confirmação.
  const [guardDirty, setGuardDirty] = useState(false);
  const unsavedGuard = useUnsavedChangesGuard(guardDirty);
  const navigate = unsavedGuard.navigate;
  // Aberto a partir de outra tela (ex.: itens da fatura): salvar/cancelar voltam para ela, com os filtros.
  const location = useLocation();
  const voltarPara = readReturnTo(location.state) ?? config.routeBase;
  // Toda gravação muda listas, extrato, agenda e dashboard (R2-FE-02).
  const invalidate = useInvalidateFinanceiro();
  const invalidateRef = useRef(invalidate);
  invalidateRef.current = invalidate;
  const [searchParams] = useSearchParams();
  const [loading, setLoading] = useState(Boolean(id));
  const [errorMessage, setErrorMessage] = useState<string>();
  const [isLoadError, setIsLoadError] = useState(false);
  const [pessoaOptions, setPessoaOptions] = useState<SelectOption[]>([]);
  const [membroOptions, setMembroOptions] = useState<SelectOption[]>([]);
  const [formaPagamentoOptions, setFormaPagamentoOptions] = useState<FormaPagamentoOption[]>([]);
  const [contaBancariaOptions, setContaBancariaOptions] = useState<SelectOption[]>([]);
  const [cartaoOptions, setCartaoOptions] = useState<SelectOption[]>([]);
  const [rateioOptions, setRateioOptions] = useState<RateioOption[]>([]);
  const [optionsLoadError, setOptionsLoadError] = useState<string>();
  const [detailStatus, setDetailStatus] = useState<string>();
  const [detailFaturaStatus, setDetailFaturaStatus] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [cardInvoicePreview, setCardInvoicePreview] = useState<CardInvoicePreview>();
  const [grupoParcelamentoId, setGrupoParcelamentoId] = useState<string | null | undefined>(undefined);
  const [numeroParcela, setNumeroParcela] = useState<number | undefined>(undefined);
  const [pendingValues, setPendingValues] = useState<FinanceiroFormValues | null>(null);
  const [previaFuturas, setPreviaFuturas] = useState<string | null>(null);
  const [pendingDuplicateValues, setPendingDuplicateValues] = useState<FinanceiroFormValues | null>(null);
  const [duplicateItems, setDuplicateItems] = useState<DuplicateItemSummary[] | null>(null);
  const [pendingDuplicateOpts, setPendingDuplicateOpts] = useState<{ forcarProximaFatura?: boolean } | undefined>(undefined);
  const [pendingFaturaIndisponivelValues, setPendingFaturaIndisponivelValues] = useState<FinanceiroFormValues | null>(null);
  const [faturaIndisponivelMessage, setFaturaIndisponivelMessage] = useState<string | null>(null);
  // Opções do envio que caiu na fatura indisponível (ex.: criarMesmoAssim já confirmado): a nova
  // tentativa com "Incluir na próxima fatura" as preserva.
  const [pendingFaturaIndisponivelOpts, setPendingFaturaIndisponivelOpts] = useState<{ criarMesmoAssim?: boolean } | undefined>(undefined);
  const [gerarReembolso, setGerarReembolso] = useState(false);
  const [reembolsoData, setReembolsoData] = useState<QuickLaunchInitialValues | null>(null);
  const [contaVinculada, setContaVinculada] = useState<ContaVinculadaResumo | null>(null);
  const [grupoReembolsoId, setGrupoReembolsoId] = useState<string | null>(null);
  const [grupoReembolso, setGrupoReembolso] = useState<GrupoReembolsoInfo | null>(null);
  const [grupoResponsaveisId, setGrupoResponsaveisId] = useState<string | null>(null);
  const [grupoResponsaveis, setGrupoResponsaveis] = useState<GrupoPagadoresInfo | null>(null);
  const [pagamento, setPagamento] = useState<ContaPagarDetalhe['pagamento'] | null>(null);
  // Conta única: cotas gravadas de cada participante (o formulário também as carrega para edição).
  const [participantes, setParticipantes] = useState<ParticipanteConta[]>([]);
  const [participantePrincipalId, setParticipantePrincipalId] = useState<string | null>(null);
  const [pendingPropagation, setPendingPropagation] = useState<PendingPropagation | null>(null);
  const [propagationError, setPropagationError] = useState<string>();
  /** Recorrência/compra planejada como estão salvas (não o toggle do formulário). */
  const [savedOrigins, setSavedOrigins] = useState<{ ehRecorrente: boolean }>({ ehRecorrente: false });
  const originalValuesRef = useRef<FinanceiroFormValues | null>(null);
  // Guarda de escrita para todos os caminhos (submit, "Criar mesmo assim", "Incluir na próxima fatura",
  // "Apenas esta", "Esta e as futuras", propagar): o isSubmitting do RHF só cobre o handleSubmit.
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const runSaving = useCallback(async (action: () => Promise<void>) => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      await action();
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, []);

  const {
    control,
    handleSubmit,
    reset,
    setError,
    setValue,
    watch,
    formState: { errors, isSubmitting, isValid, isDirty, touchedFields, dirtyFields }
  } = useForm<FinanceiroFormValues>({
    resolver: zodResolver(financialAccountFormSchema),
    defaultValues: normalizeRecurringFormValues(config.defaultValues),
    mode: 'onChange'
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'rateios'
  });

  const watchedValues = watch();
  const watchedRateios = useWatch({ control, name: 'rateios' }) ?? [];

  const valorLiquido = useMemo(() => calculateValorLiquido(watchedValues), [watchedValues]);
  const totalRateios = useMemo(
    () => (watchedRateios.length === 1 ? valorLiquido : watchedRateios.reduce((total, item) => total + (Number(item?.valor) || 0), 0)),
    [valorLiquido, watchedRateios]
  );
  const formaPagamentoBehavior = useMemo(() => {
    const behavior = resolveFormaPagamentoBehavior(watchedValues.formaPagamentoId, formaPagamentoOptions);
    // Conta a receber nunca usa o fluxo de cartão (data da compra, fatura, "próxima fatura") — BUG-42.
    return config.tipo === 'receber' ? { ...behavior, ehCartao: false } : behavior;
  }, [config.tipo, watchedValues.formaPagamentoId, formaPagamentoOptions]);
  const origemCompraPlanejadaId = useMemo(
    () => watchedValues.origemCompraPlanejadaId?.trim(),
    [watchedValues.origemCompraPlanejadaId]
  );
  const exibeRecorrencia = watchedValues.ehRecorrente;
  const faturaLocked = detailFaturaStatus === 'FECHADA' || detailFaturaStatus === 'PAGA';
  const canEdit = detailStatus !== 'LIQUIDADA' && detailStatus !== 'CANCELADA' && !faturaLocked;
  // A categoria (rateio) é só classificação: continua editável em conta liquidada e em item de
  // fatura fechada/paga, e é gravada pelo caminho próprio (`alterarCategoria`), sem estorno.
  const canEditRateio = canEdit || (Boolean(id) && detailStatus !== 'CANCELADA' && Boolean(config.alterarCategoria));
  useEffect(() => {
    setGuardDirty(isDirty && canEditRateio);
  }, [isDirty, canEditRateio]);
  const canAlterarFuturas = Boolean(id) && exibeRecorrencia && canEdit && Boolean(config.alterarFuturas);

  const recurringStartDatePreview = useMemo(
    () => (watchedValues.recorrenciaDataInicio ? formatMonthYearBR(watchedValues.recorrenciaDataInicio) : null),
    [watchedValues.recorrenciaDataInicio]
  );

  const automaticRecurringStartPreview = useMemo(() => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(watchedValues.dataEmissao);
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    if (!year || !month) return null;
    const nextMonth = new Date(year, month, 1);
    return `${String(nextMonth.getMonth() + 1).padStart(2, '0')}/${nextMonth.getFullYear()}`;
  }, [watchedValues.dataEmissao]);

  useEffect(() => {
    if (id || !watchedValues.ehRecorrente || watchedValues.recorrenciaTipoDia !== 'DiaFixo') return;
    if (touchedFields.recorrenciaDiaOrdemMensal) return;
    const [year, month, day] = watchedValues.dataVencimento.split('-').map(Number);
    if (!year || !month || !day || watchedValues.recorrenciaDiaOrdemMensal === day) return;
    setValue('recorrenciaDiaOrdemMensal', day, { shouldValidate: true, shouldDirty: false, shouldTouch: false });
  }, [id, setValue, touchedFields.recorrenciaDiaOrdemMensal, watchedValues.dataVencimento, watchedValues.ehRecorrente, watchedValues.recorrenciaDiaOrdemMensal, watchedValues.recorrenciaTipoDia]);

  useEffect(() => {
    if (!watchedValues.ehRecorrente || watchedValues.quantidadeParcelas === 1) return;
    setValue('quantidadeParcelas', 1, { shouldValidate: true, shouldDirty: true, shouldTouch: true });
  }, [setValue, watchedValues.ehRecorrente, watchedValues.quantidadeParcelas]);

  // With a single rateio line, its value always equals the net amount, so keep it in sync automatically.
  useEffect(() => {
    if (watchedRateios.length !== 1) return;
    const current = Number(watchedRateios[0]?.valor) || 0;
    if (Math.abs(current - valorLiquido) < 0.005) return;
    setValue('rateios.0.valor', valorLiquido, { shouldValidate: true, shouldDirty: true });
  }, [setValue, valorLiquido, watchedRateios]);

  useEffect(() => {
    if (!formaPagamentoBehavior.ehCartao) return;
    const today = todayIso();
    if (!watchedValues.dataCompra) {
      setValue('dataCompra', today, { shouldValidate: false, shouldDirty: false });
    }
    // Para cartão, sincroniza dataVencimento = dataCompra (o sistema usará a fatura correspondente)
    const dataRef = watchedValues.dataCompra || today;
    if (watchedValues.dataVencimento !== dataRef) {
      setValue('dataVencimento', dataRef, { shouldValidate: true, shouldDirty: false });
    }
  }, [formaPagamentoBehavior.ehCartao, watchedValues.dataCompra, setValue]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    // Cada lista é independente: uma falha não esvazia as demais e vira aviso visível (BUG-41).
    let isCancelled = false;
    async function loadOptions() {
      const results = await Promise.allSettled([
        config.loadPessoaOptions().then((items) => !isCancelled && setPessoaOptions(items)),
        config.loadResponsavelOptions().then((items) => !isCancelled && setMembroOptions(items)),
        config.loadFormaPagamentoOptions().then((items) => !isCancelled && setFormaPagamentoOptions(items)),
        config.loadContaBancariaOptions().then((items) => !isCancelled && setContaBancariaOptions(items)),
        config.loadCartaoOptions().then((items) => !isCancelled && setCartaoOptions(items)),
        config.loadRateioOptions().then((items) => !isCancelled && setRateioOptions(items))
      ]);
      if (isCancelled) return;
      const failed = results.filter((result) => result.status === 'rejected').length;
      setOptionsLoadError(
        failed > 0 ? 'Algumas listas de opções não puderam ser carregadas. Recarregue a página para tentar de novo.' : undefined
      );
    }
    void loadOptions();
    return () => { isCancelled = true; };
  }, [config]);

  useEffect(() => {
    const entityId = id;
    if (!entityId) {
      if (!config.resolveCreateDefaults) reset(normalizeRecurringFormValues(config.defaultValues));
      setDetailStatus(undefined);
      setDetailFaturaStatus(null);
      setCardInvoicePreview(undefined);
      return;
    }

    // Ao trocar de :id, a resposta do registro anterior é descartada (BUG-41).
    let isCancelled = false;
    async function loadDetail(currentId: string) {
      setLoading(true);
      setIsLoadError(false);
      setErrorMessage(undefined);
      try {
        const detail = await config.detail(currentId);
        if (isCancelled) return;
        const formValues = normalizeRecurringFormValues(config.toFormValues(detail));
        reset(formValues);
        originalValuesRef.current = formValues;
        setSavedOrigins({ ehRecorrente: Boolean(formValues.ehRecorrente) });
        setDetailStatus(detail.statusCodigo);
        setDetailFaturaStatus(faturaStatusOf(detail));
        setCardInvoicePreview(extractCardInvoicePreview(detail));
        setContaVinculada(detail.contaVinculada ?? null);
        setGrupoReembolsoId(detail.grupoReembolsoId ?? null);
        setGrupoReembolso(detail.grupoReembolso ?? null);
        if (config.tipo === 'pagar') {
          const pagar = detail as ContaPagarDetalhe;
          setGrupoResponsaveisId(pagar.grupoPagadoresId ?? null);
          setGrupoResponsaveis(pagar.grupoPagadores ?? null);
          setPagamento(pagar.pagamento ?? null);
        } else {
          const receber = detail as ContaReceberDetalhe;
          setGrupoResponsaveisId(receber.grupoRecebedoresId ?? null);
          setGrupoResponsaveis(receber.grupoRecebedores ?? null);
        }
        setParticipantes(detail.participantes ?? []);
        setParticipantePrincipalId(detail.pagadorId ?? null);
        setGrupoParcelamentoId(detail.grupoParcelamentoId ?? null);
        setNumeroParcela(detail.numeroParcela ?? undefined);
      } catch (error) {
        if (isCancelled) return;
        setIsLoadError(true);
        setErrorMessage(error instanceof Error ? error.message : 'Falha ao carregar o lançamento.');
      } finally {
        if (!isCancelled) setLoading(false);
      }
    }
    void loadDetail(entityId);
    return () => { isCancelled = true; };
  }, [config, id, reset]);

  useEffect(() => {
    if (id || !config.resolveCreateDefaults) return;
    let isCancelled = false;
    async function loadCreateDefaults() {
      setLoading(true);
      setErrorMessage(undefined);
      try {
        const prefill = await config.resolveCreateDefaults?.(searchParams);
        if (isCancelled) return;
        setCardInvoicePreview(undefined);
        reset(normalizeRecurringFormValues({ ...config.defaultValues, ...prefill }));
      } catch (error) {
        if (isCancelled) return;
        setIsLoadError(true);
        setErrorMessage(error instanceof Error ? error.message : 'Falha ao carregar o lançamento.');
      } finally {
        if (!isCancelled) setLoading(false);
      }
    }
    void loadCreateDefaults();
    return () => { isCancelled = true; };
  }, [config, id, reset, searchParams]);

  const onCancel = useCallback(() => navigate(voltarPara), [navigate, voltarPara]);

  /**
   * Erro de envio: mensagens de campos exibidos vão para o campo; erro de campo que o formulário
   * não mostra, erro sem campo e falhas 409/5xx vão para o resumo — nada some em silêncio (BUG-41).
   */
  const applySubmitError = useCallback(
    (error: unknown) => {
      const result = applyApiErrorToForm(error, setError as never, { fields: Object.keys(config.defaultValues) });
      // Sempre há um resumo perto do botão de salvar: o erro nunca fica só num campo fora da tela.
      setErrorMessage(result.message);
    },
    [config.defaultValues, setError]
  );

  const doCreate = useCallback(
    async (values: FinanceiroFormValues, opts?: { forcarProximaFatura?: boolean; criarMesmoAssim?: boolean }) => {
      try {
        const created = await config.create(values, opts);
        invalidateRef.current();
        if (gerarReembolso) {
          const isPagar = config.tipo === 'pagar';
          // O reembolso inverte os papéis nos dois sentidos: quem pagou a conta de origem
          // passa a receber (pessoaId → recebedorId) e quem recebeu passa a pagar (membroId → pagadorId).
          setReembolsoData({
            tipo: isPagar ? 'receber' : 'pagar',
            pessoaId: created.pagadorId ?? undefined,
            membroId: created.recebedorId ?? undefined,
            valor: created.valorLiquido ?? 0,
            dataVencimento: created.dataVencimento ?? undefined,
            descricao: `Reembolso: ${created.descricao ?? ''}`,
            contaVinculadaOrigemId: created.id ?? undefined
          });
          return;
        }
        const preview = extractCardInvoicePreview(created);
        if (created?.id && preview) {
          navigate(`${config.routeBase}/${created.id}`);
          return;
        }
        navigate(voltarPara);
      } catch (error) {
        const duplicadas = getContasDuplicadas(error);
        // Já confirmado ("Criar mesmo assim"): um novo 409 não reabre o aviso, vira erro visível.
        if (duplicadas && !opts?.criarMesmoAssim) {
          // Aviso de duplicata do backend (mesma regra da API e do MCP): só cria após confirmação.
          setDuplicateItems(duplicadas);
          setPendingDuplicateValues(values);
          setPendingDuplicateOpts(opts);
          return;
        }
        if (isFaturaIndisponivelError(error)) {
          setPendingFaturaIndisponivelValues(values);
          setPendingFaturaIndisponivelOpts(opts?.criarMesmoAssim ? { criarMesmoAssim: true } : undefined);
          setFaturaIndisponivelMessage(getApiErrorMessage(error));
          return;
        }
        applySubmitError(error);
      }
    },
    [config, gerarReembolso, navigate, voltarPara, applySubmitError]
  );

  const clearReembolso = useCallback(() => {
    setReembolsoData(null);
    navigate(voltarPara);
  }, [navigate, voltarPara]);

  const onSubmit = useCallback(
    (values: FinanceiroFormValues) => {
      // Só o rateio mudou (ou a conta só aceita isso: liquidada/fatura fechada): grava pelo caminho
      // da categoria, que também vale em mês fechado e não mexe em valor, status nem vencimento.
      const camposAlterados = Object.keys(dirtyFields);
      const somenteRateio = camposAlterados.length > 0 && camposAlterados.every((campo) => campo === 'rateios');
      if (id && config.alterarCategoria && canEditRateio && (!canEdit || somenteRateio)) {
        const alterarCategoria = config.alterarCategoria;
        return runSaving(async () => {
          setErrorMessage(undefined);
          try {
            await alterarCategoria(id, values);
            invalidateRef.current();
            navigate(voltarPara);
          } catch (error) {
            applySubmitError(error);
          }
        });
      }
      // Conta já paga (data de liquidação) ou forma com baixa automática: a conta bancária é
      // obrigatória. Barrar aqui evita mandar para a API um envio que ela recusaria.
      const exigeContaLiquidacao =
        !formaPagamentoBehavior.ehCartao && (formaPagamentoBehavior.baixarAutomaticamente || Boolean(values.dataLiquidacao?.trim()));
      if (exigeContaLiquidacao && !values.contaBancariaId?.trim()) {
        setError('contaBancariaId', { type: 'manual', message: MENSAGEM_CONTA_LIQUIDACAO_OBRIGATORIA }, { shouldFocus: true });
        setErrorMessage(`Revise os campos destacados. ${MENSAGEM_CONTA_LIQUIDACAO_OBRIGATORIA}`);
        return Promise.resolve();
      }
      return runSaving(async () => {
      setErrorMessage(undefined);
      if (id && canAlterarFuturas) {
        setPendingValues(values);
        setPreviaFuturas(null);
        // Mesmo resumo de alcance que o MCP mostra (backend): quantas mudam, meses, liquidadas, editadas à mão.
        config.previaAlterarFuturas?.(id)
          .then((previa) => setPreviaFuturas(previa.resumo))
          .catch(() => setPreviaFuturas(null));
        return;
      }
      try {
        if (id) {
          // ARQ-02: com conta vinculada e campos propagáveis alterados, pergunta ANTES de salvar; o
          // backend aplica nas duas contas na mesma transação (`propagarParaVinculada`).
          const orig = originalValuesRef.current;
          if (contaVinculada && orig) {
            const diff = buildPropagationDiff(orig, values);
            if (diff.length > 0) {
              setPropagationError(undefined);
              setPendingPropagation({ diff, values });
              return;
            }
          }
          await config.update(id, values);
          invalidateRef.current();
          navigate(voltarPara);
          return;
        } else {
          // A duplicidade é conferida pelo backend na criação (409 CONTA_DUPLICADA), tratada em doCreate.
          await doCreate(values);
        }
      } catch (error) {
        if (isFaturaIndisponivelError(error)) {
          setPendingFaturaIndisponivelValues(values);
          setFaturaIndisponivelMessage(getApiErrorMessage(error));
          return;
        }
        applySubmitError(error);
      }
    });
    },
    [id, canAlterarFuturas, canEdit, canEditRateio, dirtyFields, config, navigate, voltarPara, applySubmitError, doCreate, runSaving, contaVinculada, formaPagamentoBehavior, setError]
  );

  const createDespiteDuplicate = useCallback(async () => {
    if (!pendingDuplicateValues) return;
    const values = pendingDuplicateValues;
    // O aviso fica aberto (com loading) até a criação terminar: um segundo toque não cria outra conta.
    const opts = { ...pendingDuplicateOpts, criarMesmoAssim: true };
    await runSaving(async () => {
      try {
        await doCreate(values, opts);
      } finally {
        // Fecha o aviso sem apagar o que doCreate acabou de abrir (erro, fatura indisponível).
        setPendingDuplicateValues((atual) => (atual === values ? null : atual));
        setDuplicateItems(null);
        setPendingDuplicateOpts(undefined);
      }
    });
  }, [pendingDuplicateValues, pendingDuplicateOpts, doCreate, runSaving]);

  const cancelDuplicateCheck = useCallback(() => {
    setPendingDuplicateValues(null);
    setDuplicateItems(null);
  }, []);

  const handleSaveError = useCallback(
    (error: unknown) => {
      applySubmitError(error);
      setPendingValues(null);
    },
    [applySubmitError]
  );

  const confirmarProximaFatura = useCallback(async () => {
    if (!pendingFaturaIndisponivelValues) return;
    const values = pendingFaturaIndisponivelValues;
    const optsAnteriores = pendingFaturaIndisponivelOpts;
    await runSaving(async () => {
      setPendingFaturaIndisponivelValues(null);
      setPendingFaturaIndisponivelOpts(undefined);
      setFaturaIndisponivelMessage(null);
      if (id) {
        try {
          await config.update(id, values, { forcarProximaFatura: true });
          invalidateRef.current();
          navigate(voltarPara);
        } catch (error) {
          handleSaveError(error);
        }
      } else {
        await doCreate(values, { ...optsAnteriores, forcarProximaFatura: true });
      }
    });
  }, [pendingFaturaIndisponivelValues, pendingFaturaIndisponivelOpts, id, config, navigate, voltarPara, doCreate, handleSaveError, runSaving]);

  const cancelarFaturaIndisponivel = useCallback(() => {
    setPendingFaturaIndisponivelValues(null);
    setPendingFaturaIndisponivelOpts(undefined);
    setFaturaIndisponivelMessage(null);
  }, []);

  const onConfirmApenas = useCallback(async () => {
    if (!id || !pendingValues) return;
    await runSaving(async () => {
      try {
        await config.update(id, pendingValues);
        invalidateRef.current();
        navigate(voltarPara);
      } catch (error) {
        handleSaveError(error);
      }
    });
  }, [id, pendingValues, config, navigate, voltarPara, handleSaveError, runSaving]);

  const onConfirmAlterarFuturas = useCallback(async () => {
    if (!id || !pendingValues || !config.alterarFuturas) return;
    const alterarFuturas = config.alterarFuturas;
    await runSaving(async () => {
      try {
        await alterarFuturas(id, pendingValues);
        invalidateRef.current();
        navigate(voltarPara);
      } catch (error) {
        handleSaveError(error);
      }
    });
  }, [id, pendingValues, config, navigate, voltarPara, handleSaveError, runSaving]);

  const clearPendingScope = useCallback(() => {
    setPendingValues(null);
    setPreviaFuturas(null);
  }, []);

  const cancelar = useCallback(async (options?: CancelarContaPagarPayload) => {
    if (!id || !config.cancelar) return;
    setActionLoading(true);
    setIsLoadError(false);
    setErrorMessage(undefined);
    try {
      // ARQ-02: `cancelarContaVinculada` cancela as duas contas numa transação só, no backend.
      await config.cancelar(id, options ?? {});
      invalidateRef.current();
      navigate(voltarPara);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Falha ao cancelar o lançamento.');
    } finally {
      setActionLoading(false);
    }
  }, [id, config, navigate, voltarPara]);

  /** Reembolso recorrente: depois de aplicar à recorrência ou propagar uma edição, relê o grupo e o formulário. */
  const recarregarReembolso = useCallback(async () => {
    if (!id) return;
    invalidateRef.current();
    try {
      const detail = await config.detail(id);
      const formValues = normalizeRecurringFormValues(config.toFormValues(detail));
      reset(formValues);
      originalValuesRef.current = formValues;
      setDetailStatus(detail.statusCodigo);
      setGrupoReembolsoId(detail.grupoReembolsoId ?? null);
      setGrupoReembolso(detail.grupoReembolso ?? null);
    } catch (error) {
      setErrorMessage(getApiErrorMessage(error));
    }
  }, [id, config, reset]);

  /** PRD-02: cancela o reembolso desta conta (as contas a receber) e libera a conta para um novo. */
  const cancelarReembolso = useCallback(async () => {
    if (!grupoReembolsoId) return;
    setActionLoading(true);
    setErrorMessage(undefined);
    try {
      const resultado = await financeiroApi.reembolsos.cancelar(grupoReembolsoId);
      invalidateRef.current();
      setGrupoReembolsoId(null);
      setGrupoReembolso(null);
      notify('success', 'Reembolso cancelado',
        resultado.recorrente
          ? `Reembolso recorrente: ${pluralize(resultado.contasReceberCanceladas, 'conta em aberto cancelada', 'contas em aberto canceladas')}${resultado.contasReceberMantidas ? `; ${pluralize(resultado.contasReceberMantidas, 'liquidada mantida', 'liquidadas mantidas')}` : ''}.`
          : resultado.contasReceberCanceladas > 0
          ? `${pluralize(resultado.contasReceberCanceladas, 'conta a receber cancelada', 'contas a receber canceladas')}.`
          : undefined);
    } catch (error) {
      setErrorMessage(getApiErrorMessage(error));
    } finally {
      setActionLoading(false);
    }
  }, [grupoReembolsoId]);

  const removerDaFatura = useCallback(async () => {
    if (!id || !config.removerDaFatura) return;
    setActionLoading(true);
    setIsLoadError(false);
    setErrorMessage(undefined);
    try {
      await config.removerDaFatura(id);
      invalidateRef.current();
      navigate(voltarPara);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Falha ao remover o lançamento da fatura.');
    } finally {
      setActionLoading(false);
    }
  }, [id, config, navigate, voltarPara]);

  const estornar = useCallback(async () => {
    if (!id || !config.estornar) return;
    setActionLoading(true);
    setIsLoadError(false);
    setErrorMessage(undefined);
    try {
      await config.estornar(id);
      invalidateRef.current();
      const detail = await config.detail(id);
      reset(config.toFormValues(detail));
      setDetailStatus(detail.statusCodigo);
      setDetailFaturaStatus(faturaStatusOf(detail));
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Falha ao estornar o lançamento.');
    } finally {
      setActionLoading(false);
    }
  }, [id, config, reset]);

  const reloadPessoaOptions = useCallback(async () => {
    const options = await config.loadPessoaOptions();
    setPessoaOptions(options);
  }, [config]);

  const reloadResponsavelOptions = useCallback(async () => {
    const options = await config.loadResponsavelOptions();
    setMembroOptions(options);
  }, [config]);

  const reloadFormaPagamentoOptions = useCallback(async () => {
    const options = await config.loadFormaPagamentoOptions();
    setFormaPagamentoOptions(options);
  }, [config]);

  const reloadContaBancariaOptions = useCallback(async () => {
    const options = await config.loadContaBancariaOptions();
    setContaBancariaOptions(options);
  }, [config]);

  const reloadCartaoOptions = useCallback(async () => {
    const options = await config.loadCartaoOptions();
    setCartaoOptions(options);
  }, [config]);

  const reloadRateioOptions = useCallback(async () => {
    const options = await config.loadRateioOptions();
    setRateioOptions(options);
  }, [config]);

  const salvarComEscolhaDePropagacao = useCallback(async (propagar: boolean) => {
    if (!id || !pendingPropagation) return;
    const { values } = pendingPropagation;
    await runSaving(async () => {
      setActionLoading(true);
      setPropagationError(undefined);
      try {
        if (propagar) await config.update(id, values, { propagarParaVinculada: true });
        else await config.update(id, values);
        invalidateRef.current();
        setPendingPropagation(null);
        navigate(voltarPara);
      } catch (error) {
        // Transação única: nada foi salvo. O diálogo fica aberto com o motivo para tentar de novo.
        setPropagationError(getApiErrorMessage(error));
      } finally {
        setActionLoading(false);
      }
    });
  }, [id, pendingPropagation, config, navigate, voltarPara, runSaving]);

  const propagarParaVinculada = useCallback(() => salvarComEscolhaDePropagacao(true), [salvarComEscolhaDePropagacao]);
  const salvarSemPropagar = useCallback(() => salvarComEscolhaDePropagacao(false), [salvarComEscolhaDePropagacao]);

  /** Fecha o diálogo sem salvar nada: volta ao formulário com as alterações. */
  const dismissPropagation = useCallback(() => {
    setPendingPropagation(null);
    setPropagationError(undefined);
  }, []);

  return {
    unsavedGuard,
    id,
    control,
    handleSubmit,
    errors,
    isSubmitting,
    saving,
    isValid,
    fields,
    append,
    remove,
    watchedValues,
    valorLiquido,
    totalRateios,
    formaPagamentoBehavior,
    optionsLoadError,
    origemCompraPlanejadaId,
    exibeRecorrencia,
    canEdit,
    canEditRateio,
    canAlterarFuturas,
    recurringStartDatePreview,
    automaticRecurringStartPreview,
    loading,
    errorMessage,
    isLoadError,
    detailStatus,
    detailFaturaStatus,
    faturaLocked,
    actionLoading,
    cardInvoicePreview,
    pessoaOptions,
    membroOptions,
    formaPagamentoOptions,
    contaBancariaOptions,
    cartaoOptions,
    rateioOptions,
    setValue,
    onCancel,
    onSubmit,
    pendingValues,
    previaFuturas,
    onConfirmApenas,
    onConfirmAlterarFuturas,
    clearPendingScope,
    grupoParcelamentoId,
    numeroParcela,
    cancelar,
    removerDaFatura,
    estornar,
    pendingDuplicateValues,
    duplicateItems,
    createDespiteDuplicate,
    cancelDuplicateCheck,
    pendingFaturaIndisponivelValues,
    faturaIndisponivelMessage,
    confirmarProximaFatura,
    cancelarFaturaIndisponivel,
    reloadPessoaOptions,
    reloadResponsavelOptions,
    reloadFormaPagamentoOptions,
    reloadContaBancariaOptions,
    reloadCartaoOptions,
    reloadRateioOptions,
    gerarReembolso,
    setGerarReembolso,
    reembolsoData,
    clearReembolso,
    contaVinculada,
    grupoReembolsoId,
    grupoReembolso,
    cancelarReembolso,
    recarregarReembolso,
    grupoResponsaveisId,
    grupoResponsaveis,
    participantes,
    participantePrincipalId,
    isPagar: config.tipo === 'pagar',
    pagamento,
    pendingPropagation,
    propagationError,
    propagarParaVinculada,
    salvarSemPropagar,
    dismissPropagation,
    savedOrigins
  };
}

export type FinancialAccountFormApi = ReturnType<typeof useFinancialAccountForm>;
