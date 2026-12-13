import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ConciliacaoListPage from './ConciliacaoListPage';
import { conciliacoesApi } from '../../services/http/conciliacoes-api';

vi.mock('../../services/http/conciliacoes-api', () => ({ conciliacoesApi: { listar: vi.fn(), criar: vi.fn() } }));
vi.mock('../../services/http/cadastros-api', () => ({
  cadastrosApi: { contasBancarias: { listar: vi.fn().mockResolvedValue({ items: [], page: 1, pageSize: 100, totalItems: 0, totalPages: 0 }) } }
}));

const resumo = {
  id: 'c1', nomeArquivo: 'extrato-setembro.ofx', contaBancariaId: 'b1', contaBancariaNome: 'Conta removida',
  periodoInicio: '2026-09-01', periodoFim: '2026-09-30', dataCriacao: '2026-10-01T10:00:00Z', totalItens: 12, itensConciliados: 4, status: 'EmAndamento' as const
};

function renderPage() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/conciliacoes']}>
        <Routes>
          <Route path="/conciliacoes" element={<ConciliacaoListPage />} />
          <Route path="/conciliacoes/:id" element={<p>detalhe aberto</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('ConciliacaoListPage', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lista as conciliações (inclusive de conta removida) e abre o detalhe', async () => {
    vi.mocked(conciliacoesApi.listar).mockResolvedValue({ items: [resumo], totalCount: 1, page: 1, pageSize: 20 });
    renderPage();

    expect((await screen.findAllByText('extrato-setembro.ofx')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Conta removida').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Em andamento').length).toBeGreaterThan(0);
    expect(conciliacoesApi.listar).toHaveBeenCalledWith({ page: 1, pageSize: 20, search: '' });

    await userEvent.click(screen.getAllByText('extrato-setembro.ofx')[0]);
    expect(await screen.findByText('detalhe aberto')).toBeInTheDocument();
  });

  it('mostra o erro quando a listagem falha', async () => {
    vi.mocked(conciliacoesApi.listar).mockRejectedValue(new Error('Falha na API'));
    renderPage();
    expect(await screen.findByText('Erro ao carregar conciliações')).toBeInTheDocument();
    expect(screen.getByText('Falha na API')).toBeInTheDocument();
  });

  it('busca pelo nome do arquivo no servidor e volta para a primeira página (PERF-08)', async () => {
    vi.mocked(conciliacoesApi.listar).mockResolvedValue({ items: [resumo], totalCount: 1, page: 1, pageSize: 20 });
    renderPage();
    await screen.findAllByText('extrato-setembro.ofx');

    await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar por nome do arquivo' }), 'setembro');

    await waitFor(() => expect(conciliacoesApi.listar).toHaveBeenLastCalledWith({ page: 1, pageSize: 20, search: 'setembro' }));
    // A lista continua na tela enquanto a busca carrega (sem voltar ao carregamento de página inteira).
    expect(screen.getAllByText('extrato-setembro.ofx').length).toBeGreaterThan(0);
  });

  it('abre o modal de nova conciliação com o envio bloqueado até escolher conta e arquivo', async () => {
    vi.mocked(conciliacoesApi.listar).mockResolvedValue({ items: [], totalCount: 0, page: 1, pageSize: 20 });
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: /Nova conciliação/ }));
    expect(await screen.findByRole('button', { name: 'Importar extrato' })).toBeDisabled();
    expect(conciliacoesApi.criar).not.toHaveBeenCalled();
  });
});
