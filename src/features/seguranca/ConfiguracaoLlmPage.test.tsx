import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ConfiguracaoLlmPage } from './ConfiguracaoLlmPage';
import type { ConfiguracaoLlm } from '../../types/llm';

const llmApiMock = vi.hoisted(() => ({
  obterConfiguracao: vi.fn(),
  salvarConfiguracao: vi.fn(),
  removerConfiguracao: vi.fn()
}));

vi.mock('../../services/http/llm-api', () => ({
  llmApi: llmApiMock
}));

const configuracaoBanco: ConfiguracaoLlm = {
  provider: 'Anthropic',
  baseUrl: null,
  fastModel: 'claude-haiku-4-5-20251001',
  reasoningModel: 'claude-sonnet-4-6',
  maxTokens: 1024,
  enabled: true,
  temChaveConfigurada: true,
  ultimos4DaChave: 'abcd',
  origemConfiguracao: 'banco',
  solicitacoesMusePendentes: 0,
  atualizadoEm: '2026-12-09T12:00:00Z',
  atualizadoPor: 'matheus'
};

const configuracaoAppsettings: ConfiguracaoLlm = {
  ...configuracaoBanco,
  temChaveConfigurada: false,
  ultimos4DaChave: null,
  origemConfiguracao: 'appsettings',
  atualizadoEm: null,
  atualizadoPor: null
};

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ConfiguracaoLlmPage />
    </QueryClientProvider>
  );
}

