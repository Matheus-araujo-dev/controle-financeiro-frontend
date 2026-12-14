import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { DashboardPrimeirosPassos } from './DashboardPrimeirosPassos';
import { cadastrosApi } from '../../../services/http/cadastros-api';
import { financeiroApi } from '../../../services/http/financeiro-api';

vi.mock('../../../services/http/cadastros-api', () => ({
  cadastrosApi: {
    contasBancarias: { listar: vi.fn() },
    contasGerenciais: { listar: vi.fn(), seedPlanoInicial: vi.fn() },
    formasPagamento: { listar: vi.fn() }
  }
}));
vi.mock('../../../services/http/financeiro-api', () => ({ financeiroApi: { contasPagar: { listar: vi.fn() } } }));
vi.mock('../../../store/notification-store', () => ({ notify: vi.fn() }));

const page = (n: number) => ({ items: Array.from({ length: n }, (_, i) => ({ id: String(i) })), page: 1, pageSize: 1, totalItems: n, totalPages: n });

function renderChecklist() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter><DashboardPrimeirosPassos /></MemoryRouter>
    </QueryClientProvider>
  );
}

describe('DashboardPrimeirosPassos (UX-W-18)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(cadastrosApi.contasBancarias.listar).mockResolvedValue(page(1) as never);
    vi.mocked(cadastrosApi.contasGerenciais.listar).mockResolvedValue(page(0) as never);
    vi.mocked(cadastrosApi.formasPagamento.listar).mockResolvedValue(page(0) as never);
    vi.mocked(financeiroApi.contasPagar.listar).mockResolvedValue(page(0) as never);
  });

  it('mostra o que falta num espaço novo e cria o plano de contas padrão', async () => {
    vi.mocked(cadastrosApi.contasGerenciais.seedPlanoInicial).mockResolvedValue({ contasCriadas: 12 });
    renderChecklist();
    expect(await screen.findByRole('heading', { name: 'Primeiros passos' })).toBeInTheDocument();
    expect(screen.getByText('1 de 4 concluídos')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Nova forma de pagamento' })).toHaveAttribute('href', '/formas-pagamento/novo');
    expect(screen.queryByRole('link', { name: 'Nova conta bancária' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Usar plano padrão' }));
    await waitFor(() => expect(cadastrosApi.contasGerenciais.seedPlanoInicial).toHaveBeenCalled());
  });

  it('some quando tudo já foi feito', async () => {
    vi.mocked(cadastrosApi.contasGerenciais.listar).mockResolvedValue(page(3) as never);
    vi.mocked(cadastrosApi.formasPagamento.listar).mockResolvedValue(page(2) as never);
    vi.mocked(financeiroApi.contasPagar.listar).mockResolvedValue(page(5) as never);
    const { container } = renderChecklist();
    await waitFor(() => expect(financeiroApi.contasPagar.listar).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(container).toBeEmptyDOMElement();
  });

  it('grava a marca de concluído e para de consultar nas próximas visitas (R2-FE-20)', async () => {
    const { useAuthStore } = await import('../../../store/auth-store');
    useAuthStore.setState({ currentUser: { userId: 'u-1', workspace: { id: 'w-1' } } as never });
    localStorage.clear();
    vi.mocked(cadastrosApi.contasGerenciais.listar).mockResolvedValue(page(3) as never);
    vi.mocked(cadastrosApi.formasPagamento.listar).mockResolvedValue(page(2) as never);
    vi.mocked(financeiroApi.contasPagar.listar).mockResolvedValue(page(5) as never);
    const primeira = renderChecklist();
    await waitFor(() => expect(localStorage.getItem('primeiros-passos:u-1:w-1:concluido')).toBe('1'));
    primeira.unmount();

    vi.clearAllMocks();
    const { container } = renderChecklist();
    await new Promise((r) => setTimeout(r, 20));
    expect(financeiroApi.contasPagar.listar).not.toHaveBeenCalled();
    expect(cadastrosApi.contasBancarias.listar).not.toHaveBeenCalled();
    expect(container).toBeEmptyDOMElement();
    useAuthStore.setState({ currentUser: null });
    localStorage.clear();
  });
});
