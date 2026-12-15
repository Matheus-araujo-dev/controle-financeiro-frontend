import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AlertasConfigPage } from './AlertasConfigPage';
import { alertasApi } from '../../services/http/alertas-api';
import { notify } from '../../store/notification-store';
import type { PreferenciasAlerta } from '../../types/alertas';

vi.mock('../../store/notification-store', () => ({ notify: vi.fn() }));

vi.mock('../../services/http/alertas-api', () => ({
  alertasApi: {
    preferencias: { obter: vi.fn(), salvar: vi.fn() },
    recorrencias: { listar: vi.fn(), definirAviso: vi.fn() },
    push: {
      obterVapidKey: vi.fn(),
      listarSubscriptions: vi.fn(),
      registrarSubscription: vi.fn(),
      removerSubscription: vi.fn()
    }
  }
}));

const tipoBase = { push: false, email: false, tela: true, ativo: true };

const preferencias: PreferenciasAlerta = {
  emailDestinatario: null,
  horariosEnvio: ['07:00', '18:00'],
  fusoHorario: 'America/Sao_Paulo',
  personalizado: false,
  tipos: [
    { ...tipoBase, tipo: 'ContaPagarVencendo', nome: 'Conta a pagar vencendo', descricao: 'Contas a pagar.', usaAntecedencia: true, antecedenciasDias: [0, 1] },
    { ...tipoBase, tipo: 'ContasVencidas', nome: 'Contas vencidas não pagas', descricao: 'Vencidas.', usaAntecedencia: false, antecedenciasDias: [] }
  ]
};

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AlertasConfigPage />
    </QueryClientProvider>
  );
}

function instalarPushNoNavegador() {
  const subscription = {
    endpoint: 'https://push.exemplo.com/1',
    toJSON: () => ({ keys: { p256dh: 'chave-p256dh', auth: 'chave-auth' } }),
    unsubscribe: vi.fn().mockResolvedValue(true)
  };
  let atual: typeof subscription | null = null;
  const registration = {
    pushManager: {
      getSubscription: vi.fn(async () => atual),
      subscribe: vi.fn(async () => {
        atual = subscription;
        return subscription;
      })
    }
  };
  Object.defineProperty(window, 'PushManager', { value: function PushManager() {}, configurable: true });
  Object.defineProperty(navigator, 'serviceWorker', {
    value: {
      register: vi.fn(async () => registration),
      ready: Promise.resolve(registration),
      getRegistration: vi.fn(async () => registration)
    },
    configurable: true
  });
  Object.defineProperty(window, 'Notification', {
    value: { permission: 'default', requestPermission: vi.fn(async () => 'granted') },
    configurable: true
  });
}

function removerPushDoNavegador() {
  delete (window as unknown as Record<string, unknown>).PushManager;
  delete (navigator as unknown as Record<string, unknown>).serviceWorker;
  delete (window as unknown as Record<string, unknown>).Notification;
}

