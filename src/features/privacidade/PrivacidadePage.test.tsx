import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { AxiosError, type AxiosResponse } from 'axios';
import { axe } from 'vitest-axe';
import * as matchers from 'vitest-axe/matchers';
import { PrivacidadePage } from './PrivacidadePage';
import { privacidadeApi } from '../../services/http/privacidade-api';
import { obterMinhaFamilia } from '../familia/familia-api';
import { concluirReautenticacao, descartarReautenticacao, obterReautenticacao } from '../../services/auth/google-reauth';
import { limparDadosLocaisDoApp } from '../../shared/local-data-cleanup';
import { notify } from '../../store/notification-store';
import { createTestQueryClient } from '../../test/query-helpers';

expect.extend(matchers);

const auth = vi.hoisted(() => ({
  mode: 'google' as string,
  papel: 'Administrador' as string,
  clearSession: vi.fn(),
  markLogoutPendente: vi.fn(),
  iniciar: vi.fn()
}));

vi.mock('../../services/http/privacidade-api', () => ({
  privacidadeApi: { exportarMeusDados: vi.fn(), exportarDadosDaFamilia: vi.fn(), excluirConta: vi.fn(), excluirFamilia: vi.fn() }
}));
vi.mock('../familia/familia-api', () => ({ obterMinhaFamilia: vi.fn() }));
vi.mock('../../shared/local-data-cleanup', () => ({ limparDadosLocaisDoApp: vi.fn().mockResolvedValue(undefined) }));
vi.mock('../../store/notification-store', () => ({ notify: vi.fn() }));
vi.mock('../../security/papel', () => ({ usePapelAtual: () => auth.papel }));
vi.mock('../../store/auth-store', () => ({
  useAuthMode: () => auth.mode,
  useCurrentUser: () => ({ userId: 'u1', displayName: 'Eu', email: 'eu@exemplo.com' }),
  useWorkspaceAtual: () => ({ id: 'w1', nome: 'Casa', papel: auth.papel }),
  useAuthStore: { getState: () => ({ clearSession: auth.clearSession }) },
  markLogoutPendente: auth.markLogoutPendente
}));
vi.mock('../../services/auth/google-reauth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/auth/google-reauth')>()),
  iniciarReautenticacao: auth.iniciar
}));

function familia(membros: Array<{ usuarioId: string; papel: string }>) {
  return {
    id: 'w1', nome: 'Casa', meuPapel: auth.papel,
    membros: membros.map((m, i) => ({ id: `m${i}`, nome: `Pessoa ${i}`, email: `p${i}@x.com`, avatarUrl: null, ...m })),
    convitesPendentes: []
  };
}

function erroHttp(status: number, message: string) {
  return new AxiosError(message, 'ERR_BAD_REQUEST', undefined, undefined, { status, data: { code: 'BUSINESS_RULE', message } } as AxiosResponse);
}

