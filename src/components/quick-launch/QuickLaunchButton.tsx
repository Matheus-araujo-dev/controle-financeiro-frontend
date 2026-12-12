import { createPortal } from 'react-dom';
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import { DateInput } from '../forms/DateInput';
import { ComboBox } from '../forms/ComboBox';
import { Button } from '../ui/Button';
import { cadastrosApi } from '../../services/http/cadastros-api';
import { financeiroApi } from '../../services/http/financeiro-api';
import { notify } from '../../store/notification-store';
import { getApiErrorMessage, isFaturaIndisponivelError } from '../../services/http/api-error';
import { CurrencyInput } from '../../shared/CurrencyInput';
import { formatCurrencyBRL, parseEditableCurrencyInput, redistributeCurrency, roundCurrency, splitCurrencyEvenly, sumCurrency, toCentavos } from '../../shared/currency';
import { formFieldClass, formLabelClass } from '../forms/FormPrimitives';
import { QuickAddPessoaModal } from '../../features/cadastros/quick-add/QuickAddPessoaModal';
import { QuickAddFormaPagamentoModal } from '../../features/cadastros/quick-add/QuickAddFormaPagamentoModal';
import { QuickAddContaGerencialModal } from '../../features/cadastros/quick-add/QuickAddContaGerencialModal';
import { QuickAddCartaoModal } from '../../features/cadastros/quick-add/QuickAddCartaoModal';
import { QuickAddContaBancariaModal } from '../../features/cadastros/quick-add/QuickAddContaBancariaModal';
import { DuplicateAlertModal } from '../../features/financeiro/financial-account-form/DuplicateAlertModal';
import { FaturaIndisponivelModal } from '../../features/financeiro/financial-account-form/FaturaIndisponivelModal';
import { checkContaPagarDuplicate, checkContaReceberDuplicate, type DuplicateItemSummary } from '../../features/financeiro/financial-rules';
import { mapContaGerencialHierarchyData } from '../../shared/conta-gerencial';
import { handleIntegerPaste, keepOnlyDigits, preventScientificNotation } from '../../shared/number-input';
import type { ComboBoxOption } from '../forms/ComboBox';
import { todayIso } from '../../shared/date';
import { loadAllPages } from '../../shared/load-all-pages';

function QLValorInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [raw, setRaw] = useState('');
  const [focused, setFocused] = useState(false);
  const display = focused ? raw : value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  return (
    <input
      type="text"
      inputMode="decimal"
      value={display}
      onFocus={() => { setRaw(value.toFixed(2).replace('.', ',')); setFocused(true); }}
      onChange={(e) => setRaw(e.target.value)}
      onBlur={() => {
        setFocused(false);
        const parsed = parseEditableCurrencyInput(raw);
        if (parsed !== null && parsed >= 0) onChange(parsed);
      }}
      className="w-28 rounded-xl bg-surface-container ring-1 ring-white/5 px-2 py-1 text-right text-xs font-medium text-on-surface outline-none transition-all focus:ring-2 focus:ring-primary/40"
    />
  );
}

type Option = { label: string; value: string };
type ContaGerencialOption = ComboBoxOption & { responsavelPadraoId?: string | null };
type QuickLaunchTipo = 'pagar' | 'receber' | 'transferencia';
type QuickAddTarget = 'pessoaId' | 'membroId' | null;
type QuickAddContaBancariaTarget = 'origem' | 'destino' | null;

export type QuickLaunchInitialValues = {
  tipo: 'pagar' | 'receber';
  pessoaId?: string;
  pessoaNome?: string;
  membroId?: string;
  membroNome?: string;
  pagadoresAdicionaisIds?: string[];
  membrosNomes?: Record<string, string>;
  valor?: number;
  dataVencimento?: string;
  descricao?: string;
  contaVinculadaOrigemId?: string;
  quantidadeParcelas?: number;
};

function hojeISO() {
  return todayIso();
}

function mergeOption<T extends Option>(list: T[], next: T) {
  return [next, ...list.filter((item) => item.value !== next.value)];
}

