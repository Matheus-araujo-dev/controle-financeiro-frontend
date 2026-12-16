import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AxiosError, AxiosHeaders } from 'axios';
import { conciliacaoFaturaApi } from '../../services/http/conciliacao-fatura-api';
import { useAuthStore } from '../../store/auth-store';
import type { ConciliacaoFatura, RascunhoLoteItem } from '../../types/conciliacao-fatura';
import { COPIA_LOCAL_PREFIX, criarLinhas, gravarCopiaLocal } from './conciliacao-fatura-revisao';
import { CONTEXTO_FATURA, itemFatura, memoriaFatura, sessaoFatura } from './revisao-fatura-fixtures';
import { useRevisaoFatura } from './useRevisaoFatura';

vi.mock('../../services/http/conciliacao-fatura-api', async (original) => {
  const real = await original<typeof import('../../services/http/conciliacao-fatura-api')>();
  return {
    ...real,
    conciliacaoFaturaApi: {
      processarRevisao: vi.fn(), salvarRascunhos: vi.fn(), obter: vi.fn(), aceitarLeituraParcial: vi.fn(), sugerir: vi.fn()
    }
  };
});

const api = vi.mocked(conciliacaoFaturaApi);
const CHAVE = `${COPIA_LOCAL_PREFIX}:u1:sem-espaco:sess1`;
const salvos = (itens: RascunhoLoteItem[]) => ({ resultados: itens.map((i) => ({ itemId: i.itemId, ok: true, atualizadoEmUtc: 'v2', erro: null, conflito: false })) });
const erro = (status: number, message: string) =>
  new AxiosError(message, 'ERR', undefined, undefined, { status, data: { message }, statusText: '', headers: {}, config: { headers: new AxiosHeaders() } });

function montar(sessaoInicial: ConciliacaoFatura = sessaoFatura(), extra: { despesas?: { value: string; responsavelPadraoId?: string | null }[] } = {}) {
  const queryClient = new QueryClient();
  const invalidar = vi.spyOn(queryClient, 'invalidateQueries');
  const onConcluida = vi.fn();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  const hook = renderHook(() => useRevisaoFatura({ faturaId: 'fat1', sessaoInicial, ...CONTEXTO_FATURA, debounceMs: 5, onConcluida, ...extra }), { wrapper });
  return { ...hook, invalidar, onConcluida };
}

const concluir = (session: ConciliacaoFatura, ids: string[]): ConciliacaoFatura => ({
  ...session, itens: session.itens.map((i) => (ids.includes(i.id) ? { ...i, status: 'Conciliado' } : i))
});

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  useAuthStore.setState({ currentUser: { userId: 'u1', displayName: 'Ana' } });
  api.salvarRascunhos.mockImplementation(async (_f, _s, itens) => salvos(itens));
});
afterEach(() => useAuthStore.setState({ currentUser: null }));

