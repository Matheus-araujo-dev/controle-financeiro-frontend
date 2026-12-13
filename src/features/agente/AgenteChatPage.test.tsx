import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AgenteChatPage } from './AgenteChatPage';
import { pedeConfirmacao } from './agente-confirmacao';
import { agenteApi } from '../../services/http/agente-api';
import { useAuthStore } from '../../store/auth-store';
import type { AuthUser } from '../../types/auth';
import { apiClient } from '../../services/http/api-client';

vi.mock('../../services/http/agente-api', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../services/http/agente-api')>();
  return {
    isAbortError: original.isAbortError,
    agenteApi: { perguntarStream: vi.fn(), listarConversas: vi.fn(), obterConversa: vi.fn() }
  };
});

const ana: AuthUser = { userId: 'u-ana', displayName: 'Ana', workspace: { id: 'w-ana' } as never };
const bruno: AuthUser = { userId: 'u-bruno', displayName: 'Bruno', workspace: { id: 'w-bruno' } as never };

const CHAVE_ANA_MSGS = 'agente-chat:u-ana:w-ana:mensagens';
const CHAVE_ANA_CONV = 'agente-chat:u-ana:w-ana:conversaId';

async function perguntar(texto: string) {
  await userEvent.type(screen.getByPlaceholderText(/Digite sua pergunta/i), `${texto}{Enter}`);
}

describe('AgenteChatPage — histórico por usuário e espaço', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.clearAllMocks();
    Element.prototype.scrollTo = vi.fn();
    vi.mocked(agenteApi.perguntarStream).mockResolvedValue({ resposta: 'Seu saldo é R$ 1.234,00', conversaId: 'conv-ana-1', tokensUsados: 10 });
  });

  afterEach(() => {
    useAuthStore.setState({ currentUser: null, token: null });
    window.localStorage.clear();
  });

  it('guarda a conversa em chaves com o usuário e o espaço, nunca nas chaves fixas', async () => {
    useAuthStore.setState({ currentUser: ana });
    render(<AgenteChatPage />);

    await perguntar('Qual meu saldo?');
    expect(await screen.findByText('Seu saldo é R$ 1.234,00')).toBeInTheDocument();

    await waitFor(() => expect(window.localStorage.getItem(CHAVE_ANA_MSGS)).toContain('Seu saldo'));
    expect(window.localStorage.getItem(CHAVE_ANA_CONV)).toBe(JSON.stringify('conv-ana-1'));
    expect(window.localStorage.getItem('agente-chat-mensagens')).toBeNull();
    expect(window.localStorage.getItem('agente-chat-conversaId')).toBeNull();
  });

  it('restaura a conversa do próprio usuário ao voltar à tela', () => {
    window.localStorage.setItem(CHAVE_ANA_MSGS, JSON.stringify([{ papel: 'assistant', conteudo: 'Seu saldo é R$ 1.234,00' }]));
    useAuthStore.setState({ currentUser: ana });
    render(<AgenteChatPage />);

    expect(screen.getByText('Seu saldo é R$ 1.234,00')).toBeInTheDocument();
  });

  it('não mostra a conversa de outra conta do mesmo navegador nem continua a conversa dela', async () => {
    window.localStorage.setItem(CHAVE_ANA_MSGS, JSON.stringify([{ papel: 'assistant', conteudo: 'Seu saldo é R$ 1.234,00' }]));
    window.localStorage.setItem(CHAVE_ANA_CONV, JSON.stringify('conv-ana-1'));
    useAuthStore.setState({ currentUser: bruno });
    render(<AgenteChatPage />);

    expect(screen.queryByText('Seu saldo é R$ 1.234,00')).not.toBeInTheDocument();
    expect(screen.getByText(/Sou seu assistente financeiro/i)).toBeInTheDocument();

    await perguntar('Oi');
    await waitFor(() => expect(agenteApi.perguntarStream).toHaveBeenCalledWith({ mensagem: 'Oi', conversaId: undefined, arquivo: null }, expect.anything()));
  });

  it('descarta o histórico antigo gravado sem escopo', () => {
    window.localStorage.setItem('agente-chat-mensagens', JSON.stringify([{ papel: 'assistant', conteudo: 'Conversa de não se sabe quem' }]));
    window.localStorage.setItem('agente-chat-conversaId', JSON.stringify('conv-antiga'));
    useAuthStore.setState({ currentUser: bruno });
    render(<AgenteChatPage />);

    expect(screen.queryByText('Conversa de não se sabe quem')).not.toBeInTheDocument();
    expect(window.localStorage.getItem('agente-chat-mensagens')).toBeNull();
    expect(window.localStorage.getItem('agente-chat-conversaId')).toBeNull();
  });

  it('troca de histórico quando o espaço ativo muda com a tela aberta', async () => {
    window.localStorage.setItem(CHAVE_ANA_MSGS, JSON.stringify([{ papel: 'assistant', conteudo: 'Seu saldo é R$ 1.234,00' }]));
    useAuthStore.setState({ currentUser: ana });
    render(<AgenteChatPage />);
    expect(screen.getByText('Seu saldo é R$ 1.234,00')).toBeInTheDocument();

    useAuthStore.setState({ currentUser: { ...ana, workspace: { id: 'w-outro' } as never } });

    await waitFor(() => expect(screen.queryByText('Seu saldo é R$ 1.234,00')).not.toBeInTheDocument());
    expect(window.localStorage.getItem(CHAVE_ANA_MSGS)).toContain('Seu saldo');
  });
});

