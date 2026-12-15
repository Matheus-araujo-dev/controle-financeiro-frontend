import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FamiliaPage } from './FamiliaPage';
import { alterarPapelMembro, criarConvite, listarMinhasParticipacoes, obterMinhaFamilia, regenerarLinkConvite, selecionarWorkspace } from './familia-api';

const authMocks = vi.hoisted(() => ({ applyTokenResponse: vi.fn() }));

vi.mock('./familia-api', () => ({
  alterarPapelMembro: vi.fn(),
  criarConvite: vi.fn(),
  criarWorkspace: vi.fn(),
  listarMinhasParticipacoes: vi.fn(),
  obterMinhaFamilia: vi.fn(),
  removerMembro: vi.fn(),
  renomearFamilia: vi.fn(),
  regenerarLinkConvite: vi.fn(),
  revogarConvite: vi.fn(),
  selecionarWorkspace: vi.fn()
}));
vi.mock('../financeiro/RecorrenciaHorizonteCard', () => ({
  RecorrenciaHorizonteCard: ({ isAdmin }: { isAdmin: boolean }) => <div data-testid="horizonte">{isAdmin ? 'editável' : 'somente leitura'}</div>
}));
vi.mock('../../store/notification-store', () => ({ notify: vi.fn() }));
vi.mock('../../store/auth-store', () => ({
  useAuthStore: { getState: () => ({ applyTokenResponse: authMocks.applyTokenResponse }) },
  useCurrentUser: () => ({ userId: 'u-eu' }),
  useWorkspaceAtual: () => ({ id: 'w1' })
}));

function familia(meuPapel: string) {
  return {
    id: 'w1', nome: 'Casa', meuPapel,
    membros: [
      { id: 'm-eu', usuarioId: 'u-eu', nome: 'Eu Mesmo', email: 'eu@exemplo.com', papel: meuPapel, avatarUrl: null },
      { id: 'm-outro', usuarioId: 'u-outro', nome: 'Outra Pessoa', email: 'outra@exemplo.com', papel: 'Membro', avatarUrl: null }
    ],
    convitesPendentes: []
  };
}

function renderPage() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <FamiliaPage />
    </QueryClientProvider>
  );
}

