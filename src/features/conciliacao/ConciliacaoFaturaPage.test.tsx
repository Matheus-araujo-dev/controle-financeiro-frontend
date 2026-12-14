import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { conciliacaoFaturaApi } from '../../services/http/conciliacao-fatura-api';
import { financeiroApi } from '../../services/http/financeiro-api';
import { useAuthStore } from '../../store/auth-store';
import type { ConciliacaoFatura, RascunhoLoteItem } from '../../types/conciliacao-fatura';
import { ConciliacaoFaturaPage } from './ConciliacaoFaturaPage';
import { candidato, contaSistema, itemFatura, memoriaFatura, sessaoFatura } from './revisao-fatura-fixtures';

vi.mock('../../services/http/conciliacao-fatura-api', async (original) => {
  const real = await original<typeof import('../../services/http/conciliacao-fatura-api')>();
  return {
    ...real,
    conciliacaoFaturaApi: {
      listar: vi.fn(), obter: vi.fn(), processarLote: vi.fn(), salvarRascunhos: vi.fn(), aceitarLeituraParcial: vi.fn(), sugerir: vi.fn(),
      previaReembolso: vi.fn(), enviar: vi.fn(), obterImportacao: vi.fn(), retomar: vi.fn()
    }
  };
});
vi.mock('../../services/http/financeiro-api', () => ({ financeiroApi: { faturas: { obterPorId: vi.fn() } } }));
vi.mock('../financeiro/module-config', () => {
  const pessoas = [{ value: 'pag1', label: 'Matheus' }, { value: 'rec1', label: 'Netflix' }, { value: 'rec2', label: 'Mercado Bom Preço' }, { value: 'rec3', label: 'Uber' }];
  const config = {
    loadPessoaOptions: vi.fn().mockResolvedValue(pessoas),
    loadResponsavelOptions: vi.fn().mockResolvedValue(pessoas),
    loadFormaPagamentoOptions: vi.fn().mockResolvedValue([{ value: 'forma1', label: 'Cartão de crédito', ehCartao: true }]),
    loadRateioOptions: vi.fn().mockResolvedValue([{ value: 'cg1', label: 'Mercado' }, { value: 'cg2', label: 'Assinaturas' }, { value: 'cg3', label: 'Transporte' }])
  };
  return { contasPagarModuleConfig: config, contasReceberModuleConfig: config };
});
vi.mock('../cadastros/quick-add/QuickAddPessoaModal', () => ({
  QuickAddPessoaModal: ({ open, defaultRole, onSuccess }: { open: boolean; defaultRole: string; onSuccess: (id: string, label: string) => void }) =>
    open ? <button onClick={() => onSuccess('novo', `Novo ${defaultRole}`)}>Salvar novo {defaultRole}</button> : null
}));
vi.mock('../cadastros/quick-add/QuickAddContaGerencialModal', () => ({ QuickAddContaGerencialModal: () => null }));

const api = vi.mocked(conciliacaoFaturaApi);
const salvos = (itens: RascunhoLoteItem[]) => ({ resultados: itens.map((i) => ({ itemId: i.itemId, ok: true, atualizadoEmUtc: 'v2', erro: null, conflito: false })) });
const concluir = (session: ConciliacaoFatura, ids: string[]): ConciliacaoFatura => ({
  ...session, itens: session.itens.map((i) => (ids.includes(i.id) ? { ...i, status: 'Conciliado' } : i))
});

function Onde() {
  const location = useLocation();
  return <p data-testid="onde">{location.pathname + location.search}</p>;
}

