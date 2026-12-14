import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { useQueryClient } from '@tanstack/react-query';
import { conciliacaoFaturaApi, MAX_ITENS_POR_LOTE } from '../../services/http/conciliacao-fatura-api';
import { getApiErrorMessage } from '../../services/http/api-error';
import { pluralize } from '../../shared/format';
import { userScopedStorageKey } from '../../shared/user-scoped-storage';
import { useCurrentUser } from '../../store/auth-store';
import type { ConciliacaoFatura } from '../../types/conciliacao-fatura';
import { invalidateFinanceiro } from '../../shared/invalidate-financeiro';
import { applySmartFill, aplicarSugestaoIA, lerRascunho, type RascunhoLancamento } from './conciliacao-fatura-form';
import {
  analisarSessao,
  aplicarAoEstabelecimento,
  aplicarLote,
  COPIA_LOCAL_PREFIX,
  criarLinhas,
  emBlocos,
  gravarCopiaLocal,
  lerCopiaLocal,
  montarLote,
  VINCULO_NOVO,
  type CamposLote,
  type Linhas
} from './conciliacao-fatura-revisao';
import type { ItemFaturaConciliacao } from '../../types/conciliacao-fatura';

/** Espera depois da última alteração antes de gravar o rascunho no servidor. */
export const DEBOUNCE_RASCUNHO_MS = 1500;
/** Um conflito de rascunho é repetido com a versão nova do item; depois disso vira erro visível. */
const MAX_TENTATIVAS_CONFLITO = 2;

export type EstadoSalvamento = 'salvo' | 'pendente' | 'salvando' | 'erro';
export type ResumoConfirmacao = { concluidos: number; falhas: number };

type Despesa = { value: string; responsavelPadraoId?: string | null };
type Opcoes = {
  faturaId: string;
  sessaoInicial: ConciliacaoFatura;
  vencimento: string;
  formaPagamentoId: string;
  despesas?: Despesa[];
  debounceMs?: number;
  /** Todos os itens da sessão foram processados. */
  onConcluida?: () => void;
};

const pendente = (item: ItemFaturaConciliacao) => item.status === 'Pendente';

/**
 * Estado da revisão de uma fatura: linhas já preenchidas, alterações do usuário com gravação
 * automática do rascunho (servidor em lote + cópia local por sessão), preenchimento em lote e
 * confirmação por um único pedido com resultado por item.
 */