describe('AlertasConfigPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(alertasApi.preferencias.obter).mockResolvedValue(preferencias);
    vi.mocked(alertasApi.preferencias.salvar).mockImplementation(async payload => ({
      ...preferencias,
      personalizado: true,
      emailDestinatario: payload.emailDestinatario ?? null,
      horariosEnvio: payload.horariosEnvio,
      tipos: preferencias.tipos.map(t => ({ ...t, ...payload.tipos.find(p => p.tipo === t.tipo) }))
    }));
    vi.mocked(alertasApi.recorrencias.listar).mockResolvedValue([
      { id: 'r1', descricao: 'DAS', tipoLancamento: 'Pagar', ativa: true, avisar: false }
    ]);
    vi.mocked(alertasApi.recorrencias.definirAviso).mockResolvedValue();
    vi.mocked(alertasApi.push.obterVapidKey).mockResolvedValue({ publicKey: 'AAAA' });
    vi.mocked(alertasApi.push.listarSubscriptions).mockResolvedValue([]);
    vi.mocked(alertasApi.push.registrarSubscription).mockResolvedValue({ id: 's1', endpoint: 'https://push.exemplo.com/1' } as never);
  });

  afterEach(() => removerPushDoNavegador());

  it('salva canais, antecedências e horários de cada tipo', async () => {
    renderPage();
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Conta a pagar vencendo: Push' }));
    await userEvent.click(screen.getByRole('button', { name: '3 dias antes' }));
    await userEvent.click(screen.getByRole('button', { name: 'Hoje' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remover horário 18:00' }));
    await userEvent.type(screen.getByLabelText('Novo horário'), '12:30');
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar configurações' }));

    await waitFor(() => expect(alertasApi.preferencias.salvar).toHaveBeenCalledWith(expect.objectContaining({
      horariosEnvio: ['07:00', '12:30'],
      fusoHorario: 'America/Sao_Paulo',
      tipos: expect.arrayContaining([
        expect.objectContaining({ tipo: 'ContaPagarVencendo', push: true, antecedenciasDias: [1, 3] })
      ])
    })));
    expect(notify).toHaveBeenCalledWith('success', 'Configuração salva', expect.any(String));
  });

  it('mostra na tela os erros de validação do cliente sem chamar o servidor', async () => {
    renderPage();
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Contas vencidas não pagas: Tela inicial' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Conta a pagar vencendo: E-mail' }));
    await userEvent.click(screen.getByRole('button', { name: 'Hoje' }));
    await userEvent.click(screen.getByRole('button', { name: 'Amanhã' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remover horário 07:00' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remover horário 18:00' }));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar configurações' }));

    const alertas = (await screen.findAllByRole('alert')).map(a => a.textContent).join(' | ');
    expect(alertas).toContain('Informe pelo menos um horário de envio.');
    expect(alertas).toContain('Contas vencidas não pagas: escolha pelo menos um canal');
    expect(alertas).toContain('Conta a pagar vencendo: informe pelo menos uma antecedência.');
    expect(alertas).toContain('Informe o e-mail de destino');
    expect(alertasApi.preferencias.salvar).not.toHaveBeenCalled();
  });

  it('mostra os erros devolvidos pelo servidor por campo e o geral', async () => {
    vi.mocked(alertasApi.preferencias.salvar).mockRejectedValue({
      isAxiosError: true,
      response: { status: 400, data: { code: 'VALIDATION_ERROR', message: 'Um ou mais campos são inválidos.', errors: { fusoHorario: ['Fuso horário desconhecido: X.'], outro: ['Regra extra do servidor.'] } } }
    });
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Salvar configurações' }));

    expect(await screen.findByText('Fuso horário desconhecido: X.')).toBeInTheDocument();
    expect(screen.getByText('Regra extra do servidor.')).toBeInTheDocument();
  });

  it('rejeita horário repetido e antecedência fora da faixa', async () => {
    renderPage();
    await userEvent.type(await screen.findByLabelText('Novo horário'), '07:00');
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }));
    expect(await screen.findByText('Esse horário já está na lista.')).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Outro (dias)'), '99');
    await userEvent.click(screen.getByRole('button', { name: 'Incluir' }));
    expect(await screen.findByText(/entre 0 e 60/)).toBeInTheDocument();

    await userEvent.clear(screen.getByLabelText('Outro (dias)'));
    await userEvent.type(screen.getByLabelText('Outro (dias)'), '20');
    await userEvent.click(screen.getByRole('button', { name: 'Incluir' }));
    expect(screen.getByRole('button', { name: '20 dias antes' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('marca recorrência importante na hora e mostra falha', async () => {
    renderPage();
    await userEvent.click(await screen.findByRole('switch', { name: /DAS/ }));
    await waitFor(() => expect(alertasApi.recorrencias.definirAviso).toHaveBeenCalledWith('r1', true));

    vi.mocked(alertasApi.recorrencias.definirAviso).mockRejectedValueOnce(new Error('falhou'));
    await userEvent.click(screen.getByRole('switch', { name: /DAS/ }));
    expect(await screen.findByText(/Não foi possível salvar/)).toBeInTheDocument();
  });

  it('desativar o tipo esconde os canais', async () => {
    renderPage();
    await userEvent.click(await screen.findByRole('switch', { name: /Contas vencidas não pagas/ }));
    expect(screen.queryByRole('checkbox', { name: 'Contas vencidas não pagas: Push' })).not.toBeInTheDocument();
  });

  it('erro ao carregar mostra a mensagem', async () => {
    vi.mocked(alertasApi.preferencias.obter).mockRejectedValue(new Error('x'));
    renderPage();
    expect(await screen.findByText('Erro ao carregar configurações')).toBeInTheDocument();
  });

  it('ativar e desativar o push registra e remove a inscrição deste navegador', async () => {
    instalarPushNoNavegador();
    vi.mocked(alertasApi.push.listarSubscriptions).mockResolvedValue([{ id: 's1', endpoint: 'https://push.exemplo.com/1', ativo: true }]);
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Ativar' }));
    await waitFor(() => expect(alertasApi.push.registrarSubscription).toHaveBeenCalledWith({
      endpoint: 'https://push.exemplo.com/1',
      p256dh: 'chave-p256dh',
      auth: 'chave-auth'
    }));
    expect(notify).toHaveBeenCalledWith('success', 'Push ativado', expect.any(String));

    await userEvent.click(await screen.findByRole('button', { name: 'Desativar' }));
    await waitFor(() => expect(alertasApi.push.removerSubscription).toHaveBeenCalledWith('s1'));
  });

  it('sem suporte a push, orienta a instalar o app no iPhone/iPad', async () => {
    renderPage();
    expect(await screen.findByText(/No iPhone ou iPad, instale o app na tela de início/)).toBeInTheDocument();
  });
});
