import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SimuladorCompraPage } from './SimuladorCompraPage';
import { dashboardApi } from '../../services/http/dashboard-api';

vi.mock('../../services/http/dashboard-api', () => ({
  dashboardApi: {
    obterResumo: vi.fn(),
    obterResumoContasGerenciais: vi.fn(),
  },
}));

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SimuladorCompraPage />
    </QueryClientProvider>
  );
}

describe('SimuladorCompraPage', () => {
  beforeEach(() => {
    vi.mocked(dashboardApi.obterResumo).mockResolvedValue({ saldoAtual: 50000 } as never);
    vi.mocked(dashboardApi.obterResumoContasGerenciais).mockResolvedValue({ totalReceitas: 8000, totalDespesas: 5000 } as never);
  });

  it('"1.500,00" simula R$ 1.500,00, não R$ 1,50 (BUG-33)', async () => {
    renderPage();
    await screen.findByText('R$50.000,00');
    await userEvent.type(screen.getByLabelText('Valor da compra'), '1.500,00');
    await userEvent.tab();
    const aVista = (await screen.findByRole('heading', { name: 'À vista' })).closest('article')!;
    expect(aVista).toHaveTextContent('R$1.500,00');
    expect(aVista).toHaveTextContent('Recomendado');
  });

  it('não mostra a simulação enquanto saldo e receitas não carregaram (BUG-34)', async () => {
    vi.mocked(dashboardApi.obterResumo).mockReturnValue(new Promise(() => {}));
    renderPage();
    await userEvent.type(screen.getByLabelText('Valor da compra'), '5000');
    expect(screen.getByText('Carregando saldo e receitas para simular...')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'À vista' })).not.toBeInTheDocument();
    expect(screen.queryByText('Alertas')).not.toBeInTheDocument();
  });

  it('mostra erro com nova tentativa quando os dados falham', async () => {
    vi.mocked(dashboardApi.obterResumo).mockRejectedValue(new Error('falhou'));
    renderPage();
    expect(await screen.findByText('Não foi possível carregar saldo e receitas')).toBeInTheDocument();
    vi.mocked(dashboardApi.obterResumo).mockResolvedValue({ saldoAtual: 50000 } as never);
    await userEvent.click(screen.getByRole('button', { name: /Tentar novamente/ }));
    await screen.findByText('R$50.000,00');
  });
});
