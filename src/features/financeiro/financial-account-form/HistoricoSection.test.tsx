import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import { HistoricoSection } from './HistoricoSection';

vi.mock('../../../services/http/auditoria-api', () => ({
  auditoriaApi: { historico: vi.fn(), historicoPaginado: vi.fn(), listar: vi.fn(), opcoes: vi.fn() }
}));

import { auditoriaApi } from '../../../services/http/auditoria-api';

function createQC() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
}

function entrada(over: Record<string, unknown>) {
  return {
    id: 'e',
    tipoEntidade: 'contas-pagar',
    tipoEntidadeRotulo: 'Conta a pagar',
    entidadeId: 'id-123',
    entidadeDescricao: 'Aluguel',
    entidadeExcluida: false,
    acao: 'Edição',
    realizadoPor: 'Ana',
    origem: 'Tela',
    origemRotulo: 'Tela',
    ocorreuEmUtc: '2026-07-01T10:00:00Z',
    alteracoes: [],
    regraRecorrenciaId: null,
    ...over
  };
}

function pagina(items: unknown[], page = 1, totalItems = items.length, pageSize = 10) {
  return { items, page, pageSize, totalItems, totalPages: Math.max(1, Math.ceil(totalItems / pageSize)) } as never;
}

function renderSection(tipoConta: 'contasPagar' | 'contasReceber' = 'contasPagar') {
  return render(
    <MemoryRouter>
      <QueryClientProvider client={createQC()}>
        <HistoricoSection id="id-123" tipoConta={tipoConta} />
      </QueryClientProvider>
    </MemoryRouter>
  );
}

async function expandir() {
  await userEvent.click(screen.getByRole('button', { name: /Histórico/ }));
}

type ObserverCb = (entries: Array<{ isIntersecting: boolean }>) => void;
let observerCallbacks: ObserverCb[] = [];

