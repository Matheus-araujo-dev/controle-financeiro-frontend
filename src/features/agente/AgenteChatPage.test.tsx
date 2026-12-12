import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AgenteChatPage } from './AgenteChatPage';
import { pedeConfirmacao } from './agente-confirmacao';
import { agenteApi } from '../../services/http/agente-api';
import { useAuthStore } from '../../store/auth-store';
import type { AuthUser } from '../../types/auth';

vi.mock('../../services/http/agente-api', () => ({
  agenteApi: { perguntar: vi.fn(), perguntarComArquivo: vi.fn() }
}));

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
    vi.mocked(agenteApi.perguntar).mockResolvedValue({ resposta: 'Seu saldo é R$ 1.234,00', conversaId: 'conv-ana-1', tokensUsados: 10 });
  });

  afterEach(() => {
    useAuthStore.setState({ currentUser: null, token: null, permissions: [] });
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
    await waitFor(() => expect(agenteApi.perguntar).toHaveBeenCalledWith({ mensagem: 'Oi', conversaId: undefined }));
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
    useAuthStore.setState({ currentUser: null, token: null, permissions: [] });
    window.localStorage.clear();
  });

  it('não carrega imagem de host externo nem deixa link externo clicável (SEG-04)', async () => {
    vi.mocked(agenteApi.perguntar).mockResolvedValue({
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
    vi.mocked(agenteApi.perguntar).mockResolvedValue({
      resposta: '![grafico](/api/v1/agente/arquivos/1/grafico.png)',
      conversaId: 'c1',
      tokensUsados: 1
    });
    render(<AgenteChatPage />);
    await perguntar('Gráfico');

    const img = await screen.findByRole('img', { name: 'grafico' });
    expect(img.getAttribute('src')).toMatch(/\/api\/v1\/agente\/arquivos\/1\/grafico\.png$/);
  });

  it('mostra o resumo aguardando confirmação como resposta normal e oferece Confirmar', async () => {
    vi.mocked(agenteApi.perguntar)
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

    await waitFor(() => expect(agenteApi.perguntar).toHaveBeenLastCalledWith({ mensagem: 'Sim, pode confirmar.', conversaId: 'c1' }));
    expect(await screen.findByText('Pronto, lançamento registrado.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirmar' })).not.toBeInTheDocument();
  });

  it('mostra a orientação do backend quando a IA está indisponível (503)', async () => {
    const { AxiosError } = await import('axios');
    const config = { headers: {}, method: 'post' } as never;
    vi.mocked(agenteApi.perguntar).mockRejectedValue(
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