export function QuickLaunchButton({
  className,
  style,
  icon,
  children
}: {
  className?: string;
  style?: CSSProperties;
  icon?: ReactNode;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [reembolsoData, setReembolsoData] = useState<QuickLaunchInitialValues | null>(null);

  return (
    <>
      <Button
        type="button"
        title="Lançamento rápido"
        aria-label="Lançamento rápido"
        onClick={() => setOpen(true)}
        variant="primary"
        size="md"
        icon={icon ?? <span className="material-symbols-outlined block text-lg leading-none">add</span>}
        className={className}
        style={style}
      >
        {children}
      </Button>
      {open ? (
        <QuickLaunchModal
          onClose={() => setOpen(false)}
          onGerarReembolso={(data) => { setOpen(false); setReembolsoData(data); }}
        />
      ) : null}
      {reembolsoData ? (
        <QuickLaunchModal
          initialValues={reembolsoData}
          isReembolso
          onClose={() => setReembolsoData(null)}
        />
      ) : null}
    </>
  );
}

/** Opções de apoio: todas as páginas, com o mesmo tamanho de página em todas as listas (BUG-43). */
const BASE_QUERY = { pageSize: 200, search: '' } as const;
const STALE_5MIN = 5 * 60_000;

export function QuickLaunchModal({
  onClose,
  initialValues,
  isReembolso,
  onGerarReembolso
}: {
  onClose: () => void;
  initialValues?: QuickLaunchInitialValues;
  isReembolso?: boolean;
  onGerarReembolso?: (data: QuickLaunchInitialValues) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    void queryClient.invalidateQueries({ queryKey: ['ql-pessoas'] });
    void queryClient.invalidateQueries({ queryKey: ['ql-recebedores'] });
    void queryClient.invalidateQueries({ queryKey: ['ql-membros'] });
  }, [queryClient]);

  const initialDate = useRef(hojeISO());
  const [tipo, setTipo] = useState<QuickLaunchTipo>(() => initialValues?.tipo ?? 'pagar');
  const [descricao, setDescricao] = useState(() => initialValues?.descricao ?? '');
  const [valor, setValor] = useState(() => initialValues?.valor ?? 0);
  const [quantidadeParcelas, setQuantidadeParcelas] = useState(() => initialValues?.quantidadeParcelas ?? 1);
  const [parcelasRaw, setParcelasRaw] = useState(() => String(initialValues?.quantidadeParcelas ?? 1));
  const [parcelamentoMode, setParcelamentoMode] = useState<'total' | 'parcela'>('total');
  const [dataVencimento, setDataVencimento] = useState(() => initialValues?.dataVencimento ?? initialDate.current);
  const [jaLiquidada, setJaLiquidada] = useState(false);
  const [dataLiquidacao, setDataLiquidacao] = useState(hojeISO());
  const [contaBancariaLiquidacaoId, setContaBancariaLiquidacaoId] = useState('');
  const [pessoaId, setPessoaId] = useState(() => initialValues?.pessoaId ?? '');
  const [membroId, setMembroId] = useState(() => initialValues?.membroId ?? '');
  const [pagadoresAdicionaisIds, setPagadoresAdicionaisIds] = useState<string[]>(() => initialValues?.pagadoresAdicionaisIds ?? []);
  const [membrosValores, setMembrosValores] = useState<number[]>([]);
  const [addingMembroId, setAddingMembroId] = useState('');
  const [formaPagamentoId, setFormaPagamentoId] = useState('');
  const [cartaoId, setCartaoId] = useState('');
  const [contaGerencialId, setContaGerencialId] = useState('');
  const [gerarReembolso, setGerarReembolso] = useState(false);
  // transferência
  const [contaOrigemId, setContaOrigemId] = useState('');
  const [contaDestinoId, setContaDestinoId] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  type LaunchFn = () => Promise<string | void>;
  type OnSuccessFn = (id?: string) => Promise<void> | void;
  const [pendingLaunch, setPendingLaunch] = useState<{ fn: LaunchFn; retryFn: LaunchFn; items: DuplicateItemSummary[]; onSuccess: OnSuccessFn } | null>(null);
  const [pendingFaturaIndisponivel, setPendingFaturaIndisponivel] = useState<{ retryFn: LaunchFn; message: string; onSuccess: OnSuccessFn } | null>(null);
  const lastAutoFilledContaRef = useRef<string | null>(null);
  const lastAutoFilledMembroRef = useRef<string | null>(null);

  const isDirty =
    descricao.trim() !== '' ||
    valor !== 0 ||
    pessoaId !== '' ||
    membroId !== '' ||
    pagadoresAdicionaisIds.length > 0 ||
    formaPagamentoId !== '' ||
    contaGerencialId !== '' ||
    contaOrigemId !== '' ||
    contaDestinoId !== '' ||
    dataVencimento !== initialDate.current;

  const isDirtyRef = useRef(isDirty);
  const confirmCloseRef = useRef(confirmClose);
  isDirtyRef.current = isDirty;
  confirmCloseRef.current = confirmClose;

  function requestClose() {
    if (isDirtyRef.current) {
      setConfirmClose(true);
    } else {
      onClose();
    }
  }

  // Itens adicionados via QuickAdd nesta sessão (aparecem no topo da lista)
  // Pré-populado com pessoas passadas via initialValues para evitar exibir UUID no chip
  const [extraPessoas, setExtraPessoas] = useState<Option[]>(() => {
    const seed: Option[] = [];
    const nomes = initialValues?.membrosNomes ?? {};
    if (initialValues?.pessoaId && initialValues?.pessoaNome)
      seed.push({ value: initialValues.pessoaId, label: initialValues.pessoaNome });
    if (initialValues?.membroId && (initialValues?.membroNome ?? nomes[initialValues.membroId]))
      seed.push({ value: initialValues.membroId, label: (initialValues.membroNome ?? nomes[initialValues.membroId])! });
    for (const id of initialValues?.pagadoresAdicionaisIds ?? []) {
      const nome = nomes[id];
      if (nome) seed.push({ value: id, label: nome });
    }
    return seed;
  });
  const [extraFormas, setExtraFormas] = useState<Array<Option & { ehCartao: boolean; baixarAutomaticamente: boolean }>>([]);
  const [extraCartoes, setExtraCartoes] = useState<Option[]>([]);
  const [extraContasDespesa, setExtraContasDespesa] = useState<ContaGerencialOption[]>([]);
  const [extraContasReceita, setExtraContasReceita] = useState<ContaGerencialOption[]>([]);
  const [extraContasBancarias, setExtraContasBancarias] = useState<Option[]>([]);

  const [quickAddPessoaTarget, setQuickAddPessoaTarget] = useState<QuickAddTarget>(null);
  const [quickAddFormaOpen, setQuickAddFormaOpen] = useState(false);
  const [quickAddContaOpen, setQuickAddContaOpen] = useState(false);
  const [quickAddCartaoOpen, setQuickAddCartaoOpen] = useState(false);
  const [quickAddContaBancariaTarget, setQuickAddContaBancariaTarget] = useState<QuickAddContaBancariaTarget>(null);

  // React Query: cache com staleTime alto — re-abrir o modal não refaz chamadas
  const [pessoasResult, recebedoresResult, membrosResult, pagadoresResult, formasResult, cartoesResult, despesaResult, receitaResult, contasBancariasResult] = useQueries({
    queries: [
      { queryKey: ['ql-pessoas'], queryFn: () => loadAllPages((page) => cadastrosApi.pessoas.listar({ ...BASE_QUERY, page, ativo: true })), staleTime: STALE_5MIN },
      { queryKey: ['ql-recebedores'], queryFn: () => loadAllPages((page) => cadastrosApi.pessoas.listar({ ...BASE_QUERY, page, ativo: true, ehRecebedor: true })), staleTime: STALE_5MIN },
      { queryKey: ['ql-membros'], queryFn: () => loadAllPages((page) => cadastrosApi.pessoas.listar({ ...BASE_QUERY, page, ativo: true, ehPagador: true, ehRecebedor: true })), staleTime: STALE_5MIN },
      { queryKey: ['ql-pagadores'], queryFn: () => loadAllPages((page) => cadastrosApi.pessoas.listar({ ...BASE_QUERY, page, ativo: true, ehPagador: true })), staleTime: STALE_5MIN },
      { queryKey: ['ql-formas'], queryFn: () => loadAllPages((page) => cadastrosApi.formasPagamento.listar({ ...BASE_QUERY, page, ativo: true })), staleTime: STALE_5MIN },
      { queryKey: ['ql-cartoes'], queryFn: () => loadAllPages((page) => cadastrosApi.cartoes.listar({ ...BASE_QUERY, page, ativo: true })), staleTime: STALE_5MIN },
      { queryKey: ['ql-contas-despesa'], queryFn: () => loadAllPages((page) => cadastrosApi.contasGerenciais.listar({ ...BASE_QUERY, page, tipo: 'Despesa', ativo: true })), staleTime: STALE_5MIN },
      { queryKey: ['ql-contas-receita'], queryFn: () => loadAllPages((page) => cadastrosApi.contasGerenciais.listar({ ...BASE_QUERY, page, tipo: 'Receita', ativo: true })), staleTime: STALE_5MIN },
      { queryKey: ['ql-contas-bancarias'], queryFn: () => loadAllPages((page) => cadastrosApi.contasBancarias.listar({ ...BASE_QUERY, page, ativo: true })), staleTime: STALE_5MIN },
    ],
  });

  const pessoas = useMemo<Option[]>(() => {
    const fromServer = pessoasResult.data?.items.map((p) => ({ label: p.nome, value: p.id })) ?? [];
    return [...extraPessoas, ...fromServer.filter((p) => !extraPessoas.some((e) => e.value === p.value))];
  }, [extraPessoas, pessoasResult.data]);

  const pagadores = useMemo<Option[]>(() => {
    const fromServer = pagadoresResult.data?.items.map((p) => ({ label: p.nome, value: p.id })) ?? [];
    return [...extraPessoas, ...fromServer.filter((p) => !extraPessoas.some((e) => e.value === p.value))];
  }, [extraPessoas, pagadoresResult.data]);

  const pessoaContaGerencialMap = useMemo(() => {
    const map = new Map<string, { despesaId?: string; receitaId?: string }>();
    const allItems = [
      ...(pessoasResult.data?.items ?? []),
      ...(recebedoresResult.data?.items ?? []),
      ...(membrosResult.data?.items ?? []),
      ...(pagadoresResult.data?.items ?? [])
    ];
    allItems.forEach((p) => {
      if (!map.has(p.id) && (p.contaGerencialDespesaId || p.contaGerencialReceitaId)) {
        map.set(p.id, {
          despesaId: p.contaGerencialDespesaId ?? undefined,
          receitaId: p.contaGerencialReceitaId ?? undefined
        });
      }
    });
    return map;
  }, [pessoasResult.data, recebedoresResult.data, membrosResult.data, pagadoresResult.data]);

  const membros = useMemo<Option[]>(() => {
    const fromServer = membrosResult.data?.items.map((p) => ({ label: p.nome, value: p.id })) ?? [];
    return [...extraPessoas, ...fromServer.filter((p) => !extraPessoas.some((e) => e.value === p.value))];
  }, [extraPessoas, membrosResult.data]);

  const recebedores = useMemo<Option[]>(() => {
    const fromServer = recebedoresResult.data?.items.map((p) => ({ label: p.nome, value: p.id })) ?? [];
    return [...extraPessoas, ...fromServer.filter((p) => !extraPessoas.some((e) => e.value === p.value))];
  }, [extraPessoas, recebedoresResult.data]);

  const formas = useMemo<Array<Option & { ehCartao: boolean; baixarAutomaticamente: boolean }>>(() => {
    const fromServer = formasResult.data?.items.map((f) => ({ label: f.nome, value: f.id, ehCartao: f.ehCartao, baixarAutomaticamente: f.baixarAutomaticamente })) ?? [];
    return [...extraFormas, ...fromServer.filter((f) => !extraFormas.some((e) => e.value === f.value))];
  }, [extraFormas, formasResult.data]);

  const cartoes = useMemo<Option[]>(() => {
    const fromServer = cartoesResult.data?.items.map((c) => ({ label: `${c.nome} - final ${c.numeroFinal}`, value: c.id })) ?? [];
    return [...extraCartoes, ...fromServer.filter((c) => !extraCartoes.some((e) => e.value === c.value))];
  }, [extraCartoes, cartoesResult.data]);

  const contasDespesa = useMemo<ContaGerencialOption[]>(() => {
    const items = despesaResult.data?.items ?? [];
    const byId = new Map(items.map((i) => [i.id, i]));
    const fromServer = mapContaGerencialHierarchyData(items).map(({ value, main, chain }) => ({
      value,
      displayText: main,
      responsavelPadraoId: byId.get(value)?.membroPadraoId ?? null,
      label: chain ? (
        <span>
          {main} <span className="text-on-surface-variant/50 text-xs font-normal">{chain}</span>
        </span>
      ) : main
    }));
    return [...extraContasDespesa, ...fromServer.filter((c) => !extraContasDespesa.some((e) => e.value === c.value))];
  }, [extraContasDespesa, despesaResult.data]);

  const contasReceita = useMemo<ContaGerencialOption[]>(() => {
    const items = receitaResult.data?.items ?? [];
    const byId = new Map(items.map((i) => [i.id, i]));
    const fromServer = mapContaGerencialHierarchyData(items).map(({ value, main, chain }) => ({
      value,
      displayText: main,
      responsavelPadraoId: byId.get(value)?.membroPadraoId ?? null,
      label: chain ? (
        <span>
          {main} <span className="text-on-surface-variant/50 text-xs font-normal">{chain}</span>
        </span>
      ) : main
    }));
    return [...extraContasReceita, ...fromServer.filter((c) => !extraContasReceita.some((e) => e.value === c.value))];
  }, [extraContasReceita, receitaResult.data]);

  // Auto-fill conta gerencial a partir da pessoa selecionada
  useEffect(() => {
    if (!pessoaId) return;
    const contaIds = pessoaContaGerencialMap.get(pessoaId);
    const contaId = tipo === 'pagar' ? contaIds?.despesaId : contaIds?.receitaId;
    const manuallyChanged = contaGerencialId && contaGerencialId !== lastAutoFilledContaRef.current;
    if (manuallyChanged) return;
    if (contaId) {
      setContaGerencialId(contaId);
      lastAutoFilledContaRef.current = contaId;
    } else {
      if (contaGerencialId === lastAutoFilledContaRef.current) setContaGerencialId('');
      lastAutoFilledContaRef.current = null;
    }
  }, [pessoaId, tipo, contaGerencialId, pessoaContaGerencialMap]);

  // Mapa unificado id→nome de todas as listas de pessoas para resolução de labels nos chips
  const pessoaLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const arr of [extraPessoas, pessoas, recebedores, membros, pagadores]) {
      for (const p of arr) {
        if (!map.has(p.value)) map.set(p.value, p.label);
      }
    }
    return map;
  }, [extraPessoas, pessoas, recebedores, membros, pagadores]);

  // Auto-fill pagador a partir da conta gerencial selecionada
  const contasGerenciais = tipo === 'pagar' ? contasDespesa : contasReceita;
  useEffect(() => {
    if (!contaGerencialId) return;
    const option = contasGerenciais.find((c) => c.value === contaGerencialId);
    const responsavelPadraoId = option?.responsavelPadraoId;
    if (!responsavelPadraoId) return;
    const manuallyChanged = membroId && membroId !== lastAutoFilledMembroRef.current;
    if (manuallyChanged) return;
    setMembroId(responsavelPadraoId);
    lastAutoFilledMembroRef.current = responsavelPadraoId;
  }, [contaGerencialId, contasGerenciais, membroId]);

  const contasBancarias = useMemo<Option[]>(() => {
    const fromServer = (contasBancariasResult.data?.items ?? []).map((c) => ({ label: c.nome, value: c.id }));
    return [...extraContasBancarias, ...fromServer.filter((c) => !extraContasBancarias.some((e) => e.value === c.value))];
  }, [extraContasBancarias, contasBancariasResult.data]);

  const someQueryErrored = [pessoasResult, formasResult, cartoesResult, despesaResult, receitaResult, contasBancariasResult].some((r) => r.isError);
  useEffect(() => {
    if (someQueryErrored) {
      notify('error', 'Falha ao carregar opções do lançamento rápido');
    }
  }, [someQueryErrored]);

  // Scroll lock + inert no shell + foco na abertura + focus trap + Escape
  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    const shell = document.querySelector<HTMLElement>('[data-testid="admin-shell"]');
    const previousAriaHidden = shell?.getAttribute('aria-hidden');

    document.body.style.overflow = 'hidden';
    document.body.classList.add('quick-launch-open');
    shell?.setAttribute('aria-hidden', 'true');
    shell?.setAttribute('inert', '');

    // Foca o primeiro elemento focável do modal
    const firstFocusable = dialogRef.current?.querySelector<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    firstFocusable?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      if (confirmCloseRef.current) {
        setConfirmClose(false);
      } else if (isDirtyRef.current) {
        setConfirmClose(true);
      } else {
        onClose();
      }
    }

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.classList.remove('quick-launch-open');
      if (shell) {
        shell.removeAttribute('inert');
        if (previousAriaHidden == null) {
          shell.removeAttribute('aria-hidden');
        } else {
          shell.setAttribute('aria-hidden', previousAriaHidden);
        }
      }
      document.removeEventListener('keydown', handleKeyDown);
      previouslyFocused?.focus();
    };
  }, [onClose]);

  const formaSelecionada = useMemo(() => formas.find((forma) => forma.value === formaPagamentoId), [formas, formaPagamentoId]);
  const exigeCartao = tipo === 'pagar' && Boolean(formaSelecionada?.ehCartao);

  useEffect(() => {
    if (!exigeCartao) {
      setCartaoId('');
    }
  }, [exigeCartao]);

  // Auto-toggle "já liquidada" quando a forma de pagamento tem baixa automática
  useEffect(() => {
    const forma = formas.find((f) => f.value === formaPagamentoId);
    const deveToggle = Boolean(forma?.baixarAutomaticamente && !forma.ehCartao);
    setJaLiquidada(deveToggle);
    if (deveToggle) {
      setDataLiquidacao(dataVencimento);
    } else {
      setContaBancariaLiquidacaoId('');
    }
  }, [formaPagamentoId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Divisão entre pagadores: valores manuais só valem enquanto cobrem todos os pagadores
  // selecionados; sem isso, divisão igual em centavos (resto no último).
  const pagadoresSelecionadosIds = [membroId, ...pagadoresAdicionaisIds].filter(Boolean);
  const divisaoValores = membrosValores.length === pagadoresSelecionadosIds.length
    ? membrosValores
    : splitCurrencyEvenly(valor, pagadoresSelecionadosIds.length);
  const divisaoDiferencaCentavos = toCentavos(valor) - toCentavos(sumCurrency(divisaoValores));
  const divisaoFecha = pagadoresSelecionadosIds.length < 2 || divisaoDiferencaCentavos === 0;

  function changeValor(nextValor: number) {
    setValor(nextValor);
    // A divisão manual foi feita para o valor anterior; mantê-la deixaria a soma errada.
    setMembrosValores([]);
  }

  const podeSalvar = tipo === 'transferencia'
    ? valor > 0 && Boolean(contaOrigemId) && Boolean(contaDestinoId) && contaOrigemId !== contaDestinoId
    : descricao.trim().length > 0 &&
      valor > 0 &&
      divisaoFecha &&
      Boolean(pessoaId) &&
      Boolean(membroId) &&
      Boolean(formaPagamentoId) &&
      Boolean(contaGerencialId) &&
      (!exigeCartao || Boolean(cartaoId)) &&
      (!jaLiquidada || Boolean(contaBancariaLiquidacaoId));

  async function buildOnSuccess(createdId?: string) {
    if (!isReembolso && gerarReembolso && onGerarReembolso && createdId) {
      let reembolsoDate = dataVencimento;
      let reembolsoParcelas = quantidadeParcelas;
      let membroNome: string | undefined;
      let pessoaNome: string | undefined;

      // Para compras de cartão, buscar a conta criada para obter a data real da
      // primeira parcela (calculada pelo backend com base no ciclo do cartão)
      if (exigeCartao) {
        try {
          const criada = await financeiroApi.contasPagar.obterPorId(createdId);
          reembolsoDate = criada.dataVencimento;
          reembolsoParcelas = criada.quantidadeParcelas;
          membroNome = criada.pagadorNome ?? undefined;
          pessoaNome = criada.recebedorNome;
        } catch {
          // se falhar, usa os valores atuais do form
        }
      }

      // Nos dois tipos o form envia pessoaId→API.recebedorId e membroId→API.pagadorId.
      // O reembolso inverte os papéis: quem pagou (membroId) passa a receber
      // (reembolso.pessoaId) e quem recebeu (pessoaId) passa a pagar (reembolso.membroId).
      const reembolsoPessoaId = membroId;
      const reembolsoMembroId = pessoaId;
      const reembolsoPessoaNome = pessoaLabelMap.get(membroId) ?? membroNome;
      const reembolsoMembroNome = pessoaLabelMap.get(pessoaId) ?? pessoaNome;
      const reembolsoNomesMap: Record<string, string> =
        reembolsoMembroId && reembolsoMembroNome ? { [reembolsoMembroId]: reembolsoMembroNome } : {};

      onGerarReembolso({
        tipo: tipo === 'pagar' ? 'receber' : 'pagar',
        pessoaId: reembolsoPessoaId,
        pessoaNome: reembolsoPessoaNome,
        membroId: reembolsoMembroId || undefined,
        membroNome: reembolsoMembroNome,
        pagadoresAdicionaisIds: undefined,
        membrosNomes: Object.keys(reembolsoNomesMap).length > 0 ? reembolsoNomesMap : undefined,
        valor,
        dataVencimento: reembolsoDate,
        descricao: `Reembolso: ${descricao.trim()}`,
        contaVinculadaOrigemId: createdId,
        quantidadeParcelas: reembolsoParcelas
      });
    } else {
      onClose();
    }
  }

  async function performLaunch(
    launchFn: () => Promise<string | void>,
    retryFn?: () => Promise<string | void>,
    onSuccess?: (id?: string) => Promise<void> | void
  ) {
    setSaving(true);
    try {
      const createdId = await launchFn();
      if (onSuccess) await onSuccess(typeof createdId === 'string' ? createdId : undefined);
      else onClose();
    } catch (error) {
      if (isFaturaIndisponivelError(error) && retryFn) {
        setPendingFaturaIndisponivel({ retryFn, message: getApiErrorMessage(error), onSuccess: onSuccess ?? (() => onClose()) });
        return;
      }
      notify('error', 'Falha ao criar lançamento', getApiErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmit() {
    if (!podeSalvar) return;

    if (tipo === 'transferencia') {
      await performLaunch(async () => {
        await financeiroApi.transferencias.criar({
          contaBancariaOrigemId: contaOrigemId,
          contaBancariaDestinoId: contaDestinoId,
          valor,
          dataTransferencia: dataVencimento,
          descricao: descricao.trim() || undefined
        });
        notify('success', 'Transferência registrada');
      });
      return;
    }

    const base = {
      numeroDocumento: null,
      dataEmissao: exigeCartao ? dataVencimento : hojeISO(),
      dataVencimento,
      formaPagamentoId,
      cartaoId: exigeCartao ? cartaoId : null,
      contaBancariaId: jaLiquidada ? contaBancariaLiquidacaoId || null : null,
      dataLiquidacao: jaLiquidada ? dataLiquidacao : null,
      valorOriginal: valor,
      valorDesconto: 0,
      valorJuros: 0,
      valorMulta: 0,
      quantidadeParcelas,
      descricao: descricao.trim(),
      observacao: null,
      rateios: [{ contaGerencialId, valor }],
      recorrencia: null
    };

    function buildLaunchFn(forcarProximaFatura: boolean): () => Promise<string> {
      const allRespIds = [membroId, ...pagadoresAdicionaisIds].filter(Boolean);
      const temMultiplos = allRespIds.length >= 2;
      const valoresOk = membrosValores.length === allRespIds.length;

      if (tipo === 'pagar') {
        return async () => {
          const result = await financeiroApi.contasPagar.criar({
            ...base,
            origemCompraPlanejadaId: null,
            pagadorId: membroId,
            recebedorId: pessoaId,
            dataCompra: exigeCartao ? dataVencimento : null,
            forcarProximaFatura,
            contaVinculadaOrigemId: initialValues?.contaVinculadaOrigemId ?? null,
            ...(temMultiplos && { pagadoresAdicionaisIds: allRespIds }),
            ...(temMultiplos && valoresOk && { valoresPorPagador: membrosValores })
          });
          notify('success', 'Lançamento criado', base.descricao);
          return result.id;
        };
      }
      return async () => {
        const result = await financeiroApi.contasReceber.criar({
          ...base,
          recebedorId: pessoaId,
          pagadorId: membroId,
          contaVinculadaOrigemId: initialValues?.contaVinculadaOrigemId ?? null,
          ...(temMultiplos && { pagadoresAdicionaisIds: allRespIds }),
          ...(temMultiplos && valoresOk && { valoresPorPagador: membrosValores })
        });
        notify('success', 'Lançamento criado', base.descricao);
        return result.id;
      };
    }

    const launchFn = buildLaunchFn(false);
    const launchFnForcado = buildLaunchFn(true);

    setSaving(true);
    try {
      const duplicates = await (tipo === 'pagar'
        ? checkContaPagarDuplicate(base.descricao, base.dataVencimento, pessoaId, valor)
        : checkContaReceberDuplicate(base.descricao, base.dataVencimento, membroId, valor));

      if (duplicates) {
        setPendingLaunch({ fn: launchFn, retryFn: launchFnForcado, items: duplicates, onSuccess: buildOnSuccess });
        return;
      }
    } finally {
      setSaving(false);
    }

    await performLaunch(launchFn, launchFnForcado, buildOnSuccess);
  }

  function resetFormForAnother() {
    // Keep stable fields: tipo, pessoaId, membroId, formaPagamentoId, contaGerencialId, cartaoId
    // Reset transient fields: descricao, valor, dataVencimento, parcelas, liquidação
    setDescricao('');
    setValor(0);
    setQuantidadeParcelas(1);
    setParcelasRaw('1');
    setParcelamentoMode('total');
    setDataVencimento(hojeISO());
    setJaLiquidada(false);
    setDataLiquidacao(hojeISO());
    setContaBancariaLiquidacaoId('');
    setGerarReembolso(false);
    setMembrosValores([]);
  }

  async function handleSaveAndLaunchAnother() {
    if (!podeSalvar) return;

    const base = {
      numeroDocumento: null,
      dataEmissao: exigeCartao ? dataVencimento : hojeISO(),
      dataVencimento,
      formaPagamentoId,
      cartaoId: exigeCartao ? cartaoId : null,
      contaBancariaId: jaLiquidada ? contaBancariaLiquidacaoId || null : null,
      dataLiquidacao: jaLiquidada ? dataLiquidacao : null,
      valorOriginal: valor,
      valorDesconto: 0,
      valorJuros: 0,
      valorMulta: 0,
      quantidadeParcelas,
      descricao: descricao.trim(),
      observacao: null,
      rateios: [{ contaGerencialId, valor }],
      recorrencia: null
    };

    function buildLaunchFn(forcarProximaFatura: boolean): () => Promise<string> {
      const allRespIds = [membroId, ...pagadoresAdicionaisIds].filter(Boolean);
      const temMultiplos = allRespIds.length >= 2;
      const valoresOk = membrosValores.length === allRespIds.length;

      if (tipo === 'pagar') {
        return async () => {
          const result = await financeiroApi.contasPagar.criar({
            ...base,
            origemCompraPlanejadaId: null,
            pagadorId: membroId,
            recebedorId: pessoaId,
            dataCompra: exigeCartao ? dataVencimento : null,
            forcarProximaFatura,
            contaVinculadaOrigemId: null,
            ...(temMultiplos && { pagadoresAdicionaisIds: allRespIds }),
            ...(temMultiplos && valoresOk && { valoresPorPagador: membrosValores })
          });
          notify('success', 'Lançamento criado', base.descricao);
          return result.id;
        };
      }
      return async () => {
        const result = await financeiroApi.contasReceber.criar({
          ...base,
          recebedorId: pessoaId,
          pagadorId: membroId,
          contaVinculadaOrigemId: null,
          ...(temMultiplos && { pagadoresAdicionaisIds: allRespIds }),
          ...(temMultiplos && valoresOk && { valoresPorPagador: membrosValores })
        });
        notify('success', 'Lançamento criado', base.descricao);
        return result.id;
      };
    }

    const launchFn = buildLaunchFn(false);
    const launchFnForcado = buildLaunchFn(true);

    setSaving(true);
    try {
      const duplicates = await (tipo === 'pagar'
        ? checkContaPagarDuplicate(base.descricao, base.dataVencimento, pessoaId, valor)
        : checkContaReceberDuplicate(base.descricao, base.dataVencimento, membroId, valor));

      if (duplicates) {
        setPendingLaunch({
          fn: launchFn,
          retryFn: launchFnForcado,
          items: duplicates,
          onSuccess: () => resetFormForAnother()
        });
        return;
      }
    } finally {
      setSaving(false);
    }

    await performLaunch(launchFn, launchFnForcado, () => resetFormForAnother());
  }

  function handleTipoChange(nextTipo: QuickLaunchTipo) {
    setTipo(nextTipo);
    setPessoaId('');
    setMembroId('');
    setPagadoresAdicionaisIds([]);
    setAddingMembroId('');
    setMembrosValores([]);
    setContaGerencialId('');
    setCartaoId('');
    setContaOrigemId('');
    setContaDestinoId('');
    setJaLiquidada(false);
    setContaBancariaLiquidacaoId('');
  }

  function handlePessoaSuccess(target: QuickAddTarget, newId: string, label: string) {
    setExtraPessoas((current) => mergeOption(current, { value: newId, label }));
    if (target === 'pessoaId') setPessoaId(newId);
    if (target === 'membroId') setMembroId(newId);
    setQuickAddPessoaTarget(null);
  }

  function handleFormaSuccess(newId: string, label: string) {
    setExtraFormas((current) => mergeOption(current, { value: newId, label, ehCartao: false, baixarAutomaticamente: false }));
    setFormaPagamentoId(newId);
    setQuickAddFormaOpen(false);
  }

  function handleContaGerencialSuccess(newId: string, label: string) {
    const nextOption: ContaGerencialOption = { value: newId, label, displayText: label };
    if (tipo === 'pagar') {
      setExtraContasDespesa((current) => [nextOption, ...current.filter((item) => item.value !== newId)]);
    } else {
      setExtraContasReceita((current) => [nextOption, ...current.filter((item) => item.value !== newId)]);
    }
    setContaGerencialId(newId);
    setQuickAddContaOpen(false);
  }

  function handleCartaoSuccess(newId: string, label: string) {
    setExtraCartoes((current) => mergeOption(current, { value: newId, label }));
    setCartaoId(newId);
    setQuickAddCartaoOpen(false);
  }

  function handleContaBancariaSuccess(target: QuickAddContaBancariaTarget, newId: string, label: string) {
    setExtraContasBancarias((current) => mergeOption(current, { value: newId, label }));
    if (target === 'origem') setContaOrigemId(newId);
    if (target === 'destino') setContaDestinoId(newId);
    setQuickAddContaBancariaTarget(null);
  }

  const toggleLabel = tipo === 'receber' ? 'Já recebida?' : 'Já liquidada?';
  const dataLiquidacaoLabel = tipo === 'receber' ? 'Data de Recebimento' : 'Data de Liquidação';
  const vencimentoLabel = exigeCartao ? 'Data da compra' : 'Vencimento';

  const modal = (
    <div className="fixed inset-0 z-[1000] bg-black/80 sm:px-4 sm:py-6">
      <div className="flex h-full items-center justify-center">
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          className="relative flex h-dvh max-h-dvh w-full max-w-3xl flex-col overflow-hidden bg-surface-container-low pt-safe shadow-2xl sm:h-auto sm:max-h-[calc(100dvh-3rem)] sm:rounded-3xl sm:border sm:border-white/10 sm:pt-0"
        >
          <div className="flex-1 overflow-y-auto overflow-x-hidden px-4 pt-4 sm:p-7 sm:pb-0">
            <div className="mb-4 flex items-center gap-3 sm:mb-6">
              <div className="grid h-10 w-10 place-items-center rounded-xl border border-white/5 bg-surface-container text-primary shadow sm:h-12 sm:w-12">
                <span className="material-symbols-outlined text-2xl" style={{ fontVariationSettings: "'FILL' 1" }}>bolt</span>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Operação rápida</p>
                <h3 id={titleId} className="font-headline text-lg font-bold text-on-surface">Lançamento rápido</h3>
              </div>
            </div>

            <div className="mb-4 grid grid-cols-3 gap-2 rounded-xl bg-surface-container p-1 sm:mb-6">
              {[
                { label: 'Vou pagar', sublabel: 'Despesa', value: 'pagar' as const, icon: 'payments' },
                { label: 'Vou receber', sublabel: 'Receita', value: 'receber' as const, icon: 'account_balance_wallet' },
                { label: 'Transferir', sublabel: 'Entre contas', value: 'transferencia' as const, icon: 'swap_horiz' }
              ].map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => handleTipoChange(option.value)}
                  className={`flex flex-col items-center justify-center gap-0.5 h-12 sm:h-14 rounded-lg text-sm font-bold transition-colors ${
                    tipo === option.value ? 'bg-primary/20 text-primary' : 'text-on-surface-variant hover:bg-primary/10 hover:text-primary'
                  }`}
                >
                  <span className="material-symbols-outlined text-base" style={{ fontVariationSettings: "'FILL' 1" }}>{option.icon}</span>
                  <span className="text-xs">{option.label}</span>
                </button>
              ))}
            </div>

            {tipo === 'transferencia' ? (
              <div className="grid grid-cols-2 gap-x-3 gap-y-4 md:gap-6">
                <div className="col-span-2 space-y-2 md:col-span-1">
                  <label className={formLabelClass}>Conta origem</label>
                  <ComboBox
                    aria-label="Conta origem"
                    value={contaOrigemId}
                    onChange={setContaOrigemId}
                    options={contasBancarias.filter((c) => c.value !== contaDestinoId)}
                    placeholder="Selecionar conta..."
                    onAddNew={() => setQuickAddContaBancariaTarget('origem')}
                    addNewLabel="Nova conta bancária"
                  />
                </div>

                <div className="col-span-2 space-y-2 md:col-span-1">
                  <label className={formLabelClass}>Conta destino</label>
                  <ComboBox
                    aria-label="Conta destino"
                    value={contaDestinoId}
                    onChange={setContaDestinoId}
                    options={contasBancarias.filter((c) => c.value !== contaOrigemId)}
                    placeholder="Selecionar conta..."
                    onAddNew={() => setQuickAddContaBancariaTarget('destino')}
                    addNewLabel="Nova conta bancária"
                  />
                </div>

                <div className="space-y-2">
                  <label className={formLabelClass}>Valor</label>
                  <CurrencyInput value={valor} onChange={(nextValue) => changeValor(nextValue ?? 0)} className={formFieldClass} />
                </div>

                <div className="space-y-2">
                  <label className={formLabelClass}>Data</label>
                  <DateInput ariaLabel="Data da transferência" value={dataVencimento} onChange={setDataVencimento} />
                </div>

                <div className="col-span-2 space-y-2">
                  <label className={formLabelClass}>Descrição (opcional)</label>
                  <input
                    className={formFieldClass}
                    value={descricao}
                    onChange={(event) => setDescricao(event.target.value)}
                    placeholder="Ex: Reserva de emergência"
                    autoFocus
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-x-3 gap-y-4 md:gap-6">
                {/* Row 1: Descrição */}
                <div className="col-span-2 space-y-2">
                  <label className={formLabelClass}>Descrição</label>
                  <input
                    className={formFieldClass}
                    value={descricao}
                    onChange={(event) => setDescricao(event.target.value)}
                    placeholder={tipo === 'pagar' ? 'Ex: Mercado da semana' : 'Ex: Salário'}
                    autoFocus
                  />
                </div>

                {/* Row 2: Recebedor | Conta gerencial | Pagador (só o combobox de adicionar) */}
                {(() => {
                  const allRespIds = pagadoresSelecionadosIds;
                  const count = allRespIds.length;
                  const totalValores = sumCurrency(divisaoValores);
                  const totalFecha = count > 1 && divisaoFecha;

                  function getValorForIndex(i: number) {
                    return divisaoValores[i] ?? 0;
                  }

                  function handleValorChange(changedIdx: number, newValor: number) {
                    setMembrosValores(redistributeCurrency(valor, count, changedIdx, newValor));
                  }

                  function removeResp(rid: string) {
                    if (rid === membroId) {
                      const [next, ...rest] = pagadoresAdicionaisIds;
                      setMembroId(next ?? '');
                      setPagadoresAdicionaisIds(rest ?? []);
                    } else {
                      setPagadoresAdicionaisIds(pagadoresAdicionaisIds.filter((x) => x !== rid));
                    }
                    setMembrosValores([]);
                  }

                  return (
                    <>
                      <div className="col-span-2 grid grid-cols-1 gap-4 md:grid-cols-3">
                        <div className="space-y-2">
                          <label className={formLabelClass}>Recebedor</label>
                          <ComboBox
                            aria-label="Recebedor"
                            value={pessoaId}
                            onChange={setPessoaId}
                            options={tipo === 'pagar' ? recebedores : membros}
                            placeholder="Selecionar pessoa..."
                            onAddNew={() => setQuickAddPessoaTarget('pessoaId')}
                            addNewLabel="Nova pessoa"
                          />
                        </div>

                        <div className="space-y-2">
                          <label className={formLabelClass}>Categoria</label>
                          <ComboBox
                            aria-label="Categoria"
                            value={contaGerencialId}
                            onChange={setContaGerencialId}
                            options={contasGerenciais}
                            placeholder="Selecionar..."
                            onAddNew={() => setQuickAddContaOpen(true)}
                            addNewLabel="Nova categoria"
                            maxVisible={50}
                          />
                        </div>

                        <div className="space-y-2">
                          <label className={formLabelClass}>
                            {`Pagador${pagadoresAdicionaisIds.length > 0 ? 'es' : ''}`}
                          </label>
                          <ComboBox
                            aria-label="Adicionar pagador"
                            value={addingMembroId}
                            onChange={(val) => {
                              if (!val) return;
                              if (!membroId) {
                                setMembroId(val);
                              } else {
                                setPagadoresAdicionaisIds([...pagadoresAdicionaisIds, val]);
                              }
                              setMembrosValores([]);
                              setAddingMembroId('');
                            }}
                            options={(tipo === 'pagar' ? membros : pagadores).filter((r) => r.value !== membroId && !pagadoresAdicionaisIds.includes(r.value))}
                            placeholder="Adicionar pagador..."
                            onAddNew={() => setQuickAddPessoaTarget('membroId')}
                            addNewLabel="Nova pessoa"
                          />
                        </div>
                      </div>

                      {/* Chips em linha própria full-width para não expandir a grid de 3 colunas */}
                      {count > 0 && (
                        <div className="col-span-2 space-y-1.5">
                          <span className={formLabelClass}>
                            {`Pagador${count > 1 ? 'es' : ''} selecionado${count > 1 ? 's' : ''}`}
                          </span>
                          <div className="grid gap-1.5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
                            {allRespIds.map((rid, i) => {
                              const label = pessoaLabelMap.get(rid) ?? rid;
                              return (
                                <div key={rid} className="flex items-center gap-2 rounded-xl border border-white/8 bg-surface-container px-3 py-2">
                                  <span className="flex-1 truncate text-xs font-medium text-on-surface">{label}</span>
                                  {count > 1 && (
                                    <QLValorInput value={getValorForIndex(i)} onChange={(v) => handleValorChange(i, v)} />
                                  )}
                                  <button
                                    type="button"
                                    aria-label={`Remover ${label}`}
                                    onClick={() => removeResp(rid)}
                                    className="tap-44 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/20 text-primary/70 transition-colors hover:bg-primary/40 hover:text-primary leading-none"
                                  >
                                    <svg width="8" height="8" viewBox="0 0 8 8" fill="none" aria-hidden="true">
                                      <path d="M1 1l6 6M7 1L1 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                                    </svg>
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                          {count > 1 && (
                            <div className="flex items-center justify-between px-1 text-[11px]">
                              <span className="text-on-surface-variant/60">Total distribuído</span>
                              <span className={totalFecha ? 'font-medium text-primary' : 'font-medium text-red-400'}>
                                {formatCurrencyBRL(totalValores)}
                                {totalFecha
                                  ? ' ✓'
                                  : divisaoDiferencaCentavos > 0
                                    ? ` (faltam ${formatCurrencyBRL(divisaoDiferencaCentavos / 100)})`
                                    : ` (excede ${formatCurrencyBRL(-divisaoDiferencaCentavos / 100)})`}
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  );
                })()}

                {/* Row 3: Forma de pagamento | Cartão (se cartão) */}
                <div className="col-span-2 space-y-2 md:col-span-1">
                  <label className={formLabelClass}>Forma de pagamento</label>
                  <ComboBox
                    aria-label="Forma de pagamento"
                    value={formaPagamentoId}
                    onChange={(value) => {
                      setFormaPagamentoId(value);
                      if (!formas.find((forma) => forma.value === value)?.ehCartao) {
                        setCartaoId('');
                      }
                    }}
                    options={formas}
                    placeholder="Selecionar..."
                    onAddNew={() => setQuickAddFormaOpen(true)}
                    addNewLabel="Nova forma de pagamento"
                  />
                </div>

                {exigeCartao ? (
                  <div className="col-span-2 space-y-2 md:col-span-1">
                    <label className={formLabelClass}>Cartão de crédito</label>
                    <ComboBox
                      aria-label="Cartão de crédito"
                      value={cartaoId}
                      onChange={setCartaoId}
                      options={cartoes}
                      placeholder="Selecionar cartão..."
                      onAddNew={() => setQuickAddCartaoOpen(true)}
                      addNewLabel="Novo cartão"
                    />
                  </div>
                ) : <div className="hidden md:block" />}

                {/* Row 4: Valor | Parcelas */}
                <div className="space-y-2">
                  <div className="flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1">
                    <label className={formLabelClass}>
                      {parcelamentoMode === 'parcela' && quantidadeParcelas > 1 ? 'Valor Parcela' : quantidadeParcelas > 1 ? 'Valor Total' : 'Valor'}
                    </label>
                    {quantidadeParcelas > 1 && (
                      <span className="text-[10px] text-on-surface-variant/60">
                        {parcelamentoMode === 'total'
                          ? `= ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor / quantidadeParcelas)}/parcela`
                          : `= ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor)} total`}
                      </span>
                    )}
                    {quantidadeParcelas > 1 ? (
                      <div className="ml-auto flex rounded-lg border border-white/10 bg-surface-container p-0.5 text-xs font-medium">
                        <button
                          type="button"
                          onClick={() => setParcelamentoMode('total')}
                          className={['tap-44 rounded-md px-2.5 py-1 transition-colors', parcelamentoMode === 'total' ? 'bg-primary/20 text-primary' : 'text-on-surface-variant hover:text-on-surface'].join(' ')}
                          title={`Total ÷ ${quantidadeParcelas}x`}
                        >÷{quantidadeParcelas}</button>
                        <button
                          type="button"
                          onClick={() => setParcelamentoMode('parcela')}
                          className={['tap-44 rounded-md px-2.5 py-1 transition-colors', parcelamentoMode === 'parcela' ? 'bg-primary/20 text-primary' : 'text-on-surface-variant hover:text-on-surface'].join(' ')}
                          title={`Parcela × ${quantidadeParcelas}x`}
                        >×{quantidadeParcelas}</button>
                      </div>
                    ) : null}
                  </div>
                  {parcelamentoMode === 'total' || quantidadeParcelas <= 1 ? (
                    <CurrencyInput value={valor} onChange={(v) => changeValor(v ?? 0)} className={formFieldClass} />
                  ) : (
                    <CurrencyInput
                      value={quantidadeParcelas > 0 ? valor / quantidadeParcelas : 0}
                      onChange={(v) => changeValor(roundCurrency((v ?? 0) * quantidadeParcelas))}
                      className={formFieldClass}
                    />
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex min-h-5 items-center">
                    <label className={formLabelClass}>Parcelas</label>
                  </div>
                  <input
                    aria-label="Número de parcelas"
                    inputMode="numeric"
                    value={parcelasRaw}
                    onKeyDown={preventScientificNotation}
                    onPaste={handleIntegerPaste}
                    onChange={(e) => {
                      const raw = keepOnlyDigits(e.target.value);
                      setParcelasRaw(raw);
                      if (raw !== '') {
                        const n = Math.max(1, parseInt(raw, 10));
                        setQuantidadeParcelas(n);
                        if (n === 1) setParcelamentoMode('total');
                      }
                    }}
                    onBlur={() => {
                      const n = Math.max(1, parseInt(parcelasRaw, 10) || 1);
                      setQuantidadeParcelas(n);
                      setParcelasRaw(String(n));
                      if (n === 1) setParcelamentoMode('total');
                    }}
                    className={formFieldClass}
                  />
                </div>

                {/* Row 5: Vencimento (com toggle já liquidada inline no label) | Data liquidação */}
                <div className="space-y-2 max-md:col-span-full">
                  <div className="flex items-center gap-2">
                    <label className={[formLabelClass, jaLiquidada ? 'text-primary' : ''].join(' ')}>{vencimentoLabel}</label>
                    {!exigeCartao ? (
                      <>
                        <span className={['ml-auto text-xs', jaLiquidada ? 'text-primary' : 'text-on-surface-variant'].join(' ')}>{toggleLabel}</span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={jaLiquidada}
                          aria-label={toggleLabel}
                          onClick={() => {
                            const next = !jaLiquidada;
                            setJaLiquidada(next);
                            if (next) setDataLiquidacao(dataVencimento);
                            else setContaBancariaLiquidacaoId('');
                          }}
                          className={[
                            'tap-44 inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 transition-colors',
                            jaLiquidada ? 'bg-primary border-transparent' : 'bg-white/10 border-white/25',
                          ].join(' ')}
                        >
                          <span
                            className={[
                              'pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform',
                              jaLiquidada ? 'translate-x-4' : 'translate-x-0',
                            ].join(' ')}
                          />
                        </button>
                      </>
                    ) : null}
                  </div>
                  <DateInput
                    ariaLabel={vencimentoLabel}
                    value={dataVencimento}
                    onChange={(v) => {
                      setDataVencimento(v);
                      if (jaLiquidada) setDataLiquidacao(v);
                    }}
                  />
                </div>

                {jaLiquidada && !exigeCartao ? (
                  <div className="col-span-2 space-y-2 md:col-span-1">
                    <label className={formLabelClass}>{dataLiquidacaoLabel}</label>
                    <DateInput
                      ariaLabel={dataLiquidacaoLabel}
                      value={dataLiquidacao}
                      onChange={setDataLiquidacao}
                    />
                  </div>
                ) : <div className="hidden md:block" />}

                {jaLiquidada && !exigeCartao ? (
                  <div className="col-span-2 space-y-2">
                    <label className={formLabelClass}>Conta para liquidação</label>
                    <ComboBox
                      aria-label="Conta para liquidação"
                      value={contaBancariaLiquidacaoId}
                      onChange={(v) => setContaBancariaLiquidacaoId(v as string)}
                      options={contasBancarias}
                      placeholder="Selecionar conta..."
                    />
                  </div>
                ) : null}
              </div>
            )}

            <div className="mt-5 border-t border-white/5 pt-4 sm:mt-8 sm:pt-5">
              <p className="text-xs text-on-surface-variant">
                {tipo === 'transferencia'
                  ? 'A transferência cria automaticamente as movimentações de saída e entrada nas contas.'
                  : 'Precisa de rateio detalhado ou recorrência? Use o formulário completo em Contas a pagar/receber.'}
              </p>
            </div>

            {tipo !== 'transferencia' && !isReembolso ? (
              <div className="mt-4 flex items-center justify-end gap-2">
                <span className={['text-xs', gerarReembolso ? 'text-primary' : 'text-on-surface-variant'].join(' ')}>
                  {tipo === 'pagar' ? 'Gerar conta a receber (reembolso)' : 'Gerar conta a pagar (reembolso)'}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={gerarReembolso}
                  aria-label="Gerar reembolso"
                  onClick={() => setGerarReembolso((prev) => !prev)}
                  className={[
                    'tap-44 inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 transition-colors',
                    gerarReembolso ? 'bg-primary border-transparent' : 'bg-white/10 border-white/25'
                  ].join(' ')}
                >
                  <span
                    className={[
                      'pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform',
                      gerarReembolso ? 'translate-x-4' : 'translate-x-0'
                    ].join(' ')}
                  />
                </button>
              </div>
            ) : null}

            {isReembolso ? (
              <div className="mt-4 flex items-center gap-2 rounded-lg bg-primary/10 px-3 py-2">
                <span className="material-symbols-outlined text-base text-primary" style={{ fontVariationSettings: "'FILL' 1" }}>link</span>
                <span className="text-xs text-primary">Esta conta será vinculada à conta de origem como reembolso.</span>
              </div>
            ) : null}

            <div className="sticky bottom-0 z-[1] -mx-4 mt-5 grid grid-cols-[auto_minmax(0,1fr)] gap-2 border-t border-white/5 bg-surface-container-low px-4 pt-3 pb-safe-3 sm:-mx-7 sm:mt-7 sm:flex sm:flex-wrap sm:justify-end sm:gap-3 sm:px-7 sm:pb-5 [&>button]:max-sm:h-12 [&>:last-child]:max-sm:order-first [&>:last-child]:max-sm:col-span-2 [&>:first-child:nth-last-child(2)]:max-sm:col-span-2">
              <Button type="button" variant="secondary" size="lg" onClick={requestClose}>
                Cancelar
              </Button>
              {!isReembolso && tipo !== 'transferencia' && (
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  disabled={!podeSalvar || saving}
                  loading={saving}
                  onClick={() => void handleSaveAndLaunchAnother()}
                >
                  Salvar e lançar outro
                </Button>
              )}
              <Button type="button" size="lg" disabled={!podeSalvar || saving} loading={saving} onClick={() => void handleSubmit()}>
                {isReembolso ? 'Lançar reembolso' : tipo === 'transferencia' ? 'Transferir' : 'Lançar'}
              </Button>
            </div>
          </div>

          {confirmClose && (
            <div
              className="absolute inset-0 z-10 flex items-center justify-center rounded-3xl bg-black/70 backdrop-blur-sm"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="ql-confirm-title"
            >
              <div className="mx-6 w-full max-w-sm rounded-2xl border border-white/10 bg-surface-container p-6 shadow-xl">
                <div className="mb-4 flex items-center gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/5 bg-surface-container-high text-amber-400">
                    <span className="material-symbols-outlined text-xl" aria-hidden="true">warning</span>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Atenção</p>
                    <h4 id="ql-confirm-title" className="font-bold text-on-surface">Descartar dados?</h4>
                  </div>
                </div>
                <p className="mb-6 text-sm leading-relaxed text-on-surface-variant">
                  Os dados preenchidos ainda não foram salvos e serão perdidos se você fechar agora.
                </p>
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <Button type="button" variant="secondary" size="md" onClick={() => setConfirmClose(false)}>
                    Continuar editando
                  </Button>
                  <Button type="button" variant="danger" size="md" onClick={onClose}>
                    Sim, descartar
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(
    <>
      {modal}
      <DuplicateAlertModal
        open={pendingLaunch !== null}
        loading={saving}
        duplicates={pendingLaunch?.items ?? []}
        onConfirm={async () => {
          if (!pendingLaunch) return;
          const { fn, retryFn, onSuccess } = pendingLaunch;
          setPendingLaunch(null);
          await performLaunch(fn, retryFn, onSuccess);
        }}
        onCancel={() => setPendingLaunch(null)}
      />
      <FaturaIndisponivelModal
        open={pendingFaturaIndisponivel !== null}
        loading={saving}
        message={pendingFaturaIndisponivel?.message ?? null}
        onConfirm={async () => {
          if (!pendingFaturaIndisponivel) return;
          const { retryFn, onSuccess } = pendingFaturaIndisponivel;
          setPendingFaturaIndisponivel(null);
          await performLaunch(retryFn, undefined, onSuccess);
        }}
        onCancel={() => setPendingFaturaIndisponivel(null)}
      />
      <QuickAddPessoaModal
        open={quickAddPessoaTarget !== null}
        onClose={() => setQuickAddPessoaTarget(null)}
        onSuccess={(newId, label) => handlePessoaSuccess(quickAddPessoaTarget, newId, label)}
      />
      <QuickAddFormaPagamentoModal
        open={quickAddFormaOpen}
        onClose={() => setQuickAddFormaOpen(false)}
        onSuccess={handleFormaSuccess}
      />
      <QuickAddContaGerencialModal
        open={quickAddContaOpen}
        onClose={() => setQuickAddContaOpen(false)}
        onSuccess={handleContaGerencialSuccess}
        defaultTipo={tipo === 'pagar' ? 'Despesa' : 'Receita'}
      />
      <QuickAddCartaoModal
        open={quickAddCartaoOpen}
        onClose={() => setQuickAddCartaoOpen(false)}
        onSuccess={handleCartaoSuccess}
      />
      <QuickAddContaBancariaModal
        open={quickAddContaBancariaTarget !== null}
        onClose={() => setQuickAddContaBancariaTarget(null)}
        onSuccess={(newId, label) => handleContaBancariaSuccess(quickAddContaBancariaTarget, newId, label)}
      />
    </>,
    document.body
  );
}