describe('HistoricoSection (conta)', () => {
  beforeEach(() => {
    vi.mocked(auditoriaApi.historicoPaginado).mockReset();
    observerCallbacks = [];
    vi.stubGlobal('IntersectionObserver', class {
      constructor(cb: ObserverCb) { observerCallbacks.push(cb); }
      observe() {}
      disconnect() {}
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('começa recolhido e não busca nada até expandir', async () => {
    renderSection();
    expect(screen.getByRole('button', { name: /Histórico/ })).toHaveAttribute('aria-expanded', 'false');
    expect(auditoriaApi.historicoPaginado).not.toHaveBeenCalled();
  });

  it('ao expandir usa o tipo da conta, pagina de 10 e mostra ação, autor, origem e total', async () => {
    vi.mocked(auditoriaApi.historicoPaginado).mockResolvedValue(pagina([
      entrada({ id: 'e2', acao: 'Liquidação', ocorreuEmUtc: '2026-07-10T15:30:00Z', alteracoes: [{ campo: 'Vencimento', antes: '01/07/2026', depois: '10/07/2026' }] }),
      entrada({ id: 'e1', acao: 'Criação', origem: 'Mcp', origemRotulo: 'MCP', realizadoPor: 'Ana via Agente (API key)' })
    ]));
    renderSection('contasPagar');
    await expandir();

    expect(await screen.findByText('Criação')).toBeInTheDocument();
    expect(auditoriaApi.historicoPaginado).toHaveBeenCalledWith('contas-pagar', 'id-123', 1, 10);
    expect(screen.getByText('Liquidação')).toBeInTheDocument();
    expect(screen.getByText('MCP')).toBeInTheDocument();
    expect(screen.getByText('Ana via Agente (API key)')).toBeInTheDocument();
    expect(screen.getByText('2 eventos')).toBeInTheDocument();
    expect(screen.getByText('01/07/2026')).toBeInTheDocument();
    expect(screen.getByText('10/07/2026')).toBeInTheDocument();
  });

  it('conta a receber usa o tipo contas-receber', async () => {
    vi.mocked(auditoriaApi.historicoPaginado).mockResolvedValue(pagina([entrada({ id: 'e1' })]));
    renderSection('contasReceber');
    await expandir();
    await waitFor(() => expect(auditoriaApi.historicoPaginado).toHaveBeenCalledWith('contas-receber', 'id-123', 1, 10));
    expect(await screen.findByText('1 evento')).toBeInTheDocument();
  });

  it('carrega a próxima página ao chegar ao fim da lista (rolagem infinita)', async () => {
    vi.mocked(auditoriaApi.historicoPaginado)
      .mockResolvedValueOnce(pagina([entrada({ id: 'p1', acao: 'Criação' })], 1, 12))
      .mockResolvedValueOnce(pagina([entrada({ id: 'p2', acao: 'Estorno' })], 2, 12));
    renderSection();
    await expandir();
    expect(await screen.findByText('12 eventos')).toBeInTheDocument();
    await waitFor(() => expect(observerCallbacks.length).toBeGreaterThan(0));
    act(() => observerCallbacks.at(-1)!([{ isIntersecting: true }]));
    expect(await screen.findByText('Estorno')).toBeInTheDocument();
    expect(auditoriaApi.historicoPaginado).toHaveBeenLastCalledWith('contas-pagar', 'id-123', 2, 10);
    expect(screen.queryByRole('button', { name: 'Carregar mais' })).not.toBeInTheDocument();
  });

  it('botão "Carregar mais" também busca a próxima página', async () => {
    vi.mocked(auditoriaApi.historicoPaginado)
      .mockResolvedValueOnce(pagina([entrada({ id: 'p1', acao: 'Criação' })], 1, 12))
      .mockResolvedValueOnce(pagina([entrada({ id: 'p2', acao: 'Inativação' })], 2, 12));
    renderSection();
    await expandir();
    await userEvent.click(await screen.findByRole('button', { name: 'Carregar mais' }));
    expect(await screen.findByText('Inativação')).toBeInTheDocument();
  });

  it('histórico vazio mostra mensagem e recolhe de novo', async () => {
    vi.mocked(auditoriaApi.historicoPaginado).mockResolvedValue(pagina([]));
    renderSection();
    await expandir();
    expect(await screen.findByText('Nenhum evento registrado.')).toBeInTheDocument();
    await expandir();
    expect(screen.queryByText('Nenhum evento registrado.')).not.toBeInTheDocument();
  });

  it('resposta inesperada (não lista) não quebra a tela', async () => {
    vi.mocked(auditoriaApi.historicoPaginado).mockResolvedValue({} as never);
    renderSection();
    await expandir();
    expect(await screen.findByText('Nenhum evento registrado.')).toBeInTheDocument();
  });

  it('erro na busca mostra aviso', async () => {
    vi.mocked(auditoriaApi.historicoPaginado).mockRejectedValue(new Error('x'));
    renderSection();
    await expandir();
    expect(await screen.findByText('Não foi possível carregar o histórico.')).toBeInTheDocument();
  });

  it('autor de recorrência leva ao detalhe da regra', async () => {
    vi.mocked(auditoriaApi.historicoPaginado).mockResolvedValue(pagina([
      entrada({ id: 'e3', acao: 'Criação', realizadoPor: 'Recorrência automática', origem: 'Recorrencia', origemRotulo: 'Recorrência automática', regraRecorrenciaId: 'rec-9' })
    ]));
    render(
      <MemoryRouter initialEntries={['/contas-pagar/id-123']}>
        <QueryClientProvider client={createQC()}>
          <Routes>
            <Route path="/contas-pagar/:id" element={<HistoricoSection id="id-123" tipoConta="contasPagar" />} />
            <Route path="/recorrencias/:id" element={<div>Detalhe da recorrência</div>} />
          </Routes>
        </QueryClientProvider>
      </MemoryRouter>
    );
    await expandir();
    await userEvent.click(await screen.findByRole('button', { name: /Recorrência automática/ }));
    expect(await screen.findByText('Detalhe da recorrência')).toBeInTheDocument();
  });

  it('ações de exclusão, estorno e inativação são exibidas', async () => {
    vi.mocked(auditoriaApi.historicoPaginado).mockResolvedValue(pagina([
      entrada({ id: 'a', acao: 'Estorno' }),
      entrada({ id: 'b', acao: 'Exclusão', alteracoes: [{ campo: 'Descrição', antes: 'X', depois: null }] }),
      entrada({ id: 'c', acao: 'Inativação' }),
      entrada({ id: 'd', acao: 'Reativação' })
    ]));
    renderSection();
    await expandir();
    expect(await screen.findByText('Estorno')).toBeInTheDocument();
    expect(screen.getByText('Exclusão')).toBeInTheDocument();
    expect(screen.getByText('Inativação')).toBeInTheDocument();
    expect(screen.getByText('Dados no momento da exclusão')).toBeInTheDocument();
  });
});