describe('ConfiguracaoLlmPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('carrega a configuracao vigente sem exibir a chave salva', async () => {
    llmApiMock.obterConfiguracao.mockResolvedValue(configuracaoBanco);

    renderPage();

    expect(await screen.findByText(/Define qual provedor de IA/)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
    expect(screen.getByText('salva neste espaço (prevalece sobre o padrão do servidor)')).toBeInTheDocument();
    expect(screen.getByText(/termina em ••••abcd/)).toBeInTheDocument();
    expect(screen.getByDisplayValue('claude-haiku-4-5-20251001')).toBeInTheDocument();
    expect(screen.getByDisplayValue('claude-sonnet-4-6')).toBeInTheDocument();
    expect(screen.getByDisplayValue('1024')).toBeInTheDocument();
    // A chave completa nunca aparece: só os últimos 4 dígitos.
    expect(screen.queryByText(/sk-ant/)).not.toBeInTheDocument();
  });

  it('indica a origem appsettings e nao oferece remocao quando nao ha configuracao salva', async () => {
    llmApiMock.obterConfiguracao.mockResolvedValue(configuracaoAppsettings);

    renderPage();

    expect(await screen.findByText(/padrão do servidor/)).toBeInTheDocument();
    expect(screen.getByText(/não configurada/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remover configuração' })).not.toBeInTheDocument();
  });

  it('mostra erro quando o carregamento falha', async () => {
    llmApiMock.obterConfiguracao.mockRejectedValue(
      new Error('Apenas administradores do workspace podem executar esta acao.')
    );

    renderPage();

    expect(await screen.findByText('Falha ao carregar configuração da LLM')).toBeInTheDocument();
  });

  it('mostra as solicitacoes Muse pendentes quando o provedor e Muse', async () => {
    llmApiMock.obterConfiguracao.mockResolvedValue({
      ...configuracaoBanco,
      provider: 'Muse',
      solicitacoesMusePendentes: 2
    });

    renderPage();

    expect(await screen.findByText(/2 solicitações aguardando/)).toBeInTheDocument();
  });

  it('valida os campos antes de salvar', async () => {
    const user = userEvent.setup();
    llmApiMock.obterConfiguracao.mockResolvedValue(configuracaoBanco);

    renderPage();
    await screen.findByDisplayValue('claude-haiku-4-5-20251001');

    await user.clear(screen.getByLabelText('Modelo rápido'));
    await user.click(screen.getByRole('button', { name: 'Salvar configuração' }));

    expect(await screen.findByText('Modelo rápido é obrigatório.')).toBeInTheDocument();
    expect(screen.queryByTestId('confirmar-salvar')).not.toBeInTheDocument();
    expect(llmApiMock.salvarConfiguracao).not.toHaveBeenCalled();
  });

  it('exige BaseUrl para o provedor OpenAI-compativel', async () => {
    const user = userEvent.setup();
    llmApiMock.obterConfiguracao.mockResolvedValue(configuracaoBanco);

    renderPage();
    await screen.findByDisplayValue('claude-haiku-4-5-20251001');

    await user.selectOptions(screen.getByLabelText('Provedor'), 'OpenAiCompatible');
    await user.click(screen.getByRole('button', { name: 'Salvar configuração' }));

    expect(await screen.findByText('BaseUrl é obrigatória para o provedor OpenAI-compatível.')).toBeInTheDocument();
    expect(llmApiMock.salvarConfiguracao).not.toHaveBeenCalled();
  });

  it('salva apos confirmacao e limpa a chave digitada', async () => {
    const user = userEvent.setup();
    const salva: ConfiguracaoLlm = {
      ...configuracaoBanco,
      temChaveConfigurada: true,
      ultimos4DaChave: 'wxyz'
    };
    // Primeira leitura devolve a configuração antiga; o refetch após salvar
    // devolve a configuração atualizada.
    llmApiMock.obterConfiguracao.mockResolvedValueOnce(configuracaoBanco).mockResolvedValue(salva);
    llmApiMock.salvarConfiguracao.mockResolvedValue(salva);

    renderPage();
    await screen.findByDisplayValue('claude-haiku-4-5-20251001');

    await user.type(screen.getByLabelText('Chave do provedor'), 'sk-ant-nova-chave-wxyz');
    await user.click(screen.getByRole('button', { name: 'Salvar configuração' }));

    expect(await screen.findByTestId('confirmar-salvar')).toBeInTheDocument();
    expect(llmApiMock.salvarConfiguracao).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Confirmar' }));

    await waitFor(() => {
      expect(llmApiMock.salvarConfiguracao).toHaveBeenCalledWith({
        provider: 'Anthropic',
        baseUrl: null,
        fastModel: 'claude-haiku-4-5-20251001',
        reasoningModel: 'claude-sonnet-4-6',
        maxTokens: 1024,
        enabled: true,
        chave: 'sk-ant-nova-chave-wxyz',
        limparChave: false
      });
    });
    // A chave digitada some do campo após salvar.
    expect(screen.getByLabelText('Chave do provedor')).toHaveValue('');
    expect(await screen.findByText(/termina em ••••wxyz/)).toBeInTheDocument();
  });

  it('remove a chave salva quando marcado e confirmado', async () => {
    const user = userEvent.setup();
    llmApiMock.obterConfiguracao.mockResolvedValue(configuracaoBanco);
    llmApiMock.salvarConfiguracao.mockResolvedValue({ ...configuracaoBanco, temChaveConfigurada: false, ultimos4DaChave: null });

    renderPage();
    await screen.findByDisplayValue('claude-haiku-4-5-20251001');

    await user.click(screen.getByLabelText('Remover a chave salva'));
    expect(screen.getByLabelText('Chave do provedor')).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Salvar configuração' }));
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));

    await waitFor(() => {
      expect(llmApiMock.salvarConfiguracao).toHaveBeenCalledWith(
        expect.objectContaining({ chave: null, limparChave: true })
      );
    });
  });

  it('remove a configuracao salva apos confirmacao', async () => {
    const user = userEvent.setup();
    llmApiMock.obterConfiguracao.mockResolvedValue(configuracaoBanco);
    llmApiMock.removerConfiguracao.mockResolvedValue(undefined);

    renderPage();
    await screen.findByDisplayValue('claude-haiku-4-5-20251001');

    await user.click(screen.getByRole('button', { name: 'Remover configuração' }));
    expect(await screen.findByTestId('confirmar-remover')).toBeInTheDocument();
    expect(llmApiMock.removerConfiguracao).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Confirmar remoção' }));

    await waitFor(() => {
      expect(llmApiMock.removerConfiguracao).toHaveBeenCalled();
    });
  });

  it('após remover, o formulário mostra a configuração padrão do servidor (BUG-31)', async () => {
    const user = userEvent.setup();
    const padraoServidor: ConfiguracaoLlm = {
      ...configuracaoAppsettings,
      provider: 'OpenAiCompatible',
      baseUrl: 'https://llm.exemplo.com/v1',
      fastModel: 'modelo-rapido-servidor',
      reasoningModel: 'modelo-raciocinio-servidor',
      maxTokens: 2048,
      enabled: false
    };
    // A recarga após remover demora (rede): o formulário não pode ficar com o dado antigo do cache.
    llmApiMock.obterConfiguracao
      .mockResolvedValueOnce(configuracaoBanco)
      .mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve(padraoServidor), 50)));
    llmApiMock.removerConfiguracao.mockResolvedValue(undefined);

    renderPage();
    await screen.findByDisplayValue('claude-haiku-4-5-20251001');

    await user.click(screen.getByRole('button', { name: 'Remover configuração' }));
    await user.click(screen.getByRole('button', { name: 'Confirmar remoção' }));

    expect(await screen.findByDisplayValue('modelo-rapido-servidor')).toBeInTheDocument();
    expect(screen.getByDisplayValue('modelo-raciocinio-servidor')).toBeInTheDocument();
    expect(screen.getByDisplayValue('2048')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('claude-haiku-4-5-20251001')).not.toBeInTheDocument();
  });
});