function renderPage() {
  return render(
    <QueryClientProvider client={createTestQueryClient()}>
      <MemoryRouter initialEntries={['/privacidade']}>
        <Routes>
          <Route path="/privacidade" element={<PrivacidadePage />} />
          <Route path="/login" element={<p>tela de login</p>} />
          <Route path="/familia" element={<p>página de espaços</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

const resultado = { usuarioAnonimizado: true, familiasExpurgadas: 1, familiasComExpurgoPendente: 0 };

describe('PrivacidadePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'client-id');
    auth.mode = 'google';
    auth.papel = 'Administrador';
    descartarReautenticacao();
    vi.mocked(obterMinhaFamilia).mockResolvedValue(familia([{ usuarioId: 'u1', papel: 'Administrador' }]) as never);
  });
  afterEach(() => vi.unstubAllEnvs());

  it('explica o que é apagado, anonimizado e mantido, sem violações de acessibilidade', async () => {
    const { container } = renderPage();

    expect(await screen.findByRole('heading', { name: 'Exportar meus dados' })).toBeInTheDocument();
    expect(screen.getByText('É apagado')).toBeInTheDocument();
    expect(screen.getByText('É anonimizado')).toBeInTheDocument();
    expect(screen.getByText('É mantido')).toBeInTheDocument();
    expect(screen.getByText(/não podem ser desfeitas/)).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('exporta meus dados e os dados do espaço', async () => {
    vi.mocked(privacidadeApi.exportarMeusDados).mockResolvedValue('meus-dados-2026-12-14.json');
    vi.mocked(privacidadeApi.exportarDadosDaFamilia).mockResolvedValue('familia-2026-12-14.zip');
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Baixar meus dados (JSON)' }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('success', 'Seus dados foram baixados', 'meus-dados-2026-12-14.json'));
    await userEvent.click(screen.getByRole('button', { name: 'Baixar dados do espaço (ZIP)' }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('success', 'Dados do espaço baixados', 'familia-2026-12-14.zip'));
  });

  it('mostra o erro da exportação (ex.: limite de requisições)', async () => {
    vi.mocked(privacidadeApi.exportarMeusDados).mockRejectedValue(new Error('Muitas requisições em pouco tempo.'));
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Baixar meus dados (JSON)' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Muitas requisições em pouco tempo.');
  });

  it('quem não administra não exporta nem exclui o espaço, e vê o motivo', async () => {
    auth.papel = 'Membro';
    vi.mocked(obterMinhaFamilia).mockResolvedValue(familia([{ usuarioId: 'u1', papel: 'Membro' }, { usuarioId: 'u2', papel: 'Administrador' }]) as never);
    renderPage();

    expect(await screen.findByText('Só quem administra o espaço pode exportar os dados dele.')).toBeInTheDocument();
    expect(screen.getByText('Só quem administra o espaço pode excluí-lo.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Baixar dados do espaço (ZIP)' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Excluir o espaço' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Excluir minha conta' })).toBeInTheDocument();
  });

  it('excluir conta: só libera com o e-mail digitado e então pede a reautenticação no Google', async () => {
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Excluir minha conta' }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Isto não pode ser desfeito.')).toBeInTheDocument();
    const continuar = within(dialog).getByRole('button', { name: 'Continuar com o Google' });
    expect(continuar).toBeDisabled();
    await userEvent.type(within(dialog).getByRole('textbox'), 'outro@exemplo.com');
    expect(continuar).toBeDisabled();
    await userEvent.clear(within(dialog).getByRole('textbox'));
    await userEvent.type(within(dialog).getByRole('textbox'), 'EU@exemplo.com');
    await userEvent.click(continuar);

    expect(auth.iniciar).toHaveBeenCalledWith(
      { acao: 'excluir-conta', confirmacao: 'EU@exemplo.com', userId: 'u1', workspaceId: 'w1' },
      'client-id',
      'eu@exemplo.com'
    );
    expect(privacidadeApi.excluirConta).not.toHaveBeenCalled();
  });

  it('ao voltar do Google pede a confirmação final, exclui, limpa o aparelho e vai para o login', async () => {
    concluirReautenticacao({ acao: 'excluir-conta', confirmacao: 'eu@exemplo.com', userId: 'u1', workspaceId: 'w1' }, 'a.b.c');
    vi.mocked(privacidadeApi.excluirConta).mockResolvedValue(resultado);
    renderPage();

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Excluir a conta agora?')).toBeInTheDocument();
    // O id_token sai da memória assim que a tela o recebe.
    expect(obterReautenticacao()).toBeNull();
    expect(privacidadeApi.excluirConta).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Excluir definitivamente' }));

    expect(await screen.findByText('tela de login')).toBeInTheDocument();
    expect(privacidadeApi.excluirConta).toHaveBeenCalledWith({ confirmacao: 'eu@exemplo.com', idToken: 'a.b.c' });
    expect(limparDadosLocaisDoApp).toHaveBeenCalledTimes(1);
    expect(auth.markLogoutPendente).toHaveBeenCalledTimes(1);
    expect(auth.clearSession).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith('success', 'Conta excluída', expect.stringContaining('removidos'));
  });

  it('desistir na confirmação final não exclui nada', async () => {
    concluirReautenticacao({ acao: 'excluir-conta', confirmacao: 'eu@exemplo.com', userId: 'u1', workspaceId: 'w1' }, 'a.b.c');
    renderPage();

    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Desistir' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(privacidadeApi.excluirConta).not.toHaveBeenCalled();
  });

  it('422 (único administrador com outros membros): explica e leva à página de espaços', async () => {
    concluirReautenticacao({ acao: 'excluir-conta', confirmacao: 'eu@exemplo.com', userId: 'u1', workspaceId: 'w1' }, 'a.b.c');
    vi.mocked(privacidadeApi.excluirConta).mockRejectedValue(erroHttp(422, 'Você é o único administrador da família Casa.'));
    renderPage();

    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Excluir definitivamente' }));

    const alerta = await screen.findByText('A conta não foi excluída.');
    expect(screen.getByText('Você é o único administrador da família Casa.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(limparDadosLocaisDoApp).not.toHaveBeenCalled();
    await userEvent.click(within(alerta.closest('[role="alert"]') as HTMLElement).getByRole('link', { name: /passar a administração/ }));
    expect(await screen.findByText('página de espaços')).toBeInTheDocument();
  });

  it('avisa de antemão quem é o único administrador de um espaço com outros membros', async () => {
    vi.mocked(obterMinhaFamilia).mockResolvedValue(familia([{ usuarioId: 'u1', papel: 'Administrador' }, { usuarioId: 'u2', papel: 'Membro' }]) as never);
    renderPage();

    expect(await screen.findByText(/única pessoa que administra/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'torne outra pessoa administradora' })).toHaveAttribute('href', '/familia');
  });

  it('erro na exclusão (ex.: confirmação do Google expirada) fica na janela, sem sair', async () => {
    concluirReautenticacao({ acao: 'excluir-conta', confirmacao: 'eu@exemplo.com', userId: 'u1', workspaceId: 'w1' }, 'a.b.c');
    vi.mocked(privacidadeApi.excluirConta).mockRejectedValue(erroHttp(400, 'A confirmação pelo Google expirou.'));
    renderPage();

    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Excluir definitivamente' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('A confirmação pelo Google expirou.');
    expect(auth.clearSession).not.toHaveBeenCalled();
  });

  it('confirmação feita com outra conta do Google é recusada sem chamar a API', async () => {
    const token = `x.${btoa(JSON.stringify({ email: 'outra@exemplo.com' }))}.y`;
    concluirReautenticacao({ acao: 'excluir-conta', confirmacao: 'eu@exemplo.com', userId: 'u1', workspaceId: 'w1' }, token);
    renderPage();

    expect(await screen.findByText(/Você confirmou com a conta outra@exemplo.com/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('confirmação pedida por outra sessão é descartada', async () => {
    concluirReautenticacao({ acao: 'excluir-conta', confirmacao: 'x@x.com', userId: 'outro-usuario', workspaceId: 'w1' }, 'a.b.c');
    renderPage();

    expect(await screen.findByText(/era de outra sessão e foi descartada/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('excluir espaço: exige o nome exato e, depois do Google, apaga e pede novo login', async () => {
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Excluir o espaço' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.type(within(dialog).getByRole('textbox'), 'casa');
    expect(within(dialog).getByRole('button', { name: 'Continuar com o Google' })).toBeDisabled();
    await userEvent.clear(within(dialog).getByRole('textbox'));
    await userEvent.type(within(dialog).getByRole('textbox'), 'Casa');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Continuar com o Google' }));

    expect(auth.iniciar).toHaveBeenCalledWith(expect.objectContaining({ acao: 'excluir-familia', confirmacao: 'Casa' }), 'client-id', 'eu@exemplo.com');
  });

  it('excluir espaço confirmado: chama a API da família e avisa do expurgo pendente', async () => {
    concluirReautenticacao({ acao: 'excluir-familia', confirmacao: 'Casa', userId: 'u1', workspaceId: 'w1' }, 'a.b.c');
    vi.mocked(privacidadeApi.excluirFamilia).mockResolvedValue({ usuarioAnonimizado: false, familiasExpurgadas: 0, familiasComExpurgoPendente: 1 });
    renderPage();

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Excluir o espaço Casa agora?')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Excluir definitivamente' }));

    expect(await screen.findByText('tela de login')).toBeInTheDocument();
    expect(privacidadeApi.excluirFamilia).toHaveBeenCalledWith({ confirmacao: 'Casa', idToken: 'a.b.c' });
    expect(notify).toHaveBeenCalledWith('success', 'Espaço excluído', expect.stringContaining('termina em até um dia'));
  });

  it('autenticação de desenvolvimento: exclui direto, sem Google e sem id_token', async () => {
    auth.mode = 'development';
    vi.mocked(privacidadeApi.excluirConta).mockResolvedValue(resultado);
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Excluir minha conta' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.type(within(dialog).getByRole('textbox'), 'eu@exemplo.com');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Excluir definitivamente' }));

    expect(await screen.findByText('tela de login')).toBeInTheDocument();
    expect(privacidadeApi.excluirConta).toHaveBeenCalledWith({ confirmacao: 'eu@exemplo.com' });
    expect(auth.iniciar).not.toHaveBeenCalled();
  });

  it('sem Google configurado, explica que não dá para confirmar a identidade', async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '');
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Excluir minha conta' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.type(within(dialog).getByRole('textbox'), 'eu@exemplo.com');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Continuar com o Google' }));

    expect(within(dialog).getByRole('alert')).toHaveTextContent('não está configurado');
    expect(auth.iniciar).not.toHaveBeenCalled();
  });
});
