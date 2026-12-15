import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import { HistoricoSection } from './HistoricoSection';

vi.mock('../../../services/http/auditoria-api', () => ({
  auditoriaApi: { historico: vi.fn(), listar: vi.fn(), opcoes: vi.fn() }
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

function renderSection(tipoConta: 'contasPagar' | 'contasReceber' = 'contasPagar') {
  return render(
    <MemoryRouter>
      <QueryClientProvider client={createQC()}>
        <HistoricoSection id="id-123" tipoConta={tipoConta} />
      </QueryClientProvider>
    </MemoryRouter>
  );
}

describe('HistoricoSection (conta)', () => {
  beforeEach(() => vi.mocked(auditoriaApi.historico).mockReset());

  it('usa o histórico genérico com o tipo da conta e mostra ação, autor e origem', async () => {
    vi.mocked(auditoriaApi.historico).mockResolvedValue([
      entrada({ id: 'e1', acao: 'Criação', origem: 'Mcp', origemRotulo: 'MCP', realizadoPor: 'Ana via Agente (API key)' }),
      entrada({ id: 'e2', acao: 'Liquidação', ocorreuEmUtc: '2026-07-10T15:30:00Z', alteracoes: [{ campo: 'Vencimento', antes: '01/07/2026', depois: '10/07/2026' }] })
    ]);
    renderSection('contasPagar');

    expect(await screen.findByText('Criação')).toBeInTheDocument();
    expect(auditoriaApi.historico).toHaveBeenCalledWith('contas-pagar', 'id-123');
    expect(screen.getByText('Liquidação')).toBeInTheDocument();
    expect(screen.getByText('MCP')).toBeInTheDocument();
    expect(screen.getByText('Ana via Agente (API key)')).toBeInTheDocument();
    expect(screen.getByText('2 eventos')).toBeInTheDocument();
    expect(screen.getByText('01/07/2026')).toBeInTheDocument();
    expect(screen.getByText('10/07/2026')).toBeInTheDocument();
  });

  it('conta a receber usa o tipo contas-receber', async () => {
    vi.mocked(auditoriaApi.historico).mockResolvedValue([entrada({ id: 'e1' })]);
    renderSection('contasReceber');
    await waitFor(() => expect(auditoriaApi.historico).toHaveBeenCalledWith('contas-receber', 'id-123'));
    expect(await screen.findByText('1 evento')).toBeInTheDocument();
  });

  it('não renderiza nada com histórico vazio', async () => {
    vi.mocked(auditoriaApi.historico).mockResolvedValue([]);
    const { container } = renderSection();
    await waitFor(() => {
      expect(auditoriaApi.historico).toHaveBeenCalled();
      expect(container.firstChild).toBeNull();
    });
  });

  it('resposta inesperada (não lista) não quebra a tela', async () => {
    vi.mocked(auditoriaApi.historico).mockResolvedValue({} as never);
    const { container } = renderSection();
    await waitFor(() => {
      expect(auditoriaApi.historico).toHaveBeenCalled();
      expect(container.firstChild).toBeNull();
    });
  });

  it('autor de recorrência leva ao detalhe da regra', async () => {
    vi.mocked(auditoriaApi.historico).mockResolvedValue([
      entrada({ id: 'e3', acao: 'Criação', realizadoPor: 'Recorrência automática', origem: 'Recorrencia', origemRotulo: 'Recorrência automática', regraRecorrenciaId: 'rec-9' })
    ]);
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
    await userEvent.click(await screen.findByRole('button', { name: /Recorrência automática/ }));
    expect(await screen.findByText('Detalhe da recorrência')).toBeInTheDocument();
  });

  it('ações de exclusão, estorno e inativação são exibidas', async () => {
    vi.mocked(auditoriaApi.historico).mockResolvedValue([
      entrada({ id: 'a', acao: 'Estorno' }),
      entrada({ id: 'b', acao: 'Exclusão', alteracoes: [{ campo: 'Descrição', antes: 'X', depois: null }] }),
      entrada({ id: 'c', acao: 'Inativação' }),
      entrada({ id: 'd', acao: 'Reativação' })
    ]);
    renderSection();
    expect(await screen.findByText('Estorno')).toBeInTheDocument();
    expect(screen.getByText('Exclusão')).toBeInTheDocument();
    expect(screen.getByText('Inativação')).toBeInTheDocument();
    expect(screen.getByText('Dados no momento da exclusão')).toBeInTheDocument();
  });
});
