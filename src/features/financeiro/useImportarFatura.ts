import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { useQueryClient } from '@tanstack/react-query';
import { conciliacaoFaturaApi, validarArquivoFatura } from '../../services/http/conciliacao-fatura-api';
import { getApiErrorMessage } from '../../services/http/api-error';
import { useCurrentUser } from '../../store/auth-store';
import { userScopedStorageKey } from '../../shared/user-scoped-storage';
import type { CartaoImportacao, ImportacaoFatura, RetomarImportacaoFatura } from '../../types/conciliacao-fatura';

export const IMPORTACOES_FATURA_PREFIX = 'importacoes-fatura';
/** Intervalo entre consultas do estado do envio (o contrato sugere 1 a 2 s). */
export const INTERVALO_CONSULTA_MS = 1500;

/** Endereço da revisão de um envio concluído. */
export function rotaRevisaoFatura(faturaId: string, conciliacaoId: string) {
  return `/faturas/${faturaId}/conciliar?sessao=${conciliacaoId}`;
}

/** Texto de quem é o cartão: "Nubank · Mastercard · final 4242". */
export function descreverCartao(cartao: CartaoImportacao) {
  return [cartao.nome, cartao.bandeira, cartao.numeroFinal ? `final ${cartao.numeroFinal}` : ''].filter(Boolean).join(' · ');
}

export type FaseEnvio = 'naFila' | 'enviando' | 'acompanhando' | 'erro';

export type ItemFilaImportacao = {
  /** Chave local do item (não é o id do servidor). */
  chave: string;
  nomeArquivo: string;
  /** Só existe em memória, para reenviar depois de uma falha de envio. */
  arquivo?: File;
  /** Id do envio no servidor (depois do 202, ou restaurado do navegador). */
  id?: string;
  fase: FaseEnvio;
  importacao?: ImportacaoFatura;
  /** Falha de envio ou envio que deixou de existir. */
  erro?: string;
  /** Falha ao retomar (cartão/senha recusados antes de voltar a processar). */
  erroAcao?: string;
  /** Falha passageira ao consultar o estado; a consulta continua. */
  erroConsulta?: string;
  retomando?: boolean;
  /** Pedido de cancelamento em andamento. */
  cancelando?: boolean;
  /** Quantas vezes o envio foi retomado: reinicia o formulário de senha a cada tentativa. */
  tentativas: number;
};

type Opcoes = {
  /** Força a fatura (tela de uma fatura); sem ela o servidor detecta cartão e fatura pelo arquivo. */
  faturaId?: string;
  cartaoId?: string;
  intervaloMs?: number;
  /**
   * Um envio chegou a `concluida` nesta tela. `acompanhado` é falso quando o envio já estava
   * concluído ao ser restaurado do navegador (a tela não deve navegar sozinha nesse caso).
   */
  onConcluida?: (importacao: ImportacaoFatura, contexto: { acompanhado: boolean; totalNaFila: number }) => void;
};

type Persistido = { id: string; nomeArquivo: string };

function lerPersistidos(key: string | null): Persistido[] {
  if (!key) return [];
  try {
    const raw = JSON.parse(window.localStorage.getItem(key) ?? '[]') as unknown;
    if (!Array.isArray(raw)) return [];
    return raw.filter((x): x is Persistido => !!x && typeof x.id === 'string' && typeof x.nomeArquivo === 'string');
  } catch {
    // Armazenamento indisponível ou conteúdo corrompido: a fila só não é restaurada.
    return [];
  }
}

function gravarPersistidos(key: string | null, itens: Persistido[]) {
  if (!key) return;
  try {
    if (itens.length) window.localStorage.setItem(key, JSON.stringify(itens));
    else window.localStorage.removeItem(key);
  } catch {
    // Armazenamento indisponível (modo privado, cota): o envio segue normalmente nesta aba.
  }
}

/** Código que o servidor usa para um envio interrompido pelo próprio usuário. */
export const CODIGO_IMPORTACAO_CANCELADA = 'IMPORTACAO_CANCELADA';

export const foiCancelada = (importacao?: ImportacaoFatura | null) =>
  importacao?.status === 'falhou' && importacao.erro?.codigo === CODIGO_IMPORTACAO_CANCELADA;

const precisaConsultar = (item: ItemFilaImportacao) =>
  item.fase === 'acompanhando' && !!item.id && !item.retomando && !item.cancelando && (!item.importacao || item.importacao.status === 'processando');

