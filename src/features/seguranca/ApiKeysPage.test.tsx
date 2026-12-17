import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiKeysPage } from './ApiKeysPage';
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
  escopo: 'Legado',
  ativo: true,
  expiraEmUtc: '2027-03-08T00:00:00Z',
  ultimoUsoEmUtc: null,
  criadoEmUtc: '2026-12-08T00:00:00Z',
  usuarioId: null,
  usuarioNome: null
};

const chaveCriada: ApiKeyCriada = {
  id: 'k1',
  nome: 'Muse',
  keyPrefix: 'cfk_1234',
  key: 'cfk_1234567890abcdef',
  usuarioId: null,
  familiaId: 'f1',
  papel: 'Agente',
  escopo: 'Escrita',
  expiraEmUtc: '2027-03-08T00:00:00Z',
  criadoEmUtc: '2026-12-08T00:00:00Z'
};

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return {
    ...render(
      <QueryClientProvider client={client}>
        <ApiKeysPage />
      </QueryClientProvider>
    ),
    client
  };
}

describe('ApiKeysPage', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  beforeEach(() => {
    // Só o relógio: a validade da chave é conferida contra "hoje" (máx. 1 ano, SEG-24 do backend).
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-12T12:00:00Z') });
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

  it('mostra o escopo de cada chave e orienta a recriar a chave antiga (Legado)', async () => {
    apiKeysApiMock.listar.mockResolvedValue([chaveExistente, { ...chaveExistente, id: 'k2', nome: 'Painel', escopo: 'Leitura' }]);

    renderPage();

    expect(await screen.findByTestId('api-key-escopo-k1')).toHaveTextContent('Legado');
    expect(screen.getByTestId('api-key-escopo-k2')).toHaveTextContent('Leitura');
    expect(screen.getAllByText(/Chave antiga, criada antes dos escopos/)).toHaveLength(1);
  });

  it('cria a chave com o escopo escolhido', async () => {
    const user = userEvent.setup();
    apiKeysApiMock.listar.mockResolvedValue([]);
    apiKeysApiMock.criar.mockResolvedValue({ ...chaveCriada, escopo: 'Leitura' });

    renderPage();
    await screen.findByText('Nenhuma chave criada ainda');

    expect(screen.getByRole('radio', { name: /Escrita/ })).toBeChecked();
    await user.type(screen.getByLabelText('Nome'), 'Painel');
    await user.click(screen.getByRole('radio', { name: /Leitura/ }));
    await user.click(screen.getByRole('button', { name: 'Criar chave' }));
    expect(await screen.findByTestId('confirmar-criacao')).toHaveTextContent('escopo de leitura');
    await user.click(screen.getByRole('button', { name: 'Confirmar criação' }));

    expect(apiKeysApiMock.criar).toHaveBeenCalledWith({ nome: 'Painel', escopo: 'Leitura' });
    expect(await screen.findByTestId('api-key-escopo-k1')).toHaveTextContent('Leitura');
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

    expect(apiKeysApiMock.criar).toHaveBeenCalledWith({ nome: 'Muse', escopo: 'Escrita' });
    expect(await screen.findByTestId('chave-criada')).toBeInTheDocument();
    expect(screen.getByText('cfk_1234567890abcdef')).toBeInTheDocument();
  });

  it('mantém a chave criada visível quando a atualização da lista falha após a criação', async () => {
    const user = userEvent.setup();
    // A primeira listagem funciona; qualquer atualização posterior falha
    // (simula o 429 do rate limit logo após criar a chave).
    apiKeysApiMock.listar
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error('Limite de requisições excedido. Tente novamente em instantes.'));
    apiKeysApiMock.criar.mockResolvedValue(chaveCriada);

    const { client } = renderPage();
    await screen.findByText('Nenhuma chave criada ainda');

    await user.type(screen.getByLabelText('Nome'), 'Muse');
    await user.click(screen.getByRole('button', { name: 'Criar chave' }));
    await user.click(screen.getByRole('button', { name: 'Confirmar criação' }));

    expect(await screen.findByTestId('chave-criada')).toBeInTheDocument();
    expect(screen.getByText('cfk_1234567890abcdef')).toBeInTheDocument();
    // A criação não dispara refetch imediato da lista (evita o 429)...
    expect(apiKeysApiMock.listar).toHaveBeenCalledTimes(1);
    // ...mas a chave nova já aparece na lista, a partir do cache otimista.
    expect(screen.getByTestId('api-key-k1')).toBeInTheDocument();

    // Uma atualização posterior da lista falha enquanto a chave criada ainda
    // está na tela.
    await act(async () => {
      await client.invalidateQueries({ queryKey: ['api-keys'] });
    });

    // A caixa com a chave completa continua visível...
    expect(screen.getByTestId('chave-criada')).toBeInTheDocument();
    expect(screen.getByText('cfk_1234567890abcdef')).toBeInTheDocument();
    // ...e o erro da lista aparece inline, sem substituir a página inteira.
    expect(await screen.findByTestId('erro-lista-chaves')).toBeInTheDocument();
    expect(screen.queryByText('Falha ao carregar chaves de API')).not.toBeInTheDocument();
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
    fireEvent.change(screen.getByLabelText(/Expiração/), { target: { value: '07/01/2027' } });
    expect(screen.getByText(/A chave expira em 07\/01\/2027\./)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Criar chave' }));
    await user.click(screen.getByRole('button', { name: 'Confirmar criação' }));

    await waitFor(() => {
      expect(apiKeysApiMock.criar).toHaveBeenCalledWith({
        nome: 'Temporaria',
        escopo: 'Escrita',
        // R2-FE-54: fim do dia 07/01 em Brasília, não meia-noite UTC (21h do dia 06).
        expiraEmUtc: '2027-01-08T02:59:59.000Z'
      });
    });
    expect(await screen.findByTestId('chave-criada')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Copiar chave' }));
    expect(writeText).toHaveBeenCalledWith('cfk_1234567890abcdef');

    await user.click(screen.getByRole('button', { name: 'Ocultar chave' }));
    expect(screen.queryByTestId('chave-criada')).not.toBeInTheDocument();
    expect(screen.queryByText('cfk_1234567890abcdef')).not.toBeInTheDocument();
  });

  it('limita a expiração a uma data futura de até 1 ano e explica o limite', async () => {
    const user = userEvent.setup();
    apiKeysApiMock.listar.mockResolvedValue([]);
    renderPage();
    await screen.findByText('Nenhuma chave criada ainda');

    const campo = screen.getByLabelText(/Expiração/);
    await user.click(campo);
    expect(screen.getByRole('button', { name: '2026-12-12' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '2026-12-13' })).toBeEnabled();
    await user.keyboard('{Escape}');
    expect(screen.getByText(/no máximo 1 ano/)).toBeInTheDocument();

    // Data digitada além do limite não é aceita pelo campo (R2-FE-49): a expiração segue vazia.
    fireEvent.change(campo, { target: { value: '10/01/2028' } });
    fireEvent.blur(campo);
    expect(campo).toHaveValue('');
    expect(screen.queryByText(/A chave expira em/)).not.toBeInTheDocument();
    expect(apiKeysApiMock.criar).not.toHaveBeenCalled();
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
