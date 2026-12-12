import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AgenteChatPage } from './AgenteChatPage';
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