function abrir(rota = '/faturas/fat1/conciliar?sessao=sess1') {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[rota]}>
        <Routes>
          <Route path="/faturas/:id/conciliar" element={<><ConciliacaoFaturaPage /><Onde /></>} />
          <Route path="*" element={<Onde />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

const filtro = (nome: RegExp) => screen.getByRole('button', { name: nome });
const linha = (descricao: string) => screen.getByRole('button', { name: new RegExp(`^${descricao}`) });
const linhas = () => within(screen.getByRole('list', { name: 'Lançamentos da fatura' })).getAllByRole('listitem').map((li) => li.getAttribute('data-item-id'));
const escolher = async (rotulo: string, opcao: string) => {
  await userEvent.click(screen.getByLabelText(rotulo));
  await userEvent.click(await screen.findByRole('option', { name: opcao }));
};

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  useAuthStore.setState({ currentUser: { userId: 'u1', displayName: 'Ana' } });
  vi.mocked(financeiroApi.faturas.obterPorId).mockResolvedValue({ id: 'fat1', dataVencimento: '2026-04-20', cartaoNome: 'Nubank' } as never);
  api.listar.mockResolvedValue([{ id: 'sess1', nomeArquivo: 'nubank-abril.pdf', status: 'EmRevisao' }] as never);
  api.obter.mockResolvedValue(sessaoFatura());
  api.salvarRascunhos.mockImplementation(async (_f, _s, itens) => salvos(itens));
});
afterEach(() => useAuthStore.setState({ currentUser: null }));

describe('abertura da revisão', () => {
  it('retoma sozinha quando há exatamente uma revisão em andamento', async () => {
    abrir('/faturas/fat1/conciliar');
    expect(await screen.findByRole('heading', { name: 'nubank-abril.pdf' })).toBeInTheDocument();
    expect(api.obter).toHaveBeenCalledWith('fat1', 'sess1');
    expect(screen.getByText('Nubank · vencimento 20/04/2026')).toBeInTheDocument();
    expect(screen.getByText(/5 lançamentos · R\$\s?316,30 · total impresso R\$\s?316,30/)).toBeInTheDocument();
  });

  it('com mais de uma revisão pergunta qual continuar; sem nenhuma oferece o envio do arquivo', async () => {
    api.listar.mockResolvedValue([
      { id: 'sess1', nomeArquivo: 'a.pdf', status: 'EmRevisao' }, { id: 'sess2', nomeArquivo: 'b.pdf', status: 'EmRevisao' },
      { id: 'sess0', nomeArquivo: 'velha.pdf', status: 'Concluida' }
    ] as never);
    const { unmount } = abrir('/faturas/fat1/conciliar');
    expect(await screen.findByText('Há 2 revisões em andamento. Qual você quer continuar?')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Importar fatura' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Continuar b.pdf' }));
    await waitFor(() => expect(api.obter).toHaveBeenCalledWith('fat1', 'sess2'));
    unmount();

    api.listar.mockResolvedValue([]);
    abrir('/faturas/fat1/conciliar');
    expect(await screen.findByRole('region', { name: 'Importar fatura' })).toBeInTheDocument();
    expect(screen.queryByText(/revisões em andamento/)).not.toBeInTheDocument();
  });

  it('mostra o erro real quando a fatura, a lista ou a revisão não carregam', async () => {
    api.obter.mockRejectedValueOnce(new Error('Revisão não encontrada.'));
    const primeira = abrir();
    expect(await screen.findByText('Não foi possível abrir a revisão')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByRole('heading', { name: 'nubank-abril.pdf' })).toBeInTheDocument();
    primeira.unmount();

    api.listar.mockRejectedValueOnce(new Error('Falhou'));
    const segunda = abrir('/faturas/fat1/conciliar');
    expect(await screen.findByText('Não foi possível carregar as revisões')).toBeInTheDocument();
    segunda.unmount();

    vi.mocked(financeiroApi.faturas.obterPorId).mockRejectedValueOnce(new Error('Fatura não existe'));
    abrir();
    expect(await screen.findByText('Não foi possível carregar a fatura')).toBeInTheDocument();
  });
});