describe('rascunho com gravação automática', () => {
  it('grava as alterações num pedido só depois do debounce e guarda cópia local enquanto isso', async () => {
    const { result } = montar();
    expect(result.current.salvamento.estado).toBe('salvo');
    act(() => {
      result.current.update('i5', { recebedorId: 'rec9' });
      result.current.update('i1', { descricao: 'Mercado do mês' });
    });
    expect(result.current.salvamento.estado).toBe('pendente');
    expect(Object.keys(JSON.parse(window.localStorage.getItem(CHAVE)!).rows)).toEqual(['i5', 'i1']);
    await waitFor(() => expect(result.current.salvamento.estado).toBe('salvo'));
    expect(api.salvarRascunhos).toHaveBeenCalledTimes(1);
    const [faturaId, sessaoId, itens] = api.salvarRascunhos.mock.calls[0];
    expect([faturaId, sessaoId]).toEqual(['fat1', 'sess1']);
    expect(itens.map((i) => [i.itemId, i.atualizadoEmUtc])).toEqual([['i5', '2026-04-06T12:00:00Z'], ['i1', '2026-04-06T12:00:00Z']]);
    expect(itens[0].dados).toMatchObject({ recebedorId: 'rec9' });
    expect(window.localStorage.getItem(CHAVE)).toBeNull();

    // A gravação seguinte usa a versão devolvida pelo servidor.
    act(() => result.current.update('i5', { descricao: 'Loja' }));
    await waitFor(() => expect(api.salvarRascunhos).toHaveBeenCalledTimes(2));
    expect(api.salvarRascunhos.mock.calls[1][2][0].atualizadoEmUtc).toBe('v2');
  });

  it('repete um conflito com a versão nova e mostra o erro quando ele persiste', async () => {
    api.salvarRascunhos.mockImplementation(async (_f, _s, itens) => ({
      resultados: itens.map((i) => ({ itemId: i.itemId, ok: false, atualizadoEmUtc: 'v-servidor', erro: 'Item alterado em outra aba.', conflito: true }))
    }));
    const { result } = montar();
    act(() => result.current.update('i5', { recebedorId: 'rec9' }));
    await waitFor(() => expect(result.current.salvamento).toEqual({ estado: 'erro', erro: 'Item alterado em outra aba.' }));
    expect(api.salvarRascunhos).toHaveBeenCalledTimes(3);
    expect(api.salvarRascunhos.mock.calls[1][2][0].atualizadoEmUtc).toBe('v-servidor');
    // A cópia local continua lá e "tentar de novo" grava.
    expect(window.localStorage.getItem(CHAVE)).not.toBeNull();
    api.salvarRascunhos.mockImplementation(async (_f, _s, itens) => salvos(itens));
    await act(() => result.current.salvarAgora());
    expect(result.current.salvamento.estado).toBe('salvo');
  });

  it('mostra a mensagem do servidor quando a gravação falha', async () => {
    api.salvarRascunhos.mockRejectedValue(erro(500, 'Banco fora do ar.'));
    const { result } = montar();
    act(() => result.current.update('i5', { recebedorId: 'rec9' }));
    await waitFor(() => expect(result.current.salvamento.estado).toBe('erro'));
    expect(result.current.salvamento.erro).toBeTruthy();
  });

  it('recupera o que ficou só no navegador e grava em seguida', async () => {
    const session = sessaoFatura();
    const rows = criarLinhas(session, CONTEXTO_FATURA);
    gravarCopiaLocal(CHAVE, { i5: { ...rows.i5, recebedorId: 'rec-local' }, i1: rows.i1, fantasma: rows.i1 });
    const { result } = montar(session);
    expect(result.current.rows.i5.recebedorId).toBe('rec-local');
    expect(result.current.mensagem).toBe('Recuperamos 1 alteração que não tinha sido salva.');
    await waitFor(() => expect(api.salvarRascunhos).toHaveBeenCalledTimes(1));
    expect(api.salvarRascunhos.mock.calls[0][2].map((i) => i.itemId)).toEqual(['i5']);
  });

  it('grava na hora quando a aba vai para segundo plano', async () => {
    const { result } = montar();
    api.salvarRascunhos.mockClear();
    act(() => result.current.selecionar(['i1', 'i2', 'nao-existe'], false));
    expect(result.current.rows.i1.selecionado).toBe(false);
    const visibilidade = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(api.salvarRascunhos).toHaveBeenCalledTimes(1);
    visibilidade.mockRestore();
    act(() => result.current.selecionar(['i1'], false));
    await waitFor(() => expect(result.current.salvamento.estado).toBe('salvo'));
  });
});

