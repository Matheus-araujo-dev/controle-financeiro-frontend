import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import { DashboardAiInsights } from './DashboardAiInsights';
import { todayIso } from '../../../shared/date';

const MES_ATUAL = todayIso().slice(0, 7);

const agenteApiMock = vi.hoisted(() => ({
  obterInsights: vi.fn()
}));

vi.mock('../../../services/http/agente-api', () => ({
  agenteApi: agenteApiMock
}));

function renderComponent(mesReferencia = MES_ATUAL) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <DashboardAiInsights mesReferencia={mesReferencia} />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

function makeInsight(overrides: Partial<{ tipo: string; mensagem: string; valor: string | null }> = {}) {
  return {
    tipo: 'INFO',
    mensagem: 'Informação de teste',
    valor: null,
    ...overrides
  };
}

describe('DashboardAiInsights', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('só pede a análise de outro mês quando o usuário solicita (PERF-04)', async () => {
    agenteApiMock.obterInsights.mockResolvedValue({ insights: [] });
    renderComponent('2020-01');
    expect(agenteApiMock.obterInsights).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Gerar análise deste mês' }));
    expect(await screen.findByText('Sem alertas para este período.')).toBeInTheDocument();
    expect(agenteApiMock.obterInsights).toHaveBeenCalledWith('2020-01');
  });

  it('carrega sozinha a análise do mês atual', async () => {
    agenteApiMock.obterInsights.mockResolvedValue({ insights: [] });
    renderComponent();
    expect(await screen.findByText('Sem alertas para este período.')).toBeInTheDocument();
    expect(agenteApiMock.obterInsights).toHaveBeenCalledWith(MES_ATUAL);
    expect(screen.queryByRole('button', { name: 'Gerar análise deste mês' })).not.toBeInTheDocument();
  });

  it('shows loading skeleton when pending', () => {
    agenteApiMock.obterInsights.mockReturnValue(new Promise(() => {}));
    const { container } = renderComponent();
    const skeletons = container.querySelectorAll('.animate-pulse');
    expect(skeletons.length).toBe(4);
  });

  it('shows error state when API fails', async () => {
    agenteApiMock.obterInsights.mockRejectedValue(new Error('API error'));
    renderComponent();
    expect(await screen.findByText('Análise indisponível no momento.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Use o chat do agente' })).toHaveAttribute('href', '/agente/chat');
  });

  it('shows empty state when no insights', async () => {
    agenteApiMock.obterInsights.mockResolvedValue({ insights: [] });
    renderComponent();
    expect(await screen.findByText('Sem alertas para este período.')).toBeInTheDocument();
  });

  it('renders ALERTA insight with error color', async () => {
    agenteApiMock.obterInsights.mockResolvedValue({
      insights: [makeInsight({ tipo: 'ALERTA', mensagem: 'Saldo crítico!' })]
    });
    const { container } = renderComponent();
    await screen.findByText('Saldo crítico!');
    expect(container.querySelector('.bg-error\\/10')).toBeInTheDocument();
    expect(screen.getByText('ALERTA')).toBeInTheDocument();
  });

  it('renders POSITIVO insight with primary color', async () => {
    agenteApiMock.obterInsights.mockResolvedValue({
      insights: [makeInsight({ tipo: 'POSITIVO', mensagem: 'Boa performance!' })]
    });
    const { container } = renderComponent();
    await screen.findByText('Boa performance!');
    expect(container.querySelector('.bg-primary\\/10')).toBeInTheDocument();
    expect(screen.getByText('POSITIVO')).toBeInTheDocument();
  });

  it('renders DICA insight with tertiary color', async () => {
    agenteApiMock.obterInsights.mockResolvedValue({
      insights: [makeInsight({ tipo: 'DICA', mensagem: 'Dica de economia' })]
    });
    const { container } = renderComponent();
    await screen.findByText('Dica de economia');
    expect(container.querySelector('.bg-tertiary\\/10')).toBeInTheDocument();
    expect(screen.getByText('DICA')).toBeInTheDocument();
  });

  it('renders INFO insight with neutral color', async () => {
    agenteApiMock.obterInsights.mockResolvedValue({
      insights: [makeInsight({ tipo: 'INFO', mensagem: 'Informação geral' })]
    });
    const { container } = renderComponent();
    await screen.findByText('Informação geral');
    expect(container.querySelector('.bg-surface-container')).toBeInTheDocument();
  });

  it('shows valor when provided', async () => {
    agenteApiMock.obterInsights.mockResolvedValue({
      insights: [makeInsight({ mensagem: 'Teste', valor: 'R$ 1.500,00' })]
    });
    renderComponent();
    expect(await screen.findByText('R$ 1.500,00')).toBeInTheDocument();
  });

  it('does not show valor element when valor is null', async () => {
    agenteApiMock.obterInsights.mockResolvedValue({
      insights: [makeInsight({ mensagem: 'Sem valor', valor: null })]
    });
    renderComponent();
    await screen.findByText('Sem valor');
    expect(screen.queryByText('R$')).not.toBeInTheDocument();
  });

  it('uses INFO config for unknown tipo', async () => {
    agenteApiMock.obterInsights.mockResolvedValue({
      insights: [makeInsight({ tipo: 'UNKNOWN_TYPE', mensagem: 'Tipo desconhecido' })]
    });
    const { container } = renderComponent();
    await screen.findByText('Tipo desconhecido');
    expect(container.querySelector('.bg-surface-container')).toBeInTheDocument();
  });

  it('renders multiple insights', async () => {
    agenteApiMock.obterInsights.mockResolvedValue({
      insights: [
        makeInsight({ tipo: 'ALERTA', mensagem: 'Alerta 1' }),
        makeInsight({ tipo: 'POSITIVO', mensagem: 'Positivo 1' }),
        makeInsight({ tipo: 'DICA', mensagem: 'Dica 1' })
      ]
    });
    renderComponent();
    expect(await screen.findByText('Alerta 1')).toBeInTheDocument();
    expect(screen.getByText('Positivo 1')).toBeInTheDocument();
    expect(screen.getByText('Dica 1')).toBeInTheDocument();
  });

  it('renders "Perguntar ao agente" link', async () => {
    agenteApiMock.obterInsights.mockResolvedValue({ insights: [] });
    renderComponent();
    await screen.findByText('Sem alertas para este período.');
    expect(screen.getByRole('link', { name: 'Perguntar ao agente →' })).toHaveAttribute('href', '/agente/chat');
  });
});

describe('DashboardAiInsights — só pede a análise quando aparece na tela (R2-FE-09)', () => {
  let notificar: ((entries: Array<{ isIntersecting: boolean }>) => void) | undefined;

  beforeEach(() => {
    vi.clearAllMocks();
    notificar = undefined;
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: (entries: Array<{ isIntersecting: boolean }>) => void) { notificar = callback; }
      observe() {}
      disconnect() {}
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('não chama a IA enquanto o cartão está fora da tela ou recolhido', async () => {
    agenteApiMock.obterInsights.mockResolvedValue({ insights: [] });
    renderComponent();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(agenteApiMock.obterInsights).not.toHaveBeenCalled();

    const { act } = await import('@testing-library/react');
    act(() => notificar?.([{ isIntersecting: true }]));
    expect(await screen.findByText('Sem alertas para este período.')).toBeInTheDocument();
    expect(agenteApiMock.obterInsights).toHaveBeenCalledTimes(1);
  });
});
