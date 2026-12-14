import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AxiosError, type AxiosResponse } from 'axios';
import { WhatsappVinculoPage } from './WhatsappVinculoPage';
import { agenteApi } from '../../services/http/agente-api';
import { notify } from '../../store/notification-store';
import { useAuthStore } from '../../store/auth-store';
import type { AuthUser } from '../../types/auth';

vi.mock('../../services/http/agente-api', () => ({
  agenteApi: {
    obterStatusWhatsapp: vi.fn(),
    obterAlertasWhatsapp: vi.fn(),
    registrarWhatsapp: vi.fn(),
    desativarWhatsapp: vi.fn(),
    salvarAlertasWhatsapp: vi.fn(),
    obterQrWhatsapp: vi.fn()
  }
}));

vi.mock('../../store/notification-store', () => ({ notify: vi.fn() }));

const TELEFONE = '5531999998888';
const semVinculo = { telefone: null, ativo: false, verificadoEm: null };
const pendente = { telefone: TELEFONE, ativo: false, verificadoEm: null, verificacaoPendente: true };
const ativo = { telefone: TELEFONE, ativo: true, verificadoEm: '2026-12-12T10:00:00Z', verificacaoPendente: false };

function usuario(papel: string): AuthUser {
  return { userId: 'u-1', displayName: 'Ana', workspace: { id: 'w-1', nome: 'Casa', papel } };
}

function erroHttp(status: number, data: unknown = {}) {
  return new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, { status, data } as AxiosResponse);
}

function renderPage(retry: number | false = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry, retryDelay: 0, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <WhatsappVinculoPage />
    </QueryClientProvider>
  );
}