describe('edição', () => {
  it('propaga para o mesmo estabelecimento, limpa o erro da linha e ignora item desconhecido', () => {
    const session = sessaoFatura({ pagadorPadraoId: null });
    const { result } = montar(session);
    act(() => {
      result.current.update('i3', { pagadorId: 'pag7' });
      result.current.update('nao-existe', { descricao: 'x' });
    });
    expect(result.current.rows.i4.pagadorId).toBe('pag7');
  });

  it('lembra forma e conta de receita do último reembolso ao ligar outro', () => {
    const session = sessaoFatura({
      itens: [
        itemFatura('a', 'A', 10, {
          preferencias: memoriaFatura({ gerarReembolso: true, reembolsoPagadoresIds: ['dev'], reembolsoFormaPagamentoId: 'pix', reembolsoRateios: [{ contaGerencialId: 'receita', proporcao: 1 }] })
        }),
        itemFatura('b', 'B', 20)
      ]
    });
    const { result } = montar(session);
    expect(result.current.rows.a.reembolso).toMatchObject({ formaPagamentoId: 'pix', rateios: [{ contaGerencialId: 'receita', valor: 10 }] });
    act(() => result.current.update('b', { gerarReembolso: true }));
    expect(result.current.rows.b.reembolso).toMatchObject({ formaPagamentoId: 'pix', rateios: [{ contaGerencialId: 'receita', valor: 20 }] });
  });

  it('preenche em lote e copia a decisão para o estabelecimento', () => {
    const { result } = montar();
    let alterados = 0;
    act(() => {
      alterados = result.current.preencherEmLote(result.current.session.itens, { recebedorId: 'rec9' }, true);
    });
    expect(alterados).toBe(1);
    expect(result.current.rows.i5.recebedorId).toBe('rec9');
    expect(result.current.mensagem).toBe('Preenchimento aplicado a 1 item.');
    act(() => {
      result.current.preencherEmLote([], { recebedorId: 'rec9' }, true);
    });
    expect(result.current.mensagem).toContain('Nenhum item mudou');

    act(() => result.current.update('i3', { descricao: 'Corrida' }));
    act(() => {
      alterados = result.current.aplicarEstabelecimento('i3');
    });
    expect(alterados).toBe(1);
    expect(result.current.rows.i4.descricao).toBe('Corrida');
    expect(result.current.mensagem).toBe('Decisão copiada para 1 outro item deste estabelecimento.');
    act(() => {
      alterados = result.current.aplicarEstabelecimento('i2');
    });
    expect(alterados).toBe(0);
  });
});

describe('confirmação em lote', () => {
  it('confirma num pedido só, mostra a falha por item e mantém o restante para repetir', async () => {
    const session = sessaoFatura();
    api.processarRevisao.mockResolvedValue({
      resultados: [
        { itemId: 'i1', ok: true, erro: null }, { itemId: 'i2', ok: true, erro: null },
        { itemId: 'i3', ok: false, erro: 'Recebedor inativo.' }, { itemId: 'i4', ok: false, erro: null }
      ],
      sessao: concluir(session, ['i1', 'i2'])
    });
    const { result, invalidar, onConcluida } = montar(session);
    await act(() => result.current.confirmar());
    expect(api.processarRevisao).toHaveBeenCalledTimes(1);
    expect(api.processarRevisao.mock.calls[0][2].itens.map((i) => `${i.itemId}:${i.acao}`)).toEqual(['i1:criar', 'i2:vincular', 'i3:criar', 'i4:criar']);
    expect(result.current.erros).toEqual({ i3: 'Recebedor inativo.', i4: 'Não foi possível processar esta linha.' });
    expect(result.current.resumo).toEqual({ concluidos: 2, falhas: 2 });
    expect(result.current.analises.i1.situacao).toBe('concluido');
    expect(result.current.confirmando).toBe(false);
    expect(onConcluida).not.toHaveBeenCalled();
    // Faturas, contas, painel e extrato são recarregados.
    const raizes = invalidar.mock.calls.map(([filtro]) => (filtro?.queryKey as string[])[0]);
    expect(raizes).toEqual(expect.arrayContaining(['faturas', 'contas-pagar', 'contas-receber', 'dashboard', 'movimentacoes']));

    // Corrigir a linha apaga o erro dela.
    act(() => result.current.update('i3', { recebedorId: 'rec2' }));
    expect(result.current.erros).toEqual({ i4: 'Não foi possível processar esta linha.' });
  });

  it('avisa a tela quando todos os itens foram concluídos e apaga a cópia local', async () => {
    const session = sessaoFatura({ itens: [itemFatura('a', 'A', 10, { preferencias: memoriaFatura() })] });
    api.processarRevisao.mockResolvedValue({ resultados: [{ itemId: 'a', ok: true, erro: null }], sessao: concluir(session, ['a']) });
    const { result, onConcluida } = montar(session);
    await act(() => result.current.confirmar());
    expect(onConcluida).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem(CHAVE)).toBeNull();
  });

  it('envia todos os itens numa operação só (o servidor divide em blocos)', async () => {
    const itens = Array.from({ length: 101 }, (_, n) => itemFatura(`i${n}`, `LOJA ${n}`, 10, { preferencias: memoriaFatura() }));
    const session = sessaoFatura({ itens });
    api.processarRevisao.mockImplementation(async (_f, _s, request) => ({ resultados: request.itens.map((i) => ({ itemId: i.itemId, ok: true, erro: null })), sessao: session }));
    const { result } = montar(session);
    await act(() => result.current.confirmar());
    expect(api.processarRevisao.mock.calls.map((c) => c[2].itens.length)).toEqual([101]);
    expect(result.current.resumo).toEqual({ concluidos: 101, falhas: 0 });
  });

  it('não envia nada quando não há item pronto marcado', async () => {
    const { result } = montar();
    act(() => result.current.selecionar(['i1', 'i2', 'i3', 'i4'], false));
    await act(() => result.current.confirmar());
    expect(api.processarRevisao).not.toHaveBeenCalled();
    expect(result.current.mensagem).toBe('Nenhum item pronto está marcado para confirmar.');
  });

  it('em conflito (409) recarrega a revisão e pede para confirmar de novo', async () => {
    const session = sessaoFatura();
    api.processarRevisao.mockRejectedValue(erro(409, 'Conflito.'));
    api.obter.mockResolvedValue(concluir(session, ['i1']));
    const { result, invalidar } = montar(session);
    await act(() => result.current.confirmar());
    expect(result.current.erroGeral).toBe('A revisão foi alterada em outro lugar. Atualizamos os dados: confira e confirme de novo.');
    expect(result.current.analises.i1.situacao).toBe('concluido');
    expect(invalidar).not.toHaveBeenCalled();

    api.obter.mockRejectedValue(erro(500, 'Sem conexão.'));
    await act(() => result.current.confirmar());
    expect(result.current.erroGeral).not.toContain('Atualizamos os dados');
  });

  it('mostra o erro real quando o pedido falha', async () => {
    api.processarRevisao.mockRejectedValue(new Error('Rede indisponível'));
    const { result } = montar();
    await act(() => result.current.confirmar());
    expect(result.current.erroGeral).toBeTruthy();
    expect(result.current.resumo).toBeNull();
    expect(result.current.confirmando).toBe(false);
  });
});