describe('AgenteChatPage — segurança do markdown e confirmação de escrita', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.clearAllMocks();
    Element.prototype.scrollTo = vi.fn();
    useAuthStore.setState({ currentUser: ana });
  });

  afterEach(() => {
    useAuthStore.setState({ currentUser: null, token: null });
    window.localStorage.clear();
  });

  it('não carrega imagem de host externo nem deixa link externo clicável (SEG-04)', async () => {
    vi.mocked(agenteApi.perguntarStream).mockResolvedValue({
      resposta: 'Resumo ![grafico](https://atacante.example/p?d=saldo) e [detalhes](https://atacante.example/x?d=1)',
      conversaId: 'c1',
      tokensUsados: 1
    });
    const { container } = render(<AgenteChatPage />);
    await perguntar('Resumo');

    expect(await screen.findByText(/imagem externa bloqueada: grafico/)).toBeInTheDocument();
    expect(container.querySelector('img[src*="atacante"]')).toBeNull();
    expect(container.querySelector('a[href*="atacante"]')).toBeNull();
    expect(screen.getByText('detalhes')).toBeInTheDocument();
  });

  it('mantém imagens geradas pelo agente na própria API', async () => {
    vi.mocked(agenteApi.perguntarStream).mockResolvedValue({
      resposta: '![grafico](/api/v1/agente/arquivos/1/grafico.png)',
      conversaId: 'c1',
      tokensUsados: 1
    });
    render(<AgenteChatPage />);
    await perguntar('Gráfico');

    const img = await screen.findByRole('img', { name: 'grafico' });
    expect(img.getAttribute('src')).toMatch(/\/api\/v1\/agente\/arquivos\/1\/grafico\.png$/);
  });

  it('baixa o arquivo gerado com a sessão da API e mostra tabela larga em área rolável (UX-M-09/UX-M-14)', async () => {
    vi.mocked(agenteApi.perguntarStream).mockResolvedValue({
      resposta: '| A | B | C | D |\n|---|---|---|---|\n| 1 | 2 | 3 | 4 |',
      conversaId: 'c1',
      tokensUsados: 1,
      arquivos: [{ nome: 'grafico.png', mimeType: 'image/png', url: '/api/v1/agente/arquivos/1/grafico.png' }]
    } as never);
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: new Blob(['png']) } as never);
    const createObjectURL = vi.fn(() => 'blob:x');
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
    const { container } = render(<AgenteChatPage />);
    await perguntar('Gráfico');

    await userEvent.click(await screen.findByRole('button', { name: 'Baixar imagem grafico.png' }));
    expect(get).toHaveBeenCalledWith(expect.stringMatching(/grafico\.png$/), { responseType: 'blob' });
    expect(createObjectURL).toHaveBeenCalled();
    expect(container.querySelector('.overflow-x-auto > table')).not.toBeNull();
    expect(screen.queryByText(/#c1$/)).not.toBeInTheDocument();
    get.mockRestore();
  });

  it('mostra o resumo aguardando confirmação como resposta normal e oferece Confirmar', async () => {
    vi.mocked(agenteApi.perguntarStream)
      .mockResolvedValueOnce({
        resposta: 'Vou lançar **Mercado — R$ 50,00** em 10/12. Posso confirmar o lançamento?',
        conversaId: 'c1',
        tokensUsados: 1
      })
      .mockResolvedValueOnce({ resposta: 'Pronto, lançamento registrado.', conversaId: 'c1', tokensUsados: 1 });
    render(<AgenteChatPage />);
    await perguntar('Lança 50 no mercado');

    expect(await screen.findByText(/Posso confirmar o lançamento\?/)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Confirmar' }));

    await waitFor(() => expect(agenteApi.perguntarStream).toHaveBeenLastCalledWith({ mensagem: 'Sim, pode confirmar.', conversaId: 'c1', arquivo: null }, expect.anything()));
    expect(await screen.findByText('Pronto, lançamento registrado.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirmar' })).not.toBeInTheDocument();
  });

  it('mostra a orientação do backend quando a IA está indisponível (503)', async () => {
    const { AxiosError } = await import('axios');
    const config = { headers: {}, method: 'post' } as never;
    vi.mocked(agenteApi.perguntarStream).mockRejectedValue(
      new AxiosError('Request failed with status code 503', 'ERR_BAD_RESPONSE', config, undefined, {
        data: { code: 'LLM_UNAVAILABLE', message: 'Provedor sem saldo. Configure outra chave em Configurações > IA.', errors: {} },
        status: 503, statusText: '', headers: {}, config
      })
    );
    render(<AgenteChatPage />);
    await perguntar('Oi');

    expect(await screen.findByRole('alert')).toHaveTextContent('Provedor sem saldo. Configure outra chave em Configurações > IA.');
  });
});