export function useRevisaoFatura({ faturaId, sessaoInicial, vencimento, formaPagamentoId, despesas, debounceMs = DEBOUNCE_RASCUNHO_MS, onConcluida }: Opcoes) {
  const queryClient = useQueryClient();
  const user = useCurrentUser();
  const copiaKey = userScopedStorageKey(COPIA_LOCAL_PREFIX, user, sessaoInicial.id);

  const [session, setSession] = useState(sessaoInicial);
  // Linhas do servidor + o que ficou só no navegador (aba fechada antes de gravar).
  const [inicial] = useState(() => {
    const servidor = criarLinhas(sessaoInicial, { vencimento, formaPagamentoId, despesas });
    const local = lerCopiaLocal(copiaKey);
    const rows = { ...servidor };
    const recuperados: string[] = [];
    for (const item of sessaoInicial.itens) {
      const linha = local[item.id];
      if (!linha || !pendente(item) || JSON.stringify(linha) === JSON.stringify(lerRascunho(servidor[item.id]))) continue;
      rows[item.id] = linha;
      recuperados.push(item.id);
    }
    return { rows, recuperados };
  });
  const [rows, setRows] = useState<Linhas>(inicial.rows);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erroGeral, setErroGeral] = useState('');
  const [mensagem, setMensagem] = useState(
    inicial.recuperados.length ? `Recuperamos ${pluralize(inicial.recuperados.length, 'alteração que não tinha sido salva', 'alterações que não tinham sido salvas')}.` : ''
  );
  const [confirmando, setConfirmando] = useState(false);
  const [progresso, setProgresso] = useState<{ feitos: number; total: number } | null>(null);
  const [resumo, setResumo] = useState<ResumoConfirmacao | null>(null);
  const [aceitando, setAceitando] = useState(false);
  const [sugerindo, setSugerindo] = useState(false);
  const [salvamento, setSalvamento] = useState<{ estado: EstadoSalvamento; erro?: string }>({
    estado: inicial.recuperados.length ? 'pendente' : 'salvo'
  });
  const [agendamento, setAgendamento] = useState(inicial.recuperados.length ? 1 : 0);

  const rowsRef = useRef(rows);
  const sessionRef = useRef(session);
  const sujos = useRef(new Set<string>(inicial.recuperados));
  const versoes = useRef(new Map(sessaoInicial.itens.map((i) => [i.id, i.atualizadoEmUtc ?? ''])));
  const conflitos = useRef(new Map<string, number>());
  const salvando = useRef(false);
  const ativo = useRef(true);
  // Última forma/conta de receita usadas num reembolso (começa pelo que a memória já preencheu).
  const ultimoReembolso = useRef<Pick<RascunhoLancamento['reembolso'], 'formaPagamentoId' | 'rateios'> | null>(
    Object.values(inicial.rows).find((r) => r.gerarReembolso && r.reembolso.formaPagamentoId)?.reembolso ?? null
  );
  const onConcluidaRef = useRef(onConcluida);
  useEffect(() => {
    rowsRef.current = rows;
    sessionRef.current = session;
    onConcluidaRef.current = onConcluida;
  });
  useEffect(() => {
    ativo.current = true;
    return () => {
      ativo.current = false;
    };
  }, []);

  const analises = useMemo(() => analisarSessao(session, rows), [session, rows]);

  const copiarLocal = useCallback(
    (linhas: Linhas) => gravarCopiaLocal(copiaKey, Object.fromEntries([...sujos.current].filter((id) => linhas[id]).map((id) => [id, linhas[id]]))),
    [copiaKey]
  );

  /** Registra linhas alteradas: cópia local imediata e gravação no servidor depois do debounce. */
  const marcar = useCallback(
    (ids: string[], linhas: Linhas) => {
      if (!ids.length) return;
      ids.forEach((id) => sujos.current.add(id));
      rowsRef.current = linhas;
      copiarLocal(linhas);
      setSalvamento({ estado: 'pendente' });
      setAgendamento((n) => n + 1);
    },
    [copiarLocal]
  );

  const salvar = useCallback(async () => {
    if (salvando.current) return;
    const ids = [...sujos.current].filter((id) => sessionRef.current.itens.some((i) => i.id === id && pendente(i)) && rowsRef.current[id]);
    if (!ids.length) {
      sujos.current.clear();
      copiarLocal(rowsRef.current);
      if (ativo.current) setSalvamento({ estado: 'salvo' });
      return;
    }
    salvando.current = true;
    if (ativo.current) setSalvamento({ estado: 'salvando' });
    const enviados = new Map(ids.map((id) => [id, JSON.stringify(rowsRef.current[id])]));
    let erro = '';
    let repetir = false;
    try {
      for (const bloco of emBlocos(ids, MAX_ITENS_POR_LOTE)) {
        const { resultados } = await conciliacaoFaturaApi.salvarRascunhos(
          faturaId,
          sessionRef.current.id,
          bloco.map((id) => ({ itemId: id, dados: JSON.parse(enviados.get(id)!) as unknown, atualizadoEmUtc: versoes.current.get(id) ?? '' }))
        );
        for (const r of resultados) {
          if (r.atualizadoEmUtc) versoes.current.set(r.itemId, r.atualizadoEmUtc);
          if (r.ok) {
            conflitos.current.delete(r.itemId);
            // Só sai da lista o que não mudou enquanto o pedido estava em andamento.
            if (JSON.stringify(rowsRef.current[r.itemId]) === enviados.get(r.itemId)) sujos.current.delete(r.itemId);
            else repetir = true;
          } else if (r.conflito && (conflitos.current.get(r.itemId) ?? 0) < MAX_TENTATIVAS_CONFLITO) {
            // O item mudou em outro lugar: repete com a versão nova (vale o que está nesta tela).
            conflitos.current.set(r.itemId, (conflitos.current.get(r.itemId) ?? 0) + 1);
            repetir = true;
          } else {
            erro = r.erro || 'Um item foi alterado em outro lugar e não pôde ser salvo.';
          }
        }
      }
    } catch (error) {
      erro = getApiErrorMessage(error);
    } finally {
      salvando.current = false;
    }
    copiarLocal(rowsRef.current);
    if (!ativo.current) return;
    if (erro) setSalvamento({ estado: 'erro', erro });
    else if (sujos.current.size) {
      setSalvamento({ estado: 'pendente' });
      if (repetir) setAgendamento((n) => n + 1);
    } else setSalvamento({ estado: 'salvo' });
  }, [faturaId, copiarLocal]);

  // Gravação automática: espera a edição parar.
  useEffect(() => {
    if (!agendamento) return undefined;
    const timer = setTimeout(() => void salvar(), debounceMs);
    return () => clearTimeout(timer);
  }, [agendamento, debounceMs, salvar]);

  // Aba escondida/fechada (PWA em segundo plano): grava na hora; a cópia local já está feita.
  useEffect(() => {
    const flush = () => {
      if (document.visibilityState === 'hidden' && sujos.current.size) void salvar();
    };
    document.addEventListener('visibilitychange', flush);
    return () => document.removeEventListener('visibilitychange', flush);
  }, [salvar]);

  const update = useCallback(
    (itemId: string, patch: Partial<RascunhoLancamento>) => {
      const atual = rowsRef.current;
      if (!atual[itemId]) return;
      let linha = { ...atual[itemId], ...patch };
      // Reembolso recém-ligado: forma e conta de receita vêm da última linha de reembolso preenchida.
      const lembrado = ultimoReembolso.current;
      if (patch.gerarReembolso && !atual[itemId].gerarReembolso && lembrado) {
        const semConta = linha.reembolso.rateios.every((r) => !r.contaGerencialId);
        const contaLembrada = lembrado.rateios.length === 1 ? lembrado.rateios[0].contaGerencialId : '';
        linha = {
          ...linha,
          reembolso: {
            ...linha.reembolso,
            formaPagamentoId: linha.reembolso.formaPagamentoId || lembrado.formaPagamentoId,
            rateios: semConta && contaLembrada ? [{ contaGerencialId: contaLembrada, valor: linha.reembolso.valorTotal }] : linha.reembolso.rateios
          }
        };
      }
      if (linha.gerarReembolso && (linha.reembolso.formaPagamentoId || linha.reembolso.rateios.some((r) => r.contaGerencialId)))
        ultimoReembolso.current = { formaPagamentoId: linha.reembolso.formaPagamentoId, rateios: linha.reembolso.rateios };
      const editado = { ...atual, [itemId]: linha };
      const next = applySmartFill(editado, itemId, patch, sessionRef.current.itens, despesas);
      const alterados = Object.keys(next).filter((id) => next[id] !== atual[id]);
      setRows(next);
      setErros((e) => (alterados.some((id) => e[id]) ? Object.fromEntries(Object.entries(e).filter(([id]) => !alterados.includes(id))) : e));
      marcar(alterados, next);
    },
    [despesas, marcar]
  );

  const preencherEmLote = useCallback(
    (itens: ItemFaturaConciliacao[], campos: CamposLote, soVazios: boolean) => {
      const resultado = aplicarLote(rowsRef.current, itens, campos, { soVazios, despesas });
      if (resultado.alterados.length) {
        setRows(resultado.rows);
        marcar(resultado.alterados, resultado.rows);
      }
      setMensagem(
        resultado.alterados.length
          ? `Preenchimento aplicado a ${pluralize(resultado.alterados.length, 'item', 'itens')}.`
          : 'Nenhum item mudou: os campos escolhidos só valem para itens que criam lançamento (ou já estavam preenchidos).'
      );
      return resultado.alterados.length;
    },
    [despesas, marcar]
  );

  const aplicarEstabelecimento = useCallback(
    (itemId: string) => {
      const resultado = aplicarAoEstabelecimento(rowsRef.current, itemId, sessionRef.current.itens);
      if (!resultado.alterados.length) return 0;
      setRows(resultado.rows);
      marcar(resultado.alterados, resultado.rows);
      setMensagem(`Decisão copiada para ${pluralize(resultado.alterados.length, 'outro item', 'outros itens')} deste estabelecimento.`);
      return resultado.alterados.length;
    },
    [marcar]
  );

  /** Marca ou desmarca vários itens para a confirmação. */
  const selecionar = useCallback(
    (ids: string[], selecionado: boolean) => {
      const atual = rowsRef.current;
      const alterados = ids.filter((id) => atual[id] && !!atual[id].selecionado !== selecionado);
      if (!alterados.length) return;
      const next = { ...atual };
      for (const id of alterados) next[id] = { ...atual[id], selecionado };
      setRows(next);
      marcar(alterados, next);
    },
    [marcar]
  );

  /** A sessão mudou no servidor: itens concluídos saem dos rascunhos pendentes. */
  const adotarSessao = useCallback(
    (nova: ConciliacaoFatura) => {
      for (const item of nova.itens) {
        if (item.atualizadoEmUtc) versoes.current.set(item.id, item.atualizadoEmUtc);
        if (!pendente(item)) sujos.current.delete(item.id);
      }
      sessionRef.current = nova;
      setSession(nova);
      copiarLocal(rowsRef.current);
    },
    [copiarLocal]
  );

  const confirmar = useCallback(async () => {
    const lote = montarLote(sessionRef.current, rowsRef.current, analisarSessao(sessionRef.current, rowsRef.current));
    setErroGeral('');
    setResumo(null);
    if (!lote.length) {
      setMensagem('Nenhum item pronto está marcado para confirmar.');
      return;
    }
    setConfirmando(true);
    setMensagem('');
    setProgresso({ feitos: 0, total: lote.length });
    const falhas: Record<string, string> = {};
    let concluidos = 0;
    let feitos = 0;
    let nova: ConciliacaoFatura | null = null;
    try {
      for (const bloco of emBlocos(lote, MAX_ITENS_POR_LOTE)) {
        const resposta = await conciliacaoFaturaApi.processarLote(faturaId, sessionRef.current.id, { itens: bloco });
        nova = resposta.sessao;
        for (const r of resposta.resultados) {
          if (r.ok) concluidos += 1;
          else falhas[r.itemId] = r.erro || 'Não foi possível processar esta linha.';
        }
        feitos += bloco.length;
        if (ativo.current) setProgresso({ feitos, total: lote.length });
      }
    } catch (error) {
      let texto = getApiErrorMessage(error);
      if (axios.isAxiosError(error) && error.response?.status === 409) {
        // Outra operação mexeu na sessão: recarrega para o usuário repetir com dados atuais.
        try {
          nova = await conciliacaoFaturaApi.obter(faturaId, sessionRef.current.id);
          texto = 'A revisão foi alterada em outro lugar. Atualizamos os dados: confira e confirme de novo.';
        } catch (reloadError) {
          texto = `${texto} ${getApiErrorMessage(reloadError)}`;
        }
      }
      if (ativo.current) setErroGeral(texto);
    }
    if (nova) adotarSessao(nova);
    // Faturas, contas, painel, extrato, agenda e orçamento mudam com os itens confirmados.
    if (concluidos > 0) invalidateFinanceiro(queryClient);
    if (!ativo.current) return;
    setErros(falhas);
    setConfirmando(false);
    setProgresso(null);
    if (concluidos || Object.keys(falhas).length) setResumo({ concluidos, falhas: Object.keys(falhas).length });
    if (nova && nova.itens.every((i) => !pendente(i))) {
      gravarCopiaLocal(copiaKey, {});
      onConcluidaRef.current?.();
    }
  }, [faturaId, queryClient, adotarSessao, copiaKey]);

  const aceitarLeituraParcial = useCallback(async () => {
    setAceitando(true);
    setErroGeral('');
    try {
      await conciliacaoFaturaApi.aceitarLeituraParcial(faturaId, sessionRef.current.id);
      if (ativo.current) setSession((s) => ({ ...s, leituraParcialAceita: true }));
    } catch (error) {
      if (ativo.current) setErroGeral(getApiErrorMessage(error));
    } finally {
      if (ativo.current) setAceitando(false);
    }
  }, [faturaId]);

  /** Pede novas sugestões ao servidor e aplica só nos campos vazios dos itens que criam lançamento. */
  const sugerir = useCallback(async () => {
    setSugerindo(true);
    setErroGeral('');
    try {
      const { sugestoes } = await conciliacaoFaturaApi.sugerir(faturaId, sessionRef.current.id);
      const atual = rowsRef.current;
      const next = { ...atual };
      const alterados: string[] = [];
      for (const s of sugestoes) {
        const item = sessionRef.current.itens.find((i) => i.id === s.itemId);
        const linha = atual[s.itemId];
        if (!item || !linha || !pendente(item) || linha.vinculo !== VINCULO_NOVO) continue;
        const sugerida = aplicarSugestaoIA(linha, s, item.valor, item.descricaoOriginal);
        if (JSON.stringify(sugerida) === JSON.stringify(linha)) continue;
        next[s.itemId] = sugerida;
        alterados.push(s.itemId);
      }
      if (!ativo.current) return;
      if (alterados.length) {
        setRows(next);
        marcar(alterados, next);
      }
      setMensagem(
        alterados.length
          ? `Sugestões aplicadas em ${pluralize(alterados.length, 'item', 'itens')} (só nos campos vazios). Confira antes de confirmar.`
          : 'Não há novas sugestões para os itens pendentes.'
      );
    } catch (error) {
      if (ativo.current) setErroGeral(getApiErrorMessage(error));
    } finally {
      if (ativo.current) setSugerindo(false);
    }
  }, [faturaId, marcar]);

  return {
    session,
    rows,
    analises,
    erros,
    erroGeral,
    mensagem,
    confirmando,
    progresso,
    resumo,
    salvamento,
    aceitando,
    sugerindo,
    update,
    selecionar,
    preencherEmLote,
    aplicarEstabelecimento,
    confirmar,
    aceitarLeituraParcial,
    sugerir,
    salvarAgora: salvar
  };
}