describe('leitura parcial e sugestões', () => {
  it('registra o aceite da leitura parcial e mostra o erro quando falha', async () => {
    const { result } = montar(sessaoFatura({ leituraParcial: true, diferencaLeitura: 12.4 }));
    api.aceitarLeituraParcial.mockRejectedValueOnce(new Error('Falhou'));
    await act(() => result.current.aceitarLeituraParcial());
    expect(result.current.erroGeral).toBeTruthy();
    expect(result.current.session.leituraParcialAceita).toBe(false);
    api.aceitarLeituraParcial.mockResolvedValue(undefined);
    await act(() => result.current.aceitarLeituraParcial());
    expect(api.aceitarLeituraParcial).toHaveBeenCalledWith('fat1', 'sess1');
    expect(result.current.session.leituraParcialAceita).toBe(true);
    expect(result.current.erroGeral).toBe('');
  });

  it('aplica novas sugestões só nos campos vazios de quem cria lançamento', async () => {
    const { result } = montar();
    api.sugerir.mockResolvedValue({
      sugestoes: [
        { itemId: 'i5', descricao: 'Loja', recebedorId: 'rec4', contaGerencialId: 'cg4', confianca: 0.7, origem: 'ia' },
        { itemId: 'i1', recebedorId: 'outro', confianca: 0.7, origem: 'ia' },
        { itemId: 'i2', recebedorId: 'outro', confianca: 0.7, origem: 'ia' },
        { itemId: 'sumiu', recebedorId: 'outro', confianca: 0.7, origem: 'ia' }
      ]
    } as never);
    await act(() => result.current.sugerir());
    expect(result.current.rows.i5).toMatchObject({ descricao: 'Loja', recebedorId: 'rec4' });
    expect(result.current.rows.i1.recebedorId).toBe('rec2');
    expect(result.current.mensagem).toContain('Sugestões aplicadas em 1 item');

    api.sugerir.mockResolvedValue({ sugestoes: [] } as never);
    await act(() => result.current.sugerir());
    expect(result.current.mensagem).toBe('Não há novas sugestões para os itens pendentes.');

    api.sugerir.mockRejectedValue(new Error('IA indisponível'));
    await act(() => result.current.sugerir());
    expect(result.current.erroGeral).toBeTruthy();
    expect(result.current.sugerindo).toBe(false);
  });
});