let sequencia = 0;
const novaChave = () => `envio-${Date.now()}-${++sequencia}`;

/**
 * Fila de envio de faturas: valida, envia um arquivo por vez, acompanha o processamento no
 * servidor (polling), e retoma envios parados em "escolher cartão" ou "senha do PDF" sem
 * reenviar o arquivo. Os envios em andamento ficam guardados no navegador (por usuário e
 * espaço) e voltam a ser acompanhados depois de recarregar a página.
 */
export function useImportarFatura({ faturaId, cartaoId, intervaloMs = INTERVALO_CONSULTA_MS, onConcluida }: Opcoes = {}) {
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const storageKey = userScopedStorageKey(IMPORTACOES_FATURA_PREFIX, user, faturaId ?? 'geral');
  const [fila, setFila] = useState<ItemFilaImportacao[]>(() =>
    lerPersistidos(storageKey).map((p) => ({ chave: novaChave(), id: p.id, nomeArquivo: p.nomeArquivo, fase: 'acompanhando', tentativas: 0 }))
  );
  const filaRef = useRef(fila);
  const ativo = useRef(true);
  const acompanhados = useRef(new Set<string>());
  const avisados = useRef(new Set<string>());
  const iniciados = useRef(new Set<string>());
  const onConcluidaRef = useRef(onConcluida);

  useEffect(() => {
    filaRef.current = fila;
    onConcluidaRef.current = onConcluida;
  });
  useEffect(() => {
    ativo.current = true;
    return () => {
      ativo.current = false;
    };
  }, []);

  const alterar = useCallback((chave: string, patch: Partial<ItemFilaImportacao>) => {
    if (!ativo.current) return;
    setFila((atual) => atual.map((item) => (item.chave === chave ? { ...item, ...patch } : item)));
  }, []);

  // Guarda no navegador só o que o servidor já conhece: o arquivo em si nunca é persistido.
  useEffect(() => {
    gravarPersistidos(
      storageKey,
      fila.filter((item) => item.id && item.fase === 'acompanhando').map((item) => ({ id: item.id!, nomeArquivo: item.nomeArquivo }))
    );
  }, [fila, storageKey]);

  // Envio: um arquivo por vez, na ordem em que entraram.
  useEffect(() => {
    if (fila.some((item) => item.fase === 'enviando')) return;
    const proximo = fila.find((item) => item.fase === 'naFila' && item.arquivo);
    // O efeito pode rodar duas vezes com a mesma fila (StrictMode): cada envio começa uma vez só.
    if (!proximo || iniciados.current.has(proximo.chave)) return;
    iniciados.current.add(proximo.chave);
    acompanhados.current.add(proximo.chave);
    alterar(proximo.chave, { fase: 'enviando', erro: undefined });
    conciliacaoFaturaApi.enviar(proximo.arquivo!, { faturaId, cartaoId }).then(
      (importacao) => alterar(proximo.chave, { fase: 'acompanhando', id: importacao.id, importacao }),
      (error: unknown) => alterar(proximo.chave, { fase: 'erro', erro: getApiErrorMessage(error) })
    );
  }, [fila, faturaId, cartaoId, alterar]);

  // Consulta do estado: uma rodada para todos os envios em processamento, repetida a cada intervalo.
  const consultando = fila.some(precisaConsultar);
  useEffect(() => {
    if (!consultando) return undefined;
    let cancelado = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const rodada = async () => {
      const alvos = filaRef.current.filter(precisaConsultar);
      await Promise.all(
        alvos.map(async (item) => {
          try {
            const importacao = await conciliacaoFaturaApi.obterImportacao(item.id!);
            if (importacao.status === 'processando') acompanhados.current.add(item.chave);
            // Uma resposta que saiu antes do cancelamento não pode desfazer o estado cancelado.
            const atual = filaRef.current.find((x) => x.chave === item.chave);
            if (atual?.cancelando || (foiCancelada(atual?.importacao) && !foiCancelada(importacao))) return;
            if (!cancelado) alterar(item.chave, { importacao, erroConsulta: undefined });
          } catch (error) {
            if (cancelado) return;
            if (axios.isAxiosError(error) && error.response?.status === 404) {
              alterar(item.chave, { fase: 'erro', erro: 'Este envio não existe mais. Envie o arquivo de novo.' });
            } else {
              alterar(item.chave, { erroConsulta: getApiErrorMessage(error) });
            }
          }
        })
      );
      if (!cancelado) timer = setTimeout(() => void rodada(), intervaloMs);
    };
    // Envio restaurado do navegador ainda não tem estado: consulta na hora.
    const imediato = filaRef.current.some((item) => precisaConsultar(item) && !item.importacao);
    timer = setTimeout(() => void rodada(), imediato ? 0 : intervaloMs);
    return () => {
      cancelado = true;
      clearTimeout(timer);
    };
  }, [consultando, intervaloMs, alterar]);

  // Avisa uma única vez por envio concluído.
  useEffect(() => {
    for (const item of fila) {
      const importacao = item.importacao;
      if (importacao?.status !== 'concluida' || avisados.current.has(item.chave)) continue;
      avisados.current.add(item.chave);
      // A fatura pode ter sido criada pelo envio: a lista precisa mostrá-la.
      void queryClient.invalidateQueries({ queryKey: ['faturas'] });
      onConcluidaRef.current?.(importacao, { acompanhado: acompanhados.current.has(item.chave), totalNaFila: fila.length });
    }
  }, [fila, queryClient]);

  const adicionar = useCallback((arquivos: File[]) => {
    if (!arquivos.length) return;
    setFila((atual) => [
      ...atual,
      ...arquivos.map((arquivo): ItemFilaImportacao => {
        const problema = validarArquivoFatura(arquivo);
        return problema
          ? { chave: novaChave(), nomeArquivo: arquivo.name, fase: 'erro', erro: problema, tentativas: 0 }
          : { chave: novaChave(), nomeArquivo: arquivo.name, arquivo, fase: 'naFila', tentativas: 0 };
      })
    ]);
  }, []);

  const retomar = useCallback(
    async (chave: string, dados: RetomarImportacaoFatura) => {
      const item = filaRef.current.find((x) => x.chave === chave);
      if (!item?.id) return;
      acompanhados.current.add(chave);
      alterar(chave, { retomando: true, erroAcao: undefined });
      try {
        const importacao = await conciliacaoFaturaApi.retomar(item.id, dados);
        alterar(chave, { importacao, retomando: false, tentativas: item.tentativas + 1 });
      } catch (error) {
        alterar(chave, { retomando: false, erroAcao: getApiErrorMessage(error) });
      }
    },
    [alterar]
  );

  /**
   * Cancela no servidor um envio que ainda não terminou. Se ele terminou antes do pedido chegar
   * (`422`), a tela passa a mostrar o estado real — inclusive a revisão pronta.
   */
  const cancelar = useCallback(
    async (chave: string) => {
      const item = filaRef.current.find((x) => x.chave === chave);
      if (!item?.id || item.cancelando) return;
      alterar(chave, { cancelando: true, erroAcao: undefined });
      try {
        const importacao = await conciliacaoFaturaApi.cancelarImportacao(item.id);
        alterar(chave, { importacao, cancelando: false, erroConsulta: undefined });
      } catch (error) {
        const status = axios.isAxiosError(error) ? error.response?.status : undefined;
        if (status === 404) {
          alterar(chave, { cancelando: false, fase: 'erro', erro: 'Este envio não existe mais. Envie o arquivo de novo.' });
          return;
        }
        if (status === 422) {
          try {
            const importacao = await conciliacaoFaturaApi.obterImportacao(item.id);
            alterar(chave, {
              importacao,
              cancelando: false,
              erroAcao: importacao.status === 'concluida' ? 'O processamento terminou antes do cancelamento. A revisão já está pronta.' : undefined
            });
            return;
          } catch {
            // Sem o estado atual, vale a mensagem do próprio cancelamento.
          }
        }
        alterar(chave, { cancelando: false, erroAcao: getApiErrorMessage(error) });
      }
    },
    [alterar]
  );

  const remover = useCallback((chave: string) => {
    setFila((atual) => atual.filter((item) => item.chave !== chave));
  }, []);

  /** Reenvia um arquivo cujo envio falhou (só enquanto o arquivo ainda está em memória). */
  const reenviar = useCallback(
    (chave: string) => {
      const item = filaRef.current.find((x) => x.chave === chave);
      if (!item?.arquivo) return;
      iniciados.current.delete(chave);
      avisados.current.delete(chave);
      alterar(chave, { fase: 'naFila', erro: undefined, id: undefined, importacao: undefined });
    },
    [alterar]
  );

  const ocupada = fila.some((item) => item.fase === 'naFila' || item.fase === 'enviando' || precisaConsultar(item) || item.retomando || item.cancelando);

  return { fila, adicionar, retomar, cancelar, remover, reenviar, ocupada };
}