describe('revisão já preenchida', () => {
  it('abre no que precisa de atenção, com contadores, origem do preenchimento e total pronto', async () => {
    abrir();
    await screen.findByRole('heading', { name: 'nubank-abril.pdf' });
    expect(filtro(/^Prontos\s*4$/)).toHaveAttribute('aria-pressed', 'false');
    expect(filtro(/^Faltam dados\s*1$/)).toHaveAttribute('aria-pressed', 'true');
    expect(filtro(/^Conferir vínculo\s*0$/)).toBeInTheDocument();
    expect(filtro(/^Concluídos\s*0$/)).toBeInTheDocument();
    expect(linhas()).toEqual(['i5']);
    expect(screen.getByText('Complete descrição, recebedor, pagador e forma de pagamento.')).toBeInTheDocument();

    await userEvent.click(filtro(/^Prontos/));
    expect(linhas()).toEqual(['i1', 'i2', 'i3', 'i4']);
    expect(screen.getByText('Memória · 95%')).toBeInTheDocument();
    expect(screen.getAllByText('IA · 82%')).toHaveLength(2);
    expect(screen.getByText('Vínculo pronto')).toBeInTheDocument();
    expect(screen.getByText('Matheus · Mercado Bom Preço · Mercado')).toBeInTheDocument();
    const rodape = screen.getByRole('region', { name: 'Confirmação' });
    expect(within(rodape).getByText(/4 prontos · R\$\s?293,00/)).toBeInTheDocument();
    expect(within(rodape).getByText(/0 de 5 concluídos/)).toBeInTheDocument();
    expect(within(rodape).getByRole('progressbar', { name: 'Itens concluídos' })).toHaveAttribute('aria-valuenow', '0');
    expect(screen.getByText(/sem item no arquivo \(0\)/)).toBeInTheDocument();
  });

  it('busca, ordena por valor e agrupa por estabelecimento', async () => {
    abrir();
    await screen.findByRole('heading', { name: 'nubank-abril.pdf' });
    await userEvent.click(filtro(/^Todos/));
    await escolher('Ordenar por', 'Maior valor');
    expect(linhas()).toEqual(['i1', 'i2', 'i4', 'i3', 'i5']);

    await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar lançamento' }), 'uber');
    expect(linhas()).toEqual(['i4', 'i3']);
    await userEvent.clear(screen.getByRole('searchbox'));
    await userEvent.type(screen.getByRole('searchbox'), 'nada disso');
    expect(screen.getByText('Nenhum lançamento corresponde à busca.')).toBeInTheDocument();
    await userEvent.clear(screen.getByRole('searchbox'));

    await userEvent.click(screen.getByRole('button', { name: 'Agrupar por estabelecimento' }));
    const grupo = screen.getByRole('region', { name: 'Estabelecimento UBER *TRIP' });
    expect(within(grupo).getByText('· 2 itens')).toBeInTheDocument();
    expect(within(grupo).getAllByRole('listitem')).toHaveLength(2);
    expect(window.localStorage.getItem('conciliacao-fatura:agrupar')).toBe('1');
    await userEvent.click(screen.getByRole('button', { name: 'Agrupado por estabelecimento' }));
    expect(screen.queryByRole('region', { name: 'Estabelecimento UBER *TRIP' })).not.toBeInTheDocument();

    await userEvent.click(filtro(/^Concluídos/));
    expect(screen.getByText('Nenhum item nesta situação.')).toBeInTheDocument();
  });

  it('desenha a lista aos poucos em vez de paginar', async () => {
    const itens = Array.from({ length: 130 }, (_, n) => itemFatura(`n${n}`, `LOJA ${n}`, 10, { preferencias: memoriaFatura() }));
    api.obter.mockResolvedValue(sessaoFatura({ itens, contasSistema: [] }));
    abrir();
    await screen.findByRole('heading', { name: 'nubank-abril.pdf' });
    expect(linhas()).toHaveLength(60);
    expect(screen.queryByRole('navigation', { name: /pagina/i })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Mostrar mais (70 restantes)' }));
    expect(linhas()).toHaveLength(120);
    expect(screen.getByRole('button', { name: 'Confirmar 130 itens' })).toBeEnabled();
  });
});

describe('edição de um item', () => {
  it('abre sem controles aninhados, edita, grava o rascunho sozinho e aplica ao estabelecimento', async () => {
    abrir();
    await screen.findByRole('heading', { name: 'nubank-abril.pdf' });
    await userEvent.click(filtro(/^Todos/));
    const botao = linha('UBER \\*TRIP.*23,50');
    expect(botao).toHaveAttribute('aria-expanded', 'false');
    expect(within(botao).queryByRole('checkbox')).not.toBeInTheDocument();
    await userEvent.click(botao);
    expect(botao).toHaveAttribute('aria-expanded', 'true');

    const descricao = screen.getByRole('textbox', { name: 'Descrição de UBER *TRIP' });
    expect(descricao).toHaveValue('Uber');
    await userEvent.clear(descricao);
    await userEvent.type(descricao, 'Corrida');
    await waitFor(() => expect(api.salvarRascunhos).toHaveBeenCalled(), { timeout: 4000 });
    expect(await screen.findByText('Rascunho salvo')).toBeInTheDocument();
    expect(api.salvarRascunhos.mock.calls.at(-1)![2]).toEqual([expect.objectContaining({ itemId: 'i3', dados: expect.objectContaining({ descricao: 'Corrida' }) })]);

    await userEvent.click(screen.getByRole('button', { name: 'Aplicar a todos deste estabelecimento (1)' }));
    expect(screen.getByText('Decisão copiada para 1 outro item deste estabelecimento.')).toBeInTheDocument();
    await userEvent.click(botao);
    expect(botao).toHaveAttribute('aria-expanded', 'false');
  }, 15_000);

  it('mostra os campos do reembolso assim que a linha vira reembolso, com os valores lembrados', async () => {
    api.obter.mockResolvedValue(
      sessaoFatura({
        contasSistema: [],
        itens: [
          itemFatura('a', 'FARMACIA', 10, {
            preferencias: memoriaFatura({ gerarReembolso: true, reembolsoPagadoresIds: ['rec1'], reembolsoFormaPagamentoId: 'forma1', reembolsoRateios: [{ contaGerencialId: 'cg2', proporcao: 1 }] })
          }),
          itemFatura('b', 'PADARIA', 20, { preferencias: memoriaFatura() })
        ]
      })
    );
    abrir();
    await screen.findByRole('heading', { name: 'nubank-abril.pdf' });
    await userEvent.click(linha('FARMACIA'));
    // Linha com reembolso: os campos já estão à vista, sem abrir "Mais opções".
    expect(screen.getByRole('checkbox', { name: /Gerar reembolso/ })).toBeChecked();
    expect(screen.getByLabelText('Forma do reembolso')).toBeVisible();

    await userEvent.click(linha('PADARIA'));
    const gerar = screen.getByRole('checkbox', { name: /Gerar reembolso/ });
    expect(gerar).not.toBeChecked();
    fireEvent.click(gerar);
    expect(await screen.findByLabelText('Descrição do reembolso')).toHaveValue('Reembolso: PADARIA');
    expect(screen.getByRole('combobox', { name: 'Forma do reembolso' })).toHaveValue('Cartão de crédito');
  }, 15_000);

  it('parcela divergente fica em "conferir" e só vincula com aceite explícito', async () => {
    const session = sessaoFatura({
      contasSistema: [contaSistema('conta1', 50, { descricao: 'Geladeira', numeroParcela: 2, quantidadeParcelas: 10 })],
      itens: [itemFatura('i2', 'MAGAZINE', 55.9, { candidatos: [candidato('conta1', { parcelamentoDivergente: true, correspondenciaClara: false, motivo: 'Valor próximo' })] })]
    });
    api.obter.mockResolvedValue(session);
    api.processarLote.mockResolvedValue({ resultados: [{ itemId: 'i2', ok: true, erro: null }], sessao: concluir(session, ['i2']) });
    abrir();
    await screen.findByRole('heading', { name: 'nubank-abril.pdf' });
    expect(filtro(/^Conferir vínculo\s*1$/)).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Há um lançamento parecido com parcelamento diferente. Confira antes de vincular.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirmar 0 itens' })).toBeDisabled();

    await userEvent.click(linha('MAGAZINE'));
    expect(screen.getByText('A conferir: parcelamento diferente')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Vincular a: Geladeira/ }));
    expect(screen.getByText('Os valores são diferentes: confirme o uso do valor da fatura.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: /Usar o valor da fatura/ }));
    expect(screen.getByText('O parcelamento é diferente: confirme que é o mesmo lançamento.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: /É o mesmo lançamento, mesmo com parcelamento diferente \(sistema: 2\/10; fatura: 1\/1\)/ }));

    await userEvent.click(screen.getByRole('button', { name: 'Confirmar 1 item' }));
    await waitFor(() => expect(api.processarLote).toHaveBeenCalled());
    expect(api.processarLote.mock.calls[0][2].itens[0]).toMatchObject({
      itemId: 'i2', acao: 'vincular', vincular: { contaPagarId: 'conta1', valorEsperadoSistema: 50, usarValorFatura: true, aceitarParcelaDivergente: true }
    });
  }, 15_000);

  it('cadastro rápido entra na lista de opções', async () => {
    abrir();
    await screen.findByRole('heading', { name: 'nubank-abril.pdf' });
    await userEvent.click(linha('LOJA DESCONHECIDA'));
    await userEvent.click(screen.getAllByRole('button', { name: /Novo recebedor|Nova pessoa|Adicionar/ })[0]);
    await userEvent.click(await screen.findByRole('button', { name: /Salvar novo/ }));
    await userEvent.click(screen.getByLabelText('Recebedor de LOJA DESCONHECIDA 123'));
    expect(await screen.findByRole('option', { name: /Novo (recebedor|pagador)/ })).toBeInTheDocument();
  }, 15_000);
});

describe('lote, atalhos e confirmação', () => {
  it('preenche vários campos de uma vez nos itens visíveis', async () => {
    abrir();
    await screen.findByRole('heading', { name: 'nubank-abril.pdf' });
    await userEvent.click(screen.getByRole('button', { name: 'Preencher em lote' }));
    const lote = screen.getByRole('region', { name: 'Preencher em lote' });
    expect(within(lote).getByRole('button', { name: 'Aplicar a 1 item visível' })).toBeDisabled();
    await escolher('Recebedor em lote', 'Uber');
    await escolher('Conta gerencial em lote', 'Transporte');
    await userEvent.click(within(lote).getByRole('checkbox', { name: 'Só preencher o que está vazio' }));
    await userEvent.click(within(lote).getByRole('button', { name: 'Aplicar a 1 item visível' }));
    expect(screen.getByText('Preenchimento aplicado a 1 item.')).toBeInTheDocument();
    expect(filtro(/^Prontos\s*5$/)).toBeInTheDocument();

    await userEvent.click(within(lote).getByRole('button', { name: 'Mais campos (ignorar, reembolso)' }));
    expect(within(lote).getByLabelText('Destino em lote')).toBeInTheDocument();
    expect(within(lote).getByLabelText('Gerar reembolso em lote')).toBeInTheDocument();
  }, 15_000);

  it('navega pelo teclado, marca com X e confirma com Ctrl+Enter', async () => {
    const session = sessaoFatura();
    api.processarLote.mockResolvedValue({
      resultados: ['i2', 'i3', 'i4'].map((itemId) => ({ itemId, ok: true, erro: null })), sessao: concluir(session, ['i2', 'i3', 'i4'])
    });
    abrir();
    await screen.findByRole('heading', { name: 'nubank-abril.pdf' });
    expect(screen.getByText(/Atalhos:/)).toBeInTheDocument();
    await userEvent.click(filtro(/^Prontos/));
    await userEvent.keyboard('j');
    expect(linha('SUPERMERCADO')).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    expect(linha('NETFLIX')).toHaveFocus();
    await userEvent.keyboard('k');
    expect(linha('SUPERMERCADO')).toHaveFocus();
    await userEvent.keyboard('{ArrowUp}');
    expect(linha('SUPERMERCADO')).toHaveFocus();

    await userEvent.keyboard('x');
    expect(screen.getByRole('checkbox', { name: 'Incluir SUPERMERCADO BOM PRECO na confirmação' })).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Confirmar 3 itens' })).toBeEnabled();
    await userEvent.keyboard('{Enter}');
    expect(linha('SUPERMERCADO')).toHaveAttribute('aria-expanded', 'true');
    // Digitando num campo, as letras não viram atalho.
    await userEvent.type(screen.getByRole('textbox', { name: 'Descrição de SUPERMERCADO BOM PRECO' }), 'jx');
    expect(screen.getByRole('textbox', { name: 'Descrição de SUPERMERCADO BOM PRECO' })).toHaveValue('SUPERMERCADO BOM PRECOjx');

    await userEvent.keyboard('{Control>}{Enter}{/Control}');
    await waitFor(() => expect(api.processarLote).toHaveBeenCalledTimes(1));
    expect(api.processarLote.mock.calls[0][2].itens.map((i) => i.itemId)).toEqual(['i2', 'i3', 'i4']);
    expect(await screen.findByText('3 itens confirmados.')).toBeInTheDocument();
    expect(screen.getByTestId('onde')).toHaveTextContent('/faturas/fat1/conciliar?sessao=sess1');
  }, 15_000);

  it('falha parcial: mostra o motivo na linha e deixa repetir só o que faltou', async () => {
    const session = sessaoFatura();
    api.processarLote.mockResolvedValueOnce({
      resultados: [
        { itemId: 'i1', ok: true, erro: null }, { itemId: 'i2', ok: true, erro: null },
        { itemId: 'i3', ok: false, erro: 'Recebedor inativo.' }, { itemId: 'i4', ok: true, erro: null }
      ],
      sessao: concluir(session, ['i1', 'i2', 'i4'])
    });
    abrir();
    await screen.findByRole('heading', { name: 'nubank-abril.pdf' });
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar 4 itens' }));
    expect(await screen.findByText('3 itens confirmados; 1 item com erro continua na lista com o motivo.')).toBeInTheDocument();
    expect(screen.getByText('Recebedor inativo.')).toBeInTheDocument();
    // A linha recusada abre sozinha, na aba "Todos".
    expect(filtro(/^Todos/)).toHaveAttribute('aria-pressed', 'true');
    expect(linha('UBER \\*TRIP.*23,50')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByText('Conciliado')).toHaveLength(3);
    expect(screen.getByRole('progressbar', { name: 'Itens concluídos' })).toHaveAttribute('aria-valuenow', '3');

    api.processarLote.mockResolvedValueOnce({ resultados: [{ itemId: 'i3', ok: true, erro: null }], sessao: concluir(session, ['i1', 'i2', 'i3', 'i4']) });
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar 1 item' }));
    await waitFor(() => expect(api.processarLote).toHaveBeenCalledTimes(2));
    expect(api.processarLote.mock.calls[1][2].itens.map((i) => i.itemId)).toEqual(['i3']);
  }, 15_000);

  it('quando tudo é confirmado volta para a fatura', async () => {
    const session = sessaoFatura({ contasSistema: [], itens: [itemFatura('a', 'PADARIA', 20, { preferencias: memoriaFatura() })] });
    api.obter.mockResolvedValue(session);
    api.processarLote.mockResolvedValue({ resultados: [{ itemId: 'a', ok: true, erro: null }], sessao: concluir(session, ['a']) });
    abrir();
    await screen.findByRole('heading', { name: 'nubank-abril.pdf' });
    await userEvent.click(screen.getByRole('button', { name: 'Marcar visíveis' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar 1 item' }));
    await waitFor(() => expect(screen.getByTestId('onde')).toHaveTextContent(/^\/faturas\/fat1$/));
  });

  it('item que ainda não pode ser confirmado aparece desmarcado e travado até ficar pronto', async () => {
    abrir();
    await screen.findByRole('heading', { name: 'nubank-abril.pdf' });
    const caixa = () => screen.getByRole('checkbox', { name: 'Incluir LOJA DESCONHECIDA 123 na confirmação' });
    expect(caixa()).not.toBeChecked();
    expect(caixa()).toBeDisabled();
    // Na aba de pendências não há o que marcar em massa.
    expect(screen.queryByRole('button', { name: 'Marcar visíveis' })).not.toBeInTheDocument();
    await userEvent.click(linha('LOJA DESCONHECIDA'));
    await userEvent.keyboard('x');
    expect(caixa()).not.toBeChecked();

    await escolher('Destino de LOJA DESCONHECIDA 123', 'Ignorar item');
    expect(caixa()).toBeEnabled();
    expect(caixa()).toBeChecked();
    // O rodapé conta exatamente as caixas marcadas.
    await userEvent.click(filtro(/^Todos/));
    expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(5);
    expect(screen.getByRole('button', { name: 'Confirmar 5 itens' })).toBeEnabled();
  }, 15_000);

  it('desmarcar visíveis tira os itens da confirmação', async () => {
    abrir();
    await screen.findByRole('heading', { name: 'nubank-abril.pdf' });
    await userEvent.click(filtro(/^Prontos/));
    await userEvent.click(screen.getByRole('button', { name: 'Desmarcar visíveis' }));
    expect(screen.getByRole('button', { name: 'Confirmar 0 itens' })).toBeDisabled();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Incluir NETFLIX.COM na confirmação' }));
    expect(screen.getByRole('button', { name: 'Confirmar 1 item' })).toBeEnabled();
  });
});

describe('leitura parcial e avisos', () => {
  it('bloqueia a confirmação (botão e atalho) até o aceite explícito da diferença', async () => {
    api.obter.mockResolvedValue(sessaoFatura({ leituraParcial: true, diferencaLeitura: 12.4, totalDocumento: 328.7 }));
    api.aceitarLeituraParcial.mockResolvedValue(undefined);
    abrir();
    const faixa = await screen.findByRole('region', { name: 'Leitura parcial' });
    expect(within(faixa).getByText(/A leitura deste arquivo foi parcial: faltam R\$\s?12,40 em relação ao total da fatura\./)).toBeInTheDocument();
    // Os três números fecham: impresso − lido = diferença.
    expect(within(faixa).getByText(/Total impresso na fatura: R\$\s?328,70 · lido no arquivo: R\$\s?316,30\./)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirmar 4 itens' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Confirmar 4 itens' })).toHaveAccessibleDescription('Aceite a leitura parcial.');
    await userEvent.keyboard('{Control>}{Enter}{/Control}');
    expect(api.processarLote).not.toHaveBeenCalled();

    await userEvent.click(within(faixa).getByRole('button', { name: 'Continuar mesmo assim' }));
    expect(api.aceitarLeituraParcial).toHaveBeenCalledWith('fat1', 'sess1');
    expect(await within(faixa).findByText(/Leitura parcial aceita/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirmar 4 itens' })).toBeEnabled();
  });

  it('mostra aviso de leitura, erro do servidor ao pedir sugestões e falha do rascunho com "tentar de novo"', async () => {
    api.obter.mockResolvedValue(sessaoFatura({ avisoLeitura: 'Duas linhas foram lidas por OCR.', diferencaLeitura: -3 }));
    api.sugerir.mockRejectedValue(new Error('Sugestões indisponíveis agora.'));
    abrir();
    expect(await screen.findByText('Duas linhas foram lidas por OCR.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Pedir sugestões' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    api.salvarRascunhos.mockRejectedValueOnce(new Error('Sem conexão'));
    await userEvent.click(filtro(/^Prontos/));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Incluir NETFLIX.COM na confirmação' }));
    const tentar = await screen.findByRole('button', { name: 'Tentar de novo' }, { timeout: 4000 });
    expect(screen.getByText(/Rascunho não salvo/)).toBeInTheDocument();
    await act(async () => tentar.click());
    expect(await screen.findByText('Rascunho salvo', undefined, { timeout: 4000 })).toBeInTheDocument();
  }, 15_000);
});
