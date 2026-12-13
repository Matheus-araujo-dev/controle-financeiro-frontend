import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouteErrorPage } from './RouteErrorPage';

const mockError = vi.fn();
vi.mock('react-router-dom', () => ({
  useRouteError: () => mockError(),
  isRouteErrorResponse: (e: unknown) =>
    typeof e === 'object' && e !== null && 'status' in e && 'statusText' in e,
}));

describe('RouteErrorPage', () => {
  const originalLocation = window.location;

  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: { ...originalLocation, reload: vi.fn(), href: '' },
    });
  });

  afterEach(() => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: originalLocation,
    });
  });

  it('mostra mensagem amigável; o detalhe técnico só aparece em desenvolvimento (UX-W-30)', () => {
    mockError.mockReturnValue(new Error('Boom qualquer'));
    render(<RouteErrorPage />);
    expect(screen.getByText('Algo deu errado')).toBeInTheDocument();
    expect(screen.getByText(/Ocorreu um erro inesperado ao carregar esta página/)).toBeInTheDocument();
    expect(screen.getByText('Boom qualquer').closest('details')).not.toBeNull();
  });

  it('em produção não exibe a mensagem técnica', () => {
    vi.stubEnv('DEV', false);
    mockError.mockReturnValue(new Error('Boom qualquer'));
    render(<RouteErrorPage />);
    expect(screen.queryByText('Boom qualquer')).not.toBeInTheDocument();
    vi.unstubAllEnvs();
  });

  it('trata erro de chunk (deploy novo) com mensagem dedicada', () => {
    mockError.mockReturnValue(new Error('Failed to fetch dynamically imported module: /assets/X.js'));
    render(<RouteErrorPage />);
    expect(screen.getByText(/nova versão do app foi publicada/i)).toBeInTheDocument();
  });

  it('trata resposta de rota 404', () => {
    mockError.mockReturnValue({ status: 404, statusText: 'Not Found' });
    render(<RouteErrorPage />);
    expect(screen.getByText('Página não encontrada.')).toBeInTheDocument();
  });

  it('recarrega ao clicar em "Recarregar página"', async () => {
    mockError.mockReturnValue(new Error('erro'));
    render(<RouteErrorPage />);
    await userEvent.click(screen.getByRole('button', { name: /Recarregar página/i }));
    expect(window.location.reload).toHaveBeenCalledOnce();
  });

  it('navega ao início ao clicar em "Ir para o início"', async () => {
    mockError.mockReturnValue(new Error('erro'));
    render(<RouteErrorPage />);
    await userEvent.click(screen.getByRole('button', { name: /Ir para o início/i }));
    expect(window.location.href).toBe('/dashboard');
  });
});