describe('FamiliaPage', () => {
  const reload = vi.fn();
  const originalLocation = window.location;

  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, 'location', { configurable: true, value: { ...originalLocation, origin: 'https://app.exemplo.com', reload } });
    vi.mocked(listarMinhasParticipacoes).mockResolvedValue([
      { id: 'w1', nome: 'Casa', meuPapel: 'Administrador', ativa: true },
      { id: 'w2', nome: 'Empresa', meuPapel: 'Membro', ativa: false }
    ] as never);
  });

  afterEach(() => {
    Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
  });

  it('administrador gerencia membros (menos a si mesmo) e gera convite com link', async () => {
    vi.mocked(obterMinhaFamilia).mockResolvedValue(familia('Administrador') as never);
    vi.mocked(criarConvite).mockResolvedValue({ token: 'tok-123' } as never);
    renderPage();

    expect(await screen.findByText('Outra Pessoa')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Remover' })).toHaveLength(1);
    expect(screen.getByTestId('horizonte')).toHaveTextContent('editável');

    await userEvent.type(screen.getByPlaceholderText('email@exemplo.com'), 'nova@exemplo.com');
    await userEvent.click(screen.getByRole('button', { name: /Gerar convite/ }));
    await waitFor(() => expect(criarConvite).toHaveBeenCalledWith('nova@exemplo.com', 'Membro'));
    expect(await screen.findByText(/https:\/\/app\.exemplo\.com\/convite\/tok-123/)).toBeInTheDocument();
  });

  it('avisa quando não consegue copiar o link do convite (UX-W-29)', async () => {
    const { notify } = await import('../../store/notification-store');
    vi.mocked(obterMinhaFamilia).mockResolvedValue(familia('Administrador') as never);
    vi.mocked(criarConvite).mockResolvedValue({ token: 'tok-123' } as never);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn().mockRejectedValue(new Error('negado')) } });
    renderPage();
    await userEvent.type(await screen.findByPlaceholderText('email@exemplo.com'), 'nova@exemplo.com');
    await userEvent.click(screen.getByRole('button', { name: /Gerar convite/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Copiar link' }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('error', 'Não foi possível copiar o link', expect.any(String)));
    expect(notify).not.toHaveBeenCalledWith('success', 'Link copiado');
  });

  it('administrador gera um novo link para convite pendente e copia (UX-W-29)', async () => {
    const { notify } = await import('../../store/notification-store');
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    vi.mocked(obterMinhaFamilia).mockResolvedValue({
      ...familia('Administrador'),
      convitesPendentes: [{ id: 'cv1', emailConvidado: 'pendente@exemplo.com', papel: 'Membro', status: 'Pendente', expiraEmUtc: '2026-12-20T12:00:00Z' }]
    } as never);
    vi.mocked(regenerarLinkConvite).mockResolvedValue({ id: 'cv1', token: 'tok-novo' } as never);
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Gerar novo link e copiar o convite de pendente@exemplo.com' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Gerar um novo link?' });
    expect(dialogo).toHaveTextContent('O link enviado antes para pendente@exemplo.com deixa de valer.');
    expect(regenerarLinkConvite).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Gerar novo link e copiar' }));
    await waitFor(() => expect(regenerarLinkConvite).toHaveBeenCalledWith('cv1'));
    expect(writeText).toHaveBeenCalledWith('https://app.exemplo.com/convite/tok-novo');
    expect(notify).toHaveBeenCalledWith('success', 'Link copiado');
    expect(await screen.findByText('Novo link do convite')).toBeInTheDocument();
    expect(screen.getByText(/https:\/\/app\.exemplo\.com\/convite\/tok-novo/)).toBeInTheDocument();
  });

  it('limite de convites pendentes: mostra a mensagem do servidor (400)', async () => {
    const { notify } = await import('../../store/notification-store');
    const { AxiosError } = await import('axios');
    vi.mocked(obterMinhaFamilia).mockResolvedValue(familia('Administrador') as never);
    const mensagem = 'A família já tem 20 convites pendentes. Revogue um convite antes de criar outro.';
    vi.mocked(criarConvite).mockRejectedValue(new AxiosError('Request failed with status code 400', 'ERR_BAD_REQUEST', undefined, undefined, {
      status: 400, statusText: 'Bad Request', headers: {}, config: {} as never,
      data: { code: 'VALIDATION_ERROR', message: mensagem, errors: { email: ['Limite de convites pendentes atingido.'] } }
    }));
    renderPage();
    await userEvent.type(await screen.findByPlaceholderText('email@exemplo.com'), 'mais@exemplo.com');
    await userEvent.click(screen.getByRole('button', { name: /Gerar convite/ }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('error', 'Não foi possível criar o convite', `${mensagem} Limite de convites pendentes atingido.`));
  });

  it('erro ao gerar novo link é mostrado e não copia nada (UX-W-29)', async () => {
    const { notify } = await import('../../store/notification-store');
    const writeText = vi.fn();
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    vi.mocked(obterMinhaFamilia).mockResolvedValue({
      ...familia('Administrador'),
      convitesPendentes: [{ id: 'cv1', emailConvidado: 'pendente@exemplo.com', papel: 'Membro', status: 'Pendente', expiraEmUtc: '2026-12-20T12:00:00Z' }]
    } as never);
    vi.mocked(regenerarLinkConvite).mockRejectedValue(new Error('Convite já aceito.'));
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: /Gerar novo link e copiar o convite/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Gerar novo link e copiar' }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('error', 'Não foi possível gerar um novo link', 'Convite já aceito.'));
    expect(writeText).not.toHaveBeenCalled();
  });

  it('renomear o espaço tem rótulo acessível e fica visível no toque (UX-M-14)', async () => {
    vi.mocked(obterMinhaFamilia).mockResolvedValue(familia('Administrador') as never);
    renderPage();
    const botao = await screen.findByRole('button', { name: 'Renomear espaço' });
    expect(botao.className).toContain('[@media(hover:none)]:opacity-100');
  });

  it('membro comum não vê convites nem ações de gestão', async () => {
    vi.mocked(obterMinhaFamilia).mockResolvedValue(familia('Membro') as never);
    renderPage();

    expect(await screen.findByText('Outra Pessoa')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remover' })).not.toBeInTheDocument();
    expect(screen.queryByText('Convidar para o espaço')).not.toBeInTheDocument();
  });

  it('troca de espaço aplicando a nova sessão e recarregando', async () => {
    vi.mocked(obterMinhaFamilia).mockResolvedValue(familia('Administrador') as never);
    vi.mocked(selecionarWorkspace).mockResolvedValue({ sessao: { accessToken: 'novo' } } as never);
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Usar este espaço' }));
    await waitFor(() => expect(selecionarWorkspace).toHaveBeenCalledWith('w2'));
    expect(authMocks.applyTokenResponse).toHaveBeenCalledWith({ accessToken: 'novo' });
    expect(reload).toHaveBeenCalled();
  });

  it('mostra "1 disponível" no singular e permite trocar o papel de um membro e o do convite', async () => {
    vi.mocked(obterMinhaFamilia).mockResolvedValue(familia('Administrador') as never);
    vi.mocked(criarConvite).mockResolvedValue({ token: 'tok-9' } as never);
    renderPage();

    expect(await screen.findByText('1 disponível')).toBeInTheDocument();
    await screen.findByText('Outra Pessoa');
    expect(screen.getByText('outra@exemplo.com')).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Papel de Outra Pessoa' }), 'Visualizador');
    await waitFor(() => expect(alterarPapelMembro).toHaveBeenCalledWith('m-outro', 'Visualizador'));

    await userEvent.type(screen.getByRole('textbox', { name: 'E-mail do convidado' }), 'ver@exemplo.com');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Papel do convidado' }), 'Visualizador');
    await userEvent.click(screen.getByRole('button', { name: /Gerar convite/ }));
    await waitFor(() => expect(criarConvite).toHaveBeenCalledWith('ver@exemplo.com', 'Visualizador'));
  });

  it('com um espaço só, mostra "2 disponíveis"', async () => {
    vi.mocked(listarMinhasParticipacoes).mockResolvedValue([{ id: 'w1', nome: 'Casa', meuPapel: 'Administrador', ativa: true }] as never);
    vi.mocked(obterMinhaFamilia).mockResolvedValue(familia('Administrador') as never);
    renderPage();
    expect(await screen.findByText('2 disponíveis')).toBeInTheDocument();
  });
});
