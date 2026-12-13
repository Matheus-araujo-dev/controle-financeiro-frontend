import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { QueryClientProvider } from '@tanstack/react-query';
import { createTestQueryClient } from '../../test/query-helpers';
import { ConvitesRecebidos } from './ConvitesRecebidos';
import { useNotificationStore } from '../../store/notification-store';

const listarConvitesRecebidos = vi.hoisted(() => vi.fn());
const aceitarConviteRecebido = vi.hoisted(() => vi.fn());
vi.mock('./familia-api', () => ({ listarConvitesRecebidos, aceitarConviteRecebido }));

const convites = [
  { id: 'c1', familiaId: 'fam-casa', nomeFamilia: 'Casa da Praia', papel: 'Membro', expiraEmUtc: '2026-12-20T12:00:00Z' },
  { id: 'c2', familiaId: 'fam-pais', nomeFamilia: 'Pais', papel: 'Visualizador', expiraEmUtc: '2026-12-22T12:00:00Z' }
];

function httpError(status: number, message?: string) {
  const config = { headers: {}, method: 'post' } as InternalAxiosRequestConfig;
  return new AxiosError(`Request failed with status code ${status}`, 'ERR_BAD_REQUEST', config, undefined, {
    data: message ? { code: 'X', message, errors: {}, traceId: 't' } : '',
    status,
    statusText: '',
    headers: {},
    config
  });
}

function renderConvites(props: Partial<Parameters<typeof ConvitesRecebidos>[0]> = {}) {
  const onAceito = vi.fn();
  const onIrParaEspaco = vi.fn();
  render(<ConvitesRecebidos onAceito={onAceito} onIrParaEspaco={onIrParaEspaco} {...props} />);
  return { onAceito, onIrParaEspaco };
}

async function abrirLista() {
  await userEvent.click(await screen.findByRole('button', { name: /convites recebidos/i }));
  return screen.findByRole('dialog');
}

describe('ConvitesRecebidos (SEG-22)', () => {
  beforeEach(() => {
    listarConvitesRecebidos.mockReset();
    aceitarConviteRecebido.mockReset();
    useNotificationStore.getState().clear();
  });

  it('não mostra nada quando não há convites', async () => {
    listarConvitesRecebidos.mockResolvedValue([]);
    const { container } = render(<ConvitesRecebidos />);
    await waitFor(() => expect(listarConvitesRecebidos).toHaveBeenCalledTimes(1));
    expect(container).toBeEmptyDOMElement();
  });

  it('não mostra nada quando a consulta falha (aviso em segundo plano)', async () => {
    listarConvitesRecebidos.mockRejectedValue(httpError(500));
    const { container } = render(<ConvitesRecebidos />);
    await waitFor(() => expect(listarConvitesRecebidos).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it('mostra o aviso com a quantidade e lista os convites com espaço, papel e validade', async () => {
    listarConvitesRecebidos.mockResolvedValue(convites);
    renderConvites();

    const aviso = await screen.findByRole('button', { name: 'Convites recebidos (2)' });
    expect(within(aviso).getByText('2')).toBeInTheDocument();

    const dialog = await abrirLista();
    expect(within(dialog).getByText('Casa da Praia')).toBeInTheDocument();
    expect(within(dialog).getByText(/Membro · expira em 20\/12\/2026/)).toBeInTheDocument();
    expect(within(dialog).getByText('Pais')).toBeInTheDocument();
    expect(within(dialog).getAllByRole('button', { name: /^Aceitar convite/ })).toHaveLength(2);
  });

  it('aceita o convite, avisa quem usa a lista e oferece ir para o espaço', async () => {
    listarConvitesRecebidos.mockResolvedValue(convites);
    aceitarConviteRecebido.mockResolvedValue({ id: 'fam-casa', nome: 'Casa da Praia', meuPapel: 'Membro', membros: [], convitesPendentes: [] });
    const { onAceito, onIrParaEspaco } = renderConvites();

    const dialog = await abrirLista();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Aceitar convite para Casa da Praia' }));

    await waitFor(() => expect(aceitarConviteRecebido).toHaveBeenCalledWith('c1'));
    expect(onAceito).toHaveBeenCalledWith(convites[0]);
    expect(useNotificationStore.getState().queue[0]).toMatchObject({ level: 'success', title: 'Convite aceito' });
    // O aviso passa a contar só o convite que falta.
    expect(screen.getByRole('button', { name: 'Convites recebidos (1)' })).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Ir para Casa da Praia' }));
    expect(onIrParaEspaco).toHaveBeenCalledWith('fam-casa');
  });

  it('convite expirado ou revogado (404) sai da lista com a mensagem do servidor', async () => {
    listarConvitesRecebidos.mockResolvedValue([convites[0]]);
    aceitarConviteRecebido.mockRejectedValue(httpError(404, 'Convite inválido ou expirado.'));
    const { onAceito } = renderConvites();

    const dialog = await abrirLista();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Aceitar convite para Casa da Praia' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Convite inválido ou expirado.');
    expect(within(dialog).queryByRole('button', { name: /^Aceitar convite/ })).not.toBeInTheDocument();
    expect(onAceito).not.toHaveBeenCalled();
  });

  it('outros erros (ex.: limite de espaços, 429) mantêm o convite para nova tentativa', async () => {
    listarConvitesRecebidos.mockResolvedValue([convites[0]]);
    aceitarConviteRecebido
      .mockRejectedValueOnce(httpError(400, 'Limite de espaços atingido.'))
      .mockResolvedValueOnce({ id: 'fam-casa', nome: 'Casa da Praia', meuPapel: 'Membro', membros: [], convitesPendentes: [] });
    const { onAceito } = renderConvites();

    const dialog = await abrirLista();
    const aceitar = within(dialog).getByRole('button', { name: 'Aceitar convite para Casa da Praia' });
    await userEvent.click(aceitar);

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Limite de espaços atingido.');
    expect(onAceito).not.toHaveBeenCalled();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Aceitar convite para Casa da Praia' }));
    await waitFor(() => expect(onAceito).toHaveBeenCalledWith(convites[0]));
    expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('em telas estreitas mostra uma faixa no conteúdo que também abre a lista', async () => {
    listarConvitesRecebidos.mockResolvedValue([convites[0]]);
    const faixa = document.createElement('div');
    document.body.appendChild(faixa);
    render(<ConvitesRecebidos faixaMobile={faixa} />);

    expect(await within(faixa).findByText('Você tem 1 convite para participar de um espaço.')).toBeInTheDocument();
    await userEvent.click(within(faixa).getByRole('button', { name: 'Ver' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    faixa.remove();
  });

  it('atualiza a lista de espaços da tela Família depois do aceite', async () => {
    listarConvitesRecebidos.mockResolvedValue([convites[0]]);
    aceitarConviteRecebido.mockResolvedValue({ id: 'fam-casa', nome: 'Casa da Praia', meuPapel: 'Membro', membros: [], convitesPendentes: [] });
    const client = createTestQueryClient();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    render(<QueryClientProvider client={client}><ConvitesRecebidos /></QueryClientProvider>);

    const dialog = await abrirLista();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Aceitar convite para Casa da Praia' }));
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ['participacoes'] }));
  });
});
