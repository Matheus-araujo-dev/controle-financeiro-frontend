import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AceitarConvitePage } from './AceitarConvitePage';
import { aceitarConvite, obterConvite, selecionarWorkspace } from './familia-api';
import { reloadInto, setFlashMessage } from '../../layouts/workspace-switch';

const authState = vi.hoisted(() => ({ autenticado: true }));

const applyTokenResponse = vi.hoisted(() => vi.fn());
vi.mock('./familia-api', () => ({ obterConvite: vi.fn(), aceitarConvite: vi.fn(), selecionarWorkspace: vi.fn() }));
vi.mock('../../store/auth-store', () => ({
  useIsAuthenticated: () => authState.autenticado,
  useAuthStore: { getState: () => ({ applyTokenResponse }) },
}));
vi.mock('../../layouts/workspace-switch', () => ({ setFlashMessage: vi.fn(), reloadInto: vi.fn() }));

const convite = { nomeFamilia: 'Família Teste', emailConvidado: 'convidado@exemplo.com', papel: 'Membro', valido: true };

function LoginProbe() {
  const location = useLocation();
  return <p>login: {JSON.stringify(location.state)}</p>;
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/convite/tok-1']}>
      <Routes>
        <Route path="/convite/:token" element={<AceitarConvitePage />} />
        <Route path="/login" element={<LoginProbe />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('AceitarConvitePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authState.autenticado = true;
  });

  it('mostra o convite e aceita quando o usuário está logado', async () => {
    vi.mocked(obterConvite).mockResolvedValue(convite as never);
    vi.mocked(aceitarConvite).mockResolvedValue({ id: 'fam-9', nome: 'Família Teste' } as never);
    vi.mocked(selecionarWorkspace).mockResolvedValue({ sessao: { accessToken: 'novo' } } as never);
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Junte-se a Família Teste' })).toBeInTheDocument();
    expect(screen.getByText('convidado@exemplo.com')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Aceitar convite' }));

    expect(aceitarConvite).toHaveBeenCalledWith('tok-1');
    // UX-W-29: entra no espaço novo com a sessão ativa, sem mandar fazer login de novo.
    await vi.waitFor(() => expect(selecionarWorkspace).toHaveBeenCalledWith('fam-9'));
    expect(applyTokenResponse).toHaveBeenCalledWith({ accessToken: 'novo' });
    expect(setFlashMessage).toHaveBeenCalledWith('Você agora faz parte de Família Teste');
    expect(reloadInto).toHaveBeenCalledWith('/dashboard');
    expect(screen.queryByText(/login novamente/i)).not.toBeInTheDocument();
  });

  it('sem token no link mostra erro em vez de carregar para sempre (UX-W-29)', async () => {
    render(
      <MemoryRouter initialEntries={['/convite']}>
        <Routes>
          <Route path="/convite" element={<AceitarConvitePage />} />
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByText('Convite indisponível')).toBeInTheDocument();
    expect(screen.getByText(/link do convite está incompleto/i)).toBeInTheDocument();
    expect(obterConvite).not.toHaveBeenCalled();
  });

  it('aceitou mas não conseguiu trocar de espaço: avisa e leva ao dashboard', async () => {
    vi.mocked(obterConvite).mockResolvedValue(convite as never);
    vi.mocked(aceitarConvite).mockResolvedValue({ id: 'fam-9', nome: 'Família Teste' } as never);
    vi.mocked(selecionarWorkspace).mockRejectedValue(new Error('falhou'));
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Aceitar convite' }));
    expect(await screen.findByText('Você agora faz parte de Família Teste!')).toBeInTheDocument();
    expect(screen.getByText(/Use o menu da conta para entrar no espaço/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ir para o início' }));
    expect(reloadInto).toHaveBeenCalledWith('/dashboard');
  });

  it('pede login antes e volta para o convite depois', async () => {
    authState.autenticado = false;
    vi.mocked(obterConvite).mockResolvedValue(convite as never);
    renderPage();

    expect(await screen.findByText('Entre primeiro')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Aceitar convite' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Fazer login' }));
    expect(screen.getByText('login: {"from":"/convite/tok-1"}')).toBeInTheDocument();
  });

  it('avisa quando o convite expirou ou já foi usado', async () => {
    vi.mocked(obterConvite).mockResolvedValue({ ...convite, valido: false } as never);
    renderPage();

    expect(await screen.findByText('Este convite expirou ou já foi utilizado.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Aceitar convite' })).not.toBeInTheDocument();
  });

  it('mostra o erro da API quando o convite não carrega ou o aceite falha', async () => {
    vi.mocked(obterConvite).mockRejectedValue(new Error('Convite não encontrado.'));
    renderPage();
    expect(await screen.findByText('Convite indisponível')).toBeInTheDocument();
    expect(screen.getByText('Convite não encontrado.')).toBeInTheDocument();
  });
});
