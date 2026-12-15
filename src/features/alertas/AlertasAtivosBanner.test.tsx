import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AlertasAtivosBanner } from './AlertasAtivosBanner';
import { alertasApi } from '../../services/http/alertas-api';
import type { AlertaAtivo } from '../../types/alertas';

vi.mock('../../services/http/alertas-api', () => ({
  alertasApi: { ativos: { listar: vi.fn(), dispensar: vi.fn() } }
}));

const alerta = (chave: string, extra: Partial<AlertaAtivo> = {}): AlertaAtivo => ({
  tipo: 'ContaPagarVencendo', chave, titulo: `Conta ${chave} vence hoje`, mensagem: 'Luz — R$ 10,00',
  data: '2026-12-15', valor: 10, severidade: 'critica', link: `/contas-pagar/${chave}`, ...extra
});

function renderBanner() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter><AlertasAtivosBanner /></MemoryRouter>
    </QueryClientProvider>
  );
}

describe('AlertasAtivosBanner', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lista os avisos com link e dispensa um', async () => {
    vi.mocked(alertasApi.ativos.listar).mockResolvedValue([alerta('a'), alerta('b', { severidade: 'info', link: null })]);
    vi.mocked(alertasApi.ativos.dispensar).mockResolvedValue();
    renderBanner();

    expect(await screen.findByRole('link', { name: 'Conta a vence hoje' })).toHaveAttribute('href', '/contas-pagar/a');
    expect(screen.getByText('Conta b vence hoje')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Dispensar aviso: Conta a vence hoje' }));
    await waitFor(() => expect(screen.queryByText('Conta a vence hoje')).not.toBeInTheDocument());
    expect(alertasApi.ativos.dispensar).toHaveBeenCalledWith('ContaPagarVencendo', 'a');
  });

  it('mostra quantos avisos ficaram de fora', async () => {
    vi.mocked(alertasApi.ativos.listar).mockResolvedValue(['1', '2', '3', '4', '5', '6', '7'].map(c => alerta(c, { severidade: 'atencao' })));
    renderBanner();
    expect(await screen.findByText(/E mais 2 aviso/)).toBeInTheDocument();
  });

  it('sem avisos não renderiza nada', async () => {
    vi.mocked(alertasApi.ativos.listar).mockResolvedValue([]);
    const { container } = renderBanner();
    await waitFor(() => expect(alertasApi.ativos.listar).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it('erros de carga e de dispensa aparecem na tela', async () => {
    vi.mocked(alertasApi.ativos.listar).mockResolvedValueOnce([alerta('a')]);
    vi.mocked(alertasApi.ativos.dispensar).mockRejectedValue(new Error('x'));
    renderBanner();
    await userEvent.click(await screen.findByRole('button', { name: /Dispensar aviso/ }));
    expect(await screen.findByText(/Não foi possível dispensar o aviso/)).toBeInTheDocument();
  });

  it('falha ao carregar mostra erro com nova tentativa', async () => {
    vi.mocked(alertasApi.ativos.listar).mockRejectedValue(new Error('x'));
    renderBanner();
    expect(await screen.findByText(/Não foi possível carregar os avisos/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
  });
});
