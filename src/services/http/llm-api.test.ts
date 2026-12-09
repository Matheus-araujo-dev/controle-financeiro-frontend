import { llmApi } from './llm-api';
import { apiClient } from './api-client';
import type { ConfiguracaoLlm, SalvarConfiguracaoLlmPayload } from '../../types/llm';

vi.mock('./api-client', () => ({
  apiClient: {
    delete: vi.fn(),
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn()
  }
}));

const configuracao: ConfiguracaoLlm = {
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

describe('llmApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('obtem, salva e remove a configuracao nos endpoints esperados', async () => {
    const payload: SalvarConfiguracaoLlmPayload = {
      provider: 'OpenAiCompatible',
      baseUrl: 'https://api.openai.com/v1',
      fastModel: 'gpt-5-mini',
      reasoningModel: 'gpt-5',
      maxTokens: 2048,
      enabled: true,
      chave: 'sk-nova-chave',
      limparChave: false
    };

    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: configuracao } as never);
    vi.mocked(apiClient.put).mockResolvedValueOnce({ data: { ...configuracao, provider: 'OpenAiCompatible' } } as never);
    vi.mocked(apiClient.delete).mockResolvedValueOnce(undefined as never);

    await expect(llmApi.obterConfiguracao()).resolves.toMatchObject({ provider: 'Anthropic' });
    await expect(llmApi.salvarConfiguracao(payload)).resolves.toMatchObject({ provider: 'OpenAiCompatible' });
    await expect(llmApi.removerConfiguracao()).resolves.toBeUndefined();

    expect(apiClient.get).toHaveBeenCalledWith('/llm/configuracao');
    expect(apiClient.put).toHaveBeenCalledWith('/llm/configuracao', payload);
    expect(apiClient.delete).toHaveBeenCalledWith('/llm/configuracao');
  });

  it('salva sem chave para manter a anterior e com limparChave para remove-la', async () => {
    const manter: SalvarConfiguracaoLlmPayload = {
      provider: 'Anthropic',
      baseUrl: null,
      fastModel: 'claude-haiku-4-5-20251001',
      reasoningModel: 'claude-sonnet-4-6',
      maxTokens: 1024,
      enabled: true,
      chave: null,
      limparChave: false
    };
    const limpar: SalvarConfiguracaoLlmPayload = { ...manter, limparChave: true };

    vi.mocked(apiClient.put).mockResolvedValue({ data: configuracao } as never);

    await llmApi.salvarConfiguracao(manter);
    await llmApi.salvarConfiguracao(limpar);

    expect(apiClient.put).toHaveBeenNthCalledWith(1, '/llm/configuracao', manter);
    expect(apiClient.put).toHaveBeenNthCalledWith(2, '/llm/configuracao', limpar);
  });
});
