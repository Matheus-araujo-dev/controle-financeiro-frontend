import { render, screen } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuthStore } from '../store/auth-store';
import { appRoutes } from './router';
// Pre-load lazy components to avoid timing failures in tests
import '../layouts/AppLayout';
import '../features/dashboard/pages/DashboardPage';
import '../features/financeiro/FaturasPage';
import '../features/importacoes-whatsapp/ImportacoesWhatsappPage';
import '../features/cadastros/MasterDataFormPage';
import '../features/seguranca/ApiKeysPage';
import './NotFoundPage';
import '../features/seguranca/ConfiguracaoLlmPage';

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const dashboardApiMock = vi.hoisted(() => ({
  obterResumo: vi.fn(),
  obterFluxoCaixa: vi.fn(),
  obterResumoContasGerenciais: vi.fn(),
  obterSerieContasGerenciais: vi.fn(),
  obterResumoCentralPrevisao: vi.fn(),
  obterItensCentralPrevisao: vi.fn()
}));

const importacoesWhatsappApiMock = vi.hoisted(() => ({
  listar: vi.fn(),
  obterPorId: vi.fn(),
  reprocessar: vi.fn(),
  confirmarItem: vi.fn(),
  rejeitarItem: vi.fn()
}));

const apiKeysApiMock = vi.hoisted(() => ({
  criar: vi.fn(),
  listar: vi.fn(),
  revogar: vi.fn()
}));

const apiClientMock = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  patch: vi.fn()
}));

const llmApiMock = vi.hoisted(() => ({
  obterConfiguracao: vi.fn(),
  salvarConfiguracao: vi.fn(),
  removerConfiguracao: vi.fn()
}));

vi.mock('../services/http/api-client', () => ({
  apiClient: apiClientMock
}));

vi.mock('../services/http/llm-api', () => ({
  llmApi: llmApiMock
}));

vi.mock('../services/http/dashboard-api', () => ({
  dashboardApi: dashboardApiMock
}));

vi.mock('../services/http/importacoes-whatsapp-api', () => ({
  importacoesWhatsappApi: importacoesWhatsappApiMock
}));

vi.mock('../services/http/api-keys-api', () => ({
  apiKeysApi: apiKeysApiMock
}));

