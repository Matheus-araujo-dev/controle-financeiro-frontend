import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AlertasConfigPage } from './AlertasConfigPage';
import { alertasApi } from '../../services/http/alertas-api';
import { notify } from '../../store/notification-store';
import type { ConfiguracaoNotificacao } from '../../types/alertas';

vi.mock('../../store/notification-store', () => ({ notify: vi.fn() }));

vi.mock('../../services/http/alertas-api', () => ({
  alertasApi: {
    configuracao: { obter: vi.fn(), salvar: vi.fn() },
    push: {
      obterVapidKey: vi.fn(),
      listarSubscriptions: vi.fn(),
      registrarSubscription: vi.fn(),
      removerSubscription: vi.fn()
    }
  }
}));

const configuracao: ConfiguracaoNotificacao = {
  emailAtivo: false,
  emailDestinatario: null,
  emailVencimento: true,
  emailDiasAntecedencia: 3,
  emailLimiteCategoria: false,
  pushAtivo: false,
  pushVencimento: true,
  pushDiasAntecedencia: 1,
  pushLimiteCategoria: false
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

describe('AlertasConfigPage (BUG-35)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(alertasApi.configuracao.obter).mockResolvedValue(configuracao);
    vi.mocked(alertasApi.configuracao.salvar).mockImplementation(async (payload) => payload);
    vi.mocked(alertasApi.push.obterVapidKey).mockResolvedValue({ publicKey: 'AAAA' });
    vi.mocked(alertasApi.push.listarSubscriptions).mockResolvedValue([]);
    vi.mocked(alertasApi.push.registrarSubscription).mockResolvedValue({ id: 's1', endpoint: 'https://push.exemplo.com/1' } as never);
  });

  afterEach(() => removerPushDoNavegador());

  it('ativar o push já salva pushAtivo no servidor, sem depender de "Salvar configurações"', async () => {
    instalarPushNoNavegador();
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Ativar' }));

    await waitFor(() =>
      expect(alertasApi.configuracao.salvar).toHaveBeenCalledWith(expect.objectContaining({ pushAtivo: true }))
    );
    expect(alertasApi.push.registrarSubscription).toHaveBeenCalledWith({
      endpoint: 'https://push.exemplo.com/1',
      p256dh: 'chave-p256dh',
      auth: 'chave-auth'
    });
    expect(notify).toHaveBeenCalledWith('success', 'Push ativado', expect.any(String));
  });

  it('desativar o push também salva pushAtivo = false', async () => {
    instalarPushNoNavegador();
    vi.mocked(alertasApi.configuracao.obter).mockResolvedValue({ ...configuracao, pushAtivo: true });
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Ativar' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Desativar' }));

    await waitFor(() =>
      expect(alertasApi.configuracao.salvar).toHaveBeenLastCalledWith(expect.objectContaining({ pushAtivo: false }))
    );
  });

  it('não salva alertas por e-mail sem um e-mail destinatário válido', async () => {
    renderPage();
    await userEvent.click(await screen.findByRole('switch', { name: /Ativar alertas por e-mail/ }));
    await userEvent.type(screen.getByLabelText('E-mail destinatário'), 'invalido');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar configurações' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Informe um e-mail válido.');
    expect(alertasApi.configuracao.salvar).not.toHaveBeenCalled();

    await userEvent.clear(screen.getByLabelText('E-mail destinatário'));
    await userEvent.type(screen.getByLabelText('E-mail destinatário'), 'eu@exemplo.com');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar configurações' }));
    await waitFor(() =>
      expect(alertasApi.configuracao.salvar).toHaveBeenCalledWith(expect.objectContaining({ emailAtivo: true, emailDestinatario: 'eu@exemplo.com' }))
    );
  });

  it('sem suporte a push, orienta a instalar o app no iPhone/iPad', async () => {
    renderPage();
    expect(await screen.findByText(/No iPhone ou iPad, instale o app na tela de início/)).toBeInTheDocument();
  });
});