describe('WhatsappVinculoPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ currentUser: usuario('Administrador') });
    vi.mocked(agenteApi.obterStatusWhatsapp).mockResolvedValue(semVinculo);
    vi.mocked(agenteApi.obterAlertasWhatsapp).mockResolvedValue({
      receberVencimento: true,
      diasAntecedenciaVencimento: 3,
      receberLimiteCategoria: false,
      receberLimiteResponsavel: false
    });
    vi.mocked(agenteApi.obterQrWhatsapp).mockResolvedValue({ status: 'connected', qr: null });
  });

  afterEach(() => {
    useAuthStore.setState({ currentUser: null, token: null });
  });

  it('não emite avisos de depreciação do antd (CC-08)', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    renderPage();
    expect(await screen.findByText('Como funciona')).toBeInTheDocument();
    const mensagens = [...errorSpy.mock.calls, ...warnSpy.mock.calls].map((args) => args.join(' '));
    expect(mensagens.filter((m) => /deprecated/i.test(m))).toEqual([]);
    errorSpy.mockRestore();
    warnSpy.mockRestore();
  });

  describe('vínculo com confirmação por código', () => {
    it('ao salvar o número avisa que o código foi enviado, sem dizer que já está vinculado', async () => {
      vi.mocked(agenteApi.registrarWhatsapp).mockResolvedValue(pendente);
      renderPage();

      const campo = await screen.findByPlaceholderText('+55 (31) 99999-8888');
      await userEvent.type(campo, TELEFONE);
      expect(campo).toHaveValue('+55 (31) 99999-8888');
      await userEvent.click(screen.getByRole('button', { name: /Vincular WhatsApp/i }));

      expect(await screen.findByText('Aguardando confirmação')).toBeInTheDocument();
      expect(agenteApi.registrarWhatsapp).toHaveBeenCalledWith({ telefone: TELEFONE });
      expect(notify).toHaveBeenCalledWith('success', expect.stringMatching(/Enviamos um código/i));
      expect(notify).not.toHaveBeenCalledWith('success', 'WhatsApp vinculado com sucesso.');
      expect(screen.queryByText(/Vinculado em/)).not.toBeInTheDocument();
      // S30: o reenvio fica em contagem regressiva logo depois de um código enviado.
      expect(screen.getByRole('button', { name: /Reenviar em \d+ s/ })).toBeDisabled();
    });

    it('enquanto a verificação está pendente mostra a instrução, a validade e o reenvio', async () => {
      vi.mocked(agenteApi.obterStatusWhatsapp).mockResolvedValue(pendente);
      renderPage();

      expect(await screen.findByText('Aguardando confirmação')).toBeInTheDocument();
      expect(screen.getByText(/Responda .*código.* na conversa com o bot/i)).toBeInTheDocument();
      expect(screen.getByText(/15 minutos/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Reenviar código/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Já confirmei/i })).toBeInTheDocument();
      expect(screen.queryByText(/Vinculado em/)).not.toBeInTheDocument();
    });

    it('reenvia o código para o número pendente', async () => {
      vi.mocked(agenteApi.obterStatusWhatsapp).mockResolvedValue(pendente);
      vi.mocked(agenteApi.registrarWhatsapp).mockResolvedValue(pendente);
      renderPage();

      await userEvent.click(await screen.findByRole('button', { name: /Reenviar código/i }));

      await waitFor(() => expect(agenteApi.registrarWhatsapp).toHaveBeenCalledWith({ telefone: TELEFONE }));
      expect(notify).toHaveBeenCalledWith('success', expect.stringMatching(/novo código/i));
    });

    it('explica a espera quando o reenvio é recusado antes de um minuto', async () => {
      vi.mocked(agenteApi.obterStatusWhatsapp).mockResolvedValue(pendente);
      vi.mocked(agenteApi.registrarWhatsapp).mockRejectedValue(
        erroHttp(400, {
          message: 'Um ou mais campos são inválidos.',
          errors: { telefone: ['Aguarde um minuto antes de pedir um novo código.'] }
        })
      );
      renderPage();

      await userEvent.click(await screen.findByRole('button', { name: /Reenviar código/i }));

      expect(await screen.findByText('Aguarde um minuto antes de pedir um novo código.')).toBeInTheDocument();
      expect(screen.getByText('Aguardando confirmação')).toBeInTheDocument();
    });

    it('"Já confirmei" consulta de novo e passa a mostrar o vínculo ativo', async () => {
      vi.mocked(agenteApi.obterStatusWhatsapp).mockResolvedValueOnce(pendente).mockResolvedValue(ativo);
      renderPage();

      await userEvent.click(await screen.findByRole('button', { name: /Já confirmei/i }));

      expect(await screen.findByText(/Vinculado em/)).toBeInTheDocument();
      expect(screen.queryByText('Aguardando confirmação')).not.toBeInTheDocument();
      expect(notify).toHaveBeenCalledWith('success', expect.stringMatching(/confirmado/i));
    });

    it('"Já confirmei" avisa quando a confirmação ainda não chegou', async () => {
      vi.mocked(agenteApi.obterStatusWhatsapp).mockResolvedValue(pendente);
      renderPage();

      await userEvent.click(await screen.findByRole('button', { name: /Já confirmei/i }));

      await waitFor(() => expect(notify).toHaveBeenCalledWith('info', expect.stringMatching(/ainda não/i)));
      expect(screen.getByText('Aguardando confirmação')).toBeInTheDocument();
    });

    it('consulta de novo ao voltar o foco para a janela enquanto está pendente', async () => {
      vi.mocked(agenteApi.obterStatusWhatsapp).mockResolvedValueOnce(pendente).mockResolvedValue(ativo);
      renderPage();
      expect(await screen.findByText('Aguardando confirmação')).toBeInTheDocument();

      window.dispatchEvent(new Event('visibilitychange'));

      expect(await screen.findByText(/Vinculado em/)).toBeInTheDocument();
    });

    it('não consulta de novo no foco quando não há verificação pendente', async () => {
      vi.mocked(agenteApi.obterStatusWhatsapp).mockResolvedValue(ativo);
      renderPage();
      expect(await screen.findByText(/Vinculado em/)).toBeInTheDocument();

      window.dispatchEvent(new Event('visibilitychange'));
      await new Promise((resolve) => setTimeout(resolve, 30));

      expect(agenteApi.obterStatusWhatsapp).toHaveBeenCalledTimes(1);
    });

    it('salvar o número que já está confirmado não fala em código enviado', async () => {
      vi.mocked(agenteApi.obterStatusWhatsapp).mockResolvedValue(ativo);
      vi.mocked(agenteApi.registrarWhatsapp).mockResolvedValue(ativo);
      renderPage();

      await userEvent.click(await screen.findByRole('button', { name: /Atualizar número/i }));

      await waitFor(() => expect(agenteApi.registrarWhatsapp).toHaveBeenCalled());
      expect(notify).not.toHaveBeenCalledWith('success', expect.stringMatching(/código/i));
      expect(screen.getByText(/Vinculado em/)).toBeInTheDocument();
    });
  });

  describe('pareamento do bridge', () => {
    it.each(['Membro', 'Visualizador'])('%s não vê o QR nem consulta o endpoint', async (papel) => {
      useAuthStore.setState({ currentUser: usuario(papel) });
      vi.mocked(agenteApi.obterQrWhatsapp).mockResolvedValue({ status: 'qr', qr: null });
      renderPage();

      expect(await screen.findByText(/Somente administradores podem parear/i)).toBeInTheDocument();
      expect(screen.queryByText('Parear WhatsApp')).not.toBeInTheDocument();
      expect(screen.queryByText(/Aguardando QR code/i)).not.toBeInTheDocument();
      expect(agenteApi.obterQrWhatsapp).not.toHaveBeenCalled();
    });

    it('administrador vê o bloco de pareamento', async () => {
      vi.mocked(agenteApi.obterQrWhatsapp).mockResolvedValue({ status: 'qr', qr: 'data:image/png;base64,AAAA' });
      renderPage();

      expect(await screen.findByText('Parear WhatsApp')).toBeInTheDocument();
      expect(screen.getByAltText('QR Code do WhatsApp')).toBeInTheDocument();
    });

    it('403 do QR vira aviso de administrador, sem repetir a requisição', async () => {
      vi.mocked(agenteApi.obterQrWhatsapp).mockRejectedValue(
        erroHttp(403, { code: 'PERMISSAO_INSUFICIENTE', message: 'Apenas os administradores da instalação podem parear o WhatsApp.' })
      );
      renderPage(2);

      expect(await screen.findByText(/Somente administradores podem parear/i)).toBeInTheDocument();
      expect(screen.queryByText(/Aguardando QR code/i)).not.toBeInTheDocument();
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(agenteApi.obterQrWhatsapp).toHaveBeenCalledTimes(1);
    });

    it('429 do QR pede para aguardar e só tenta de novo quando a pessoa pede', async () => {
      vi.mocked(agenteApi.obterQrWhatsapp).mockRejectedValue(erroHttp(429, { title: 'Too Many Requests' }));
      renderPage(2);

      expect(await screen.findByText('Muitas consultas ao pareamento')).toBeInTheDocument();
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(agenteApi.obterQrWhatsapp).toHaveBeenCalledTimes(1);

      await userEvent.click(screen.getByRole('button', { name: /Tentar novamente/i }));
      await waitFor(() => expect(agenteApi.obterQrWhatsapp).toHaveBeenCalledTimes(2));
    });
  });
});
