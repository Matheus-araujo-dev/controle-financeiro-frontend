import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiKeysPage } from './ApiKeysPage';
import { apiKeysApi } from '../../services/http/api-keys-api';
import type { ApiKey, ApiKeyCriada } from '../../types/api-keys';

const apiKeysApiMock = vi.hoisted(() => ({
  criar: vi.fn(),
  listar: vi.fn(),
  revogar: vi.fn()
}));

vi.mock('../../services/http/api-keys-api', () => ({
  apiKeysApi: apiKeysApiMock
}));

const chaveExistente: ApiKey = {
  id: 'k1',
  nome: 'Muse',
  keyPrefix: 'cfk_1234',
  familiaId: 'f1',
  papel: 'Agente',
  ativo: true,
  expiraEmUtc: '2027-03-08T00:00:00Z',
  ultimoUsoEmUtc: null,
  criadoEmUtc: '2026-12-08T00:00:00Z'
};

const chaveCriada: ApiKeyCriada = {
  id: 'k1',
  nome: 'Muse',
  keyPrefix: 'cfk_1234',
  key: 'cfk_1234567890abcdef',
  familiaId: 'f1',
  papel: 'Agente',
  expiraEmUtc: '2027-03-08T00:00:00Z',
  criadoEmUtc: '2026-12-08T00:00:00Z'
};

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ApiKeysPage />
    </QueryClientProvider>
  );
}

describe('ApiKeysPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true
    });
  });

  it('lista as chaves existentes', async () => {
    apiKeysApiMock.listar.mockResolvedValue([chaveExistente]);

    renderPage();

    expect(await screen.findByText('Muse')).toBeInTheDocument();
    expect(screen.getByText(/cfk_1234/)).toBeInTheDocument();
    expect(screen.getByText('Ativa')).toBeInTheDocument();
    expect(screen.getByText(/08\/03\/2027/)).toBeInTheDocument();
  });

  it('mostra estado vazio quando nao ha chaves', async () => {
    apiKeysApiMock.listar.mockResolvedValue([]);

    renderPage();

    expect(await screen.findByText('Nenhuma chave criada ainda')).toBeInTheDocument();
  });

  it('mostra erro quando a listagem falha', async () => {
    apiKeysApiMock.listar.mockRejectedValue(new Error('Apenas administradores do workspace podem executar esta acao.'));

    renderPage();

    expect(await screen.findByText('Falha ao carregar chaves de API')).toBeInTheDocument();
  });

  it('cria a chave apos confirmacao e a exibe uma unica vez', async () => {
    const user = userEvent.setup();
    apiKeysApiMock.listar.mockResolvedValue([]);
    apiKeysApiMock.criar.mockResolvedValue(chaveCriada);

    renderPage();
    await screen.findByText('Nenhuma chave criada ainda');

    await user.type(screen.getByLabelText('Nome'), 'Muse');
    await user.click(screen.getByRole('button', { name: 'Criar chave' }));

    expect(await screen.findByTestId('confirmar-criacao')).toBeInTheDocument();
    expect(apiKeysApiMock.criar).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Confirmar criação' }));

    expect(apiKeysApiMock.criar).toHaveBeenCalledWith({ nome: 'Muse' });
    expect(await screen.findByTestId('chave-criada')).toBeInTheDocument();
    expect(screen.getByText('cfk_1234567890abcdef')).toBeInTheDocument();
  });

  it('envia a expiracao informada e oculta a chave ao pedir', async () => {
    const user = userEvent.setup();
    // userEvent.setup() restaura o clipboard nativo do jsdom, descartando o
    // mock do beforeEach; reaplica o mock depois do setup.
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true
    });
    apiKeysApiMock.listar.mockResolvedValue([]);
    apiKeysApiMock.criar.mockResolvedValue(chaveCriada);

    renderPage();
    await screen.findByText('Nenhuma chave criada ainda');

    await user.type(screen.getByLabelText('Nome'), 'Temporaria');
    fireEvent.change(screen.getByLabelText(/Expiração/), { target: { value: '2027-01-07' } });
    await user.click(screen.getByRole('button', { name: 'Criar chave' }));
    await user.click(screen.getByRole('button', { name: 'Confirmar criação' }));

    await waitFor(() => {
      expect(apiKeysApiMock.criar).toHaveBeenCalledWith({
        nome: 'Temporaria',
        expiraEmUtc: '2027-01-07T00:00:00.000Z'
      });
    });
    expect(await screen.findByTestId('chave-criada')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Copiar chave' }));
    expect(writeText).toHaveBeenCalledWith('cfk_1234567890abcdef');

    await user.click(screen.getByRole('button', { name: 'Ocultar chave' }));
    expect(screen.queryByTestId('chave-criada')).not.toBeInTheDocument();
    expect(screen.queryByText('cfk_1234567890abcdef')).not.toBeInTheDocument();
  });

  it('revoga a chave apos confirmacao', async () => {
    const user = userEvent.setup();
    apiKeysApiMock.listar.mockResolvedValue([chaveExistente]);
    apiKeysApiMock.revogar.mockResolvedValue(undefined);

    renderPage();
    await screen.findByText('Muse');

    await user.click(screen.getByRole('button', { name: 'Revogar' }));
    expect(await screen.findByTestId('confirmar-revogacao')).toBeInTheDocument();
    expect(apiKeysApiMock.revogar).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Confirmar revogação' }));

    await waitFor(() => {
      expect(apiKeysApiMock.revogar).toHaveBeenCalledWith('k1');
    });
  });
});