describe('appRoutes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      mode: 'development',
      currentUser: {
        userId: 'matheus',
        displayName: 'Matheus'
      }
    });
    dashboardApiMock.obterResumo.mockResolvedValue({
      saldoAtual: 0,
      totalAPagar: 0,
      totalAReceber: 0,
      saldoProjetado: 0,
      riscoSaldoNegativo: false,
      contasVencidas: [],
      contasAVencer: [],
      movimentacoesRecentes: []
    });
    dashboardApiMock.obterFluxoCaixa.mockResolvedValue({
      visao: 'Caixa',
      dataInicial: '2026-04-05',
      dias: 15,
      riscoSaldoNegativo: false,
      itens: []
    });
    dashboardApiMock.obterResumoContasGerenciais.mockResolvedValue({
      dataInicial: '2026-04-05',
      dias: 15,
      totalReceitas: 0,
      totalDespesas: 0,
      saldo: 0,
      itens: []
    });
    dashboardApiMock.obterSerieContasGerenciais.mockResolvedValue({
      dataInicial: '2026-04-05',
      dias: 15,
      tipo: null,
      contaGerencialId: null,
      itens: []
    });
    dashboardApiMock.obterResumoCentralPrevisao.mockResolvedValue({
      dataInicial: '2026-04-01',
      dias: 30,
      origem: null,
      status: null,
      itens: []
    });
    dashboardApiMock.obterItensCentralPrevisao.mockResolvedValue({
      dataInicial: '2026-04-01',
      dias: 30,
      data: null,
      origem: null,
      status: null,
      itens: []
    });
    importacoesWhatsappApiMock.listar.mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 10,
      totalItems: 0,
      totalPages: 0
    });
    apiKeysApiMock.listar.mockResolvedValue([]);
    apiClientMock.get.mockResolvedValue({
      data: {
        items: [],
        page: 1,
        pageSize: 10,
        totalItems: 0,
        totalPages: 0
      }
    });
  });

  afterEach(() => {
    useAuthStore.setState({
      mode: 'development',
      currentUser: null
    });
    window.localStorage.clear();
  });

  it('renders the dashboard inside the administrative shell', async () => {
    const router = createMemoryRouter(appRoutes, {
      initialEntries: ['/dashboard']
    });

    renderWithQuery(<RouterProvider router={router} />);

    expect(await screen.findByTestId('admin-shell', undefined, { timeout: 15000 })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    expect((await screen.findAllByText('Dashboard', undefined, { timeout: 15000 })).length).toBeGreaterThan(0);
  }, 30000);

  it('renders the llm configuracao route with the seguranca page', async () => {
    llmApiMock.obterConfiguracao.mockResolvedValue({
      provider: 'Anthropic',
      baseUrl: null,
      fastModel: 'claude-haiku-4-5-20251001',
      reasoningModel: 'claude-sonnet-4-6',
      maxTokens: 1024,
      enabled: false,
      temChaveConfigurada: false,
      ultimos4DaChave: null,
      origemConfiguracao: 'appsettings',
      solicitacoesMusePendentes: 0,
      atualizadoEm: null,
      atualizadoPor: null
    });
    const router = createMemoryRouter(appRoutes, {
      initialEntries: ['/seguranca/llm']
    });

    renderWithQuery(<RouterProvider router={router} />);

    expect((await screen.findAllByRole('heading', { name: 'Configuração da LLM' })).length).toBeGreaterThan(0);
    expect(await screen.findByText(/padrão do servidor/)).toBeInTheDocument();
  }, 30000);

  it('renders the not found page for unknown routes', async () => {
    const router = createMemoryRouter(appRoutes, {
      initialEntries: ['/rota-ainda-inexistente']
    });

    renderWithQuery(<RouterProvider router={router} />);

    expect(await screen.findByText('Página não encontrada')).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Voltar ao início' });
    expect(link).toHaveAttribute('href', '/dashboard');
    expect(link.closest('button')).toBeNull();
  });

  it('renders the importacoes whatsapp route with the real phase 7 page', async () => {
    const router = createMemoryRouter(appRoutes, {
      initialEntries: ['/importacoes-whatsapp']
    });

    renderWithQuery(<RouterProvider router={router} />);

    expect((await screen.findAllByText(/Importa(?:ções|coes) WhatsApp/i)).length).toBeGreaterThan(0);
  });

  it('renders the contas a pagar route with the real phase 3 page', async () => {
    const router = createMemoryRouter(appRoutes, {
      initialEntries: ['/contas-pagar']
    });

    renderWithQuery(<RouterProvider router={router} />);

    expect((await screen.findAllByText(/Contas a pagar/i, undefined, { timeout: 15000 })).length).toBeGreaterThan(0);
  }, 30000);

  it('renders the nova pessoa route without falling back to detail mode', async () => {
    const router = createMemoryRouter(appRoutes, {
      initialEntries: ['/pessoas/novo']
    });

    renderWithQuery(<RouterProvider router={router} />);

    expect(await screen.findByRole('heading', { name: 'Dados da Pessoa' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirmar Cadastro' })).toBeInTheDocument();
    expect(screen.queryByText('Falha ao carregar cadastro')).not.toBeInTheDocument();
  });

  it('renders the faturas route with the real phase 4 page', async () => {
    const router = createMemoryRouter(appRoutes, {
      initialEntries: ['/faturas']
    });

    renderWithQuery(<RouterProvider router={router} />);

    expect((await screen.findAllByRole('heading', { name: 'Faturas' })).length).toBeGreaterThan(0);
    expect(await screen.findByText('Total consolidado', undefined, { timeout: 15000 })).toBeInTheDocument();
  });

  it('renders the compras planejadas route with the planner page', async () => {
    const router = createMemoryRouter(appRoutes, {
      initialEntries: ['/compras-planejadas']
    });

    renderWithQuery(<RouterProvider router={router} />);

    expect((await screen.findAllByText(/Planejador de compras/i, undefined, { timeout: 15000 })).length).toBeGreaterThan(0);
  }, 30000);

  it('renders the nova compra planejada route with the dedicated page', async () => {
    const router = createMemoryRouter(appRoutes, {
      initialEntries: ['/compras-planejadas/novo']
    });

    renderWithQuery(<RouterProvider router={router} />);

    expect(await screen.findByText('Título da Compra', undefined, { timeout: 15000 })).toBeInTheDocument();
    expect(screen.getByText('Classificação Técnica')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirmar Planejamento' })).toBeInTheDocument();
  }, 30000);

  it('renders the api keys route with the seguranca page', async () => {
    const router = createMemoryRouter(appRoutes, {
      initialEntries: ['/seguranca/api-keys']
    });

    renderWithQuery(<RouterProvider router={router} />);

    expect((await screen.findAllByRole('heading', { name: 'Chaves de API' })).length).toBeGreaterThan(0);
    expect(await screen.findByText('Nenhuma chave criada ainda')).toBeInTheDocument();
  }, 30000);
});