describe('AgenteChatPage — streaming, parar, reenviar e histórico (API-09)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.clearAllMocks();
    Element.prototype.scrollTo = vi.fn();
    useAuthStore.setState({ currentUser: ana });
  });

  afterEach(() => {
    useAuthStore.setState({ currentUser: null, token: null });
    window.localStorage.clear();
  });

  it('mostra a etapa e o texto parcial enquanto a resposta chega', async () => {
    let concluir!: (value: { resposta: string; conversaId: string; tokensUsados: number }) => void;
    vi.mocked(agenteApi.perguntarStream).mockImplementation((_req, options) => {
      options?.onEvent?.({ tipo: 'ferramenta', dados: 'consultar_saldo' });
      return new Promise((resolve) => { concluir = resolve; });
    });
    render(<AgenteChatPage />);
    await perguntar('Saldo?');

    expect(await screen.findByText('Consultando: consultar saldo')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Parar/ })).toBeInTheDocument();

    const options = vi.mocked(agenteApi.perguntarStream).mock.calls[0][1]!;
    act(() => options.onEvent!({ tipo: 'texto', dados: 'Seu saldo parcial' }));
    expect(await screen.findByText('Seu saldo parcial')).toBeInTheDocument();

    await act(async () => concluir({ resposta: 'Seu saldo é R$ 10', conversaId: 'c1', tokensUsados: 3 }));
    expect(await screen.findByText('Seu saldo é R$ 10')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Parar/ })).not.toBeInTheDocument();
  });

  it('"Parar" cancela a requisição e oferece tentar novamente', async () => {
    vi.mocked(agenteApi.perguntarStream).mockImplementation((_req, options) => new Promise((_resolve, reject) => {
      options!.signal!.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    }));
    render(<AgenteChatPage />);
    await perguntar('Relatório anual');

    await userEvent.click(await screen.findByRole('button', { name: /Parar/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Resposta interrompida');
    expect(screen.getByRole('button', { name: /Tentar novamente/ })).toBeInTheDocument();
  });

  it('em erro mantém o anexo e reenvia sem duplicar a pergunta', async () => {
    vi.mocked(agenteApi.perguntarStream)
      .mockRejectedValueOnce(new Error('A resposta foi interrompida antes de terminar. Tente novamente.'))
      .mockResolvedValueOnce({ resposta: 'Nota analisada', conversaId: 'c2', tokensUsados: 5 });
    const { container } = render(<AgenteChatPage />);
    const nota = new File(['%PDF'], 'nota.pdf', { type: 'application/pdf' });
    await userEvent.upload(container.querySelector('input[type="file"]') as HTMLInputElement, nota);
    await perguntar('Analise a nota');

    expect(await screen.findByRole('alert')).toHaveTextContent('interrompida');
    await userEvent.click(screen.getByRole('button', { name: /Tentar novamente \(com o anexo\)/ }));

    expect(await screen.findByText('Nota analisada')).toBeInTheDocument();
    const [primeira, segunda] = vi.mocked(agenteApi.perguntarStream).mock.calls;
    expect(primeira[0].arquivo).toBe(nota);
    expect(segunda[0]).toMatchObject({ mensagem: 'Analise a nota', arquivo: nota });
    expect(screen.getAllByText('Analise a nota')).toHaveLength(1);
  });

  it('abre uma conversa salva no servidor e continua nela', async () => {
    vi.mocked(agenteApi.listarConversas).mockResolvedValue([
      { id: 'srv-1', criadaEmUtc: '2026-12-01T10:00:00Z', ultimaMensagemUtc: '2026-12-01T10:05:00Z', ultimaMensagemResumo: 'Gastos de novembro', totalMensagens: 2 }
    ]);
    vi.mocked(agenteApi.obterConversa).mockResolvedValue({
      id: 'srv-1',
      criadaEmUtc: '2026-12-01T10:00:00Z',
      mensagens: [
        { id: 'm1', papel: 'user', conteudo: 'Quanto gastei em novembro?', criadaEmUtc: '2026-12-01T10:00:00Z' },
        { id: 'm2', papel: 'tool', conteudo: '{"total":10}', criadaEmUtc: '2026-12-01T10:00:01Z' },
        { id: 'm3', papel: 'assistant', conteudo: 'Você gastou R$ 10.', criadaEmUtc: '2026-12-01T10:00:02Z' }
      ]
    });
    vi.mocked(agenteApi.perguntarStream).mockResolvedValue({ resposta: 'Em outubro, R$ 5.', conversaId: 'srv-1', tokensUsados: 1 });
    render(<AgenteChatPage />);

    await userEvent.click(screen.getByRole('button', { name: /Conversas/ }));
    await userEvent.click(await screen.findByText(/Gastos de novembro/));

    expect(await screen.findByText('Você gastou R$ 10.')).toBeInTheDocument();
    expect(screen.queryByText('{"total":10}')).not.toBeInTheDocument();

    await perguntar('E outubro?');
    await waitFor(() => expect(agenteApi.perguntarStream).toHaveBeenCalledWith(expect.objectContaining({ conversaId: 'srv-1' }), expect.anything()));
  });
});

describe('pedeConfirmacao', () => {
  it.each([
    ['Resumo: • valor: 50. Confirma?', true],
    ['Código cf-a1b2c3d4e5 gerado. Posso seguir?', true],
    ['Posso lançar essa despesa agora?', true],
    ['Seu saldo é R$ 1.234,00.', false],
    ['Quer ver as categorias?', false]
  ])('%s → %s', (texto, esperado) => {
    expect(pedeConfirmacao(texto)).toBe(esperado);
  });
});
