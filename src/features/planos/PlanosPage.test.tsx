import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { planosApi } from '../../services/http/planos-api';
import { cadastrosApi } from '../../services/http/cadastros-api';
import { notify } from '../../store/notification-store';
import { PlanosPage } from './PlanosPage';

vi.mock('../../store/notification-store', () => ({ notify: vi.fn() }));

vi.mock('../../services/http/planos-api', () => ({
  planosApi: {
    listar: vi.fn(),
    criar: vi.fn(),
    atualizar: vi.fn(),
    adiantarParcela: vi.fn(),
    retirarDinheiro: vi.fn(),
    cancelar: vi.fn()
  }
}));

vi.mock('../../services/http/cadastros-api', () => ({
  cadastrosApi: {
    contasBancarias: { listar: vi.fn() },
    formasPagamento: { listar: vi.fn() },
    pessoas: { listar: vi.fn() },
    contasGerenciais: { listar: vi.fn() }
  }
}));

function createQC() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
}

function renderPage() {
  return render(
    <MemoryRouter>
      <QueryClientProvider client={createQC()}>
        <PlanosPage />
      </QueryClientProvider>
    </MemoryRouter>
  );
}

const basePlano = {
  id: 'p1',
  nome: 'Reserva Emergência',
  descricao: 'Fundo para emergências',
  valorMensal: 500,
  numParcelas: 12,
  contaBancariaCaixaId: 'cb1',
  contaBancariaNome: 'Nubank',
  formaPagamentoId: null,
  recebedorId: null,
  contaGerencialId: null,
  parcelasPagas: 6,
  totalRetirado: 0,
  valorTotal: 6000,
  totalAcumulado: 3000,
  concluido: false,
  cancelado: false,
  createdAtUtc: '2026-01-01T00:00:00Z'
};

const pagedResponse = (items: typeof basePlano[]) => ({
  items,
  page: 1,
  pageSize: 50,
  totalItems: items.length,
  totalPages: 1
});

const emptyPagedResponse = { items: [], page: 1, pageSize: 200, totalItems: 0, totalPages: 0 };

const contasResponse = {
  items: [{ id: 'cb1', nome: 'Nubank', ativo: true }],
  page: 1, pageSize: 200, totalItems: 1, totalPages: 1
};

describe('PlanosPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(planosApi.adiantarParcela).mockResolvedValue(basePlano);
    vi.mocked(planosApi.cancelar).mockResolvedValue(basePlano);
    vi.mocked(planosApi.criar).mockResolvedValue(basePlano);
    vi.mocked(planosApi.atualizar).mockResolvedValue(basePlano);
    vi.mocked(planosApi.retirarDinheiro).mockResolvedValue(basePlano);
    vi.mocked(cadastrosApi.contasBancarias.listar).mockResolvedValue(contasResponse as never);
    vi.mocked(cadastrosApi.formasPagamento.listar).mockResolvedValue(emptyPagedResponse as never);
    vi.mocked(cadastrosApi.pessoas.listar).mockResolvedValue(emptyPagedResponse as never);
    vi.mocked(cadastrosApi.contasGerenciais.listar).mockResolvedValue(emptyPagedResponse as never);
  });

  it('renders loading state', () => {
    vi.mocked(planosApi.listar).mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(screen.getByText(/Carregando planos/)).toBeInTheDocument();
  });

  it('renders error state', async () => {
    vi.mocked(planosApi.listar).mockRejectedValue(new Error('Falha de rede'));
    renderPage();
    expect(await screen.findByText(/Erro ao carregar planos/)).toBeInTheDocument();
  });

  it('renders empty state and open create modal', async () => {
    vi.mocked(planosApi.listar).mockResolvedValue(pagedResponse([]));
    renderPage();
    expect(await screen.findByText(/Nenhum plano encontrado/)).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: /Novo plano/i })[0]);
    expect(screen.getByText('Novo plano de poupança')).toBeInTheDocument();
    // UX-M-05/UX-M-14: diálogo nomeado, rolável em tela baixa e com "Fechar" acessível de 44 px.
    const dialog = screen.getByRole('dialog', { name: 'Novo plano de poupança' });
    expect(dialog.className).toContain('max-h-[90dvh]');
    expect(dialog.className).toContain('overflow-y-auto');
    expect(screen.getByRole('button', { name: 'Fechar' }).className).toContain('h-11');
  });

  it('busca todas as páginas: o 51º plano aparece na lista (BUG-20)', async () => {
    vi.mocked(planosApi.listar).mockImplementation(async ({ page }) => (
      page === 1
        ? { ...pagedResponse([basePlano]), totalItems: 2, totalPages: 2 }
        : { ...pagedResponse([{ ...basePlano, id: 'p51', nome: 'Plano 51' }]), page: 2, totalItems: 2, totalPages: 2 }
    ));
    renderPage();
    expect(await screen.findByText('Plano 51')).toBeInTheDocument();
    expect(screen.getByText('Reserva Emergência')).toBeInTheDocument();
  });

  it('renders the shared plan list with progress and operational actions)', async () => {
    vi.mocked(planosApi.listar).mockResolvedValue(pagedResponse([basePlano]));
    renderPage();
    expect(await screen.findByText('Reserva Emergência')).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Planos de poupança' })).toBeVisible();
    expect(screen.getByText('Ativo')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Adiantar parcela/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Retirar/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Editar/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cancelar/i })).toBeInTheDocument();
  });

  it('renders completed plan (getStatusBadge concluido, no action buttons)', async () => {
    vi.mocked(planosApi.listar).mockResolvedValue(pagedResponse([{ ...basePlano, concluido: true }]));
    renderPage();
    expect(await screen.findByText('Concluído')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Adiantar parcela/i })).not.toBeInTheDocument();
  });

  it('renders cancelled plan (getStatusBadge cancelado, no action buttons)', async () => {
    vi.mocked(planosApi.listar).mockResolvedValue(pagedResponse([{ ...basePlano, cancelado: true }]));
    renderPage();
    expect(await screen.findByText('Cancelado')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Adiantar parcela/i })).not.toBeInTheDocument();
  });

  it('renders plan without Retirar when totalAcumulado=0', async () => {
    vi.mocked(planosApi.listar).mockResolvedValue(pagedResponse([{ ...basePlano, totalAcumulado: 0 }]));
    renderPage();
    await screen.findByText('Reserva Emergência');
    expect(screen.queryByRole('button', { name: /Retirar/i })).not.toBeInTheDocument();
  });

  it('pede confirmação com valor e conta antes de adiantar a parcela', async () => {
    vi.mocked(planosApi.listar).mockResolvedValue(pagedResponse([basePlano]));
    renderPage();
    await screen.findByText('Reserva Emergência');
    await userEvent.click(screen.getByRole('button', { name: /Adiantar parcela/i }));

    const dialog = await screen.findByRole('dialog', { name: /Adiantar parcela/i });
    expect(planosApi.adiantarParcela).not.toHaveBeenCalled();
    expect(within(dialog).getByText(/R\$\s?500,00/)).toBeInTheDocument();
    expect(within(dialog).getByText(/Nubank/)).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Adiantar parcela' }));
    await waitFor(() => expect(planosApi.adiantarParcela).toHaveBeenCalledWith('p1'));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('success', 'Parcela adiantada', expect.stringContaining('Reserva Emergência')));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /Adiantar parcela/i })).not.toBeInTheDocument());
  });

  it('não adianta a parcela quando a confirmação é dispensada', async () => {
    vi.mocked(planosApi.listar).mockResolvedValue(pagedResponse([basePlano]));
    renderPage();
    await screen.findByText('Reserva Emergência');
    await userEvent.click(screen.getByRole('button', { name: /Adiantar parcela/i }));

    const dialog = await screen.findByRole('dialog', { name: /Adiantar parcela/i });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Voltar' }));

    expect(screen.queryByRole('dialog', { name: /Adiantar parcela/i })).not.toBeInTheDocument();
    expect(planosApi.adiantarParcela).not.toHaveBeenCalled();
  });

  it('mostra o motivo quando a API recusa o adiantamento', async () => {
    vi.mocked(planosApi.listar).mockResolvedValue(pagedResponse([basePlano]));
    vi.mocked(planosApi.adiantarParcela).mockRejectedValue(new Error('Plano já concluído.'));
    renderPage();
    await screen.findByText('Reserva Emergência');
    await userEvent.click(screen.getByRole('button', { name: /Adiantar parcela/i }));
    const dialog = await screen.findByRole('dialog', { name: /Adiantar parcela/i });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Adiantar parcela' }));

    await waitFor(() => expect(notify).toHaveBeenCalledWith('error', 'Não foi possível adiantar a parcela', 'Plano já concluído.'));
    expect(notify).not.toHaveBeenCalledWith('success', expect.anything(), expect.anything());
  });

  it('cancela o plano só depois da confirmação no diálogo', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm');
    vi.mocked(planosApi.listar).mockResolvedValue(pagedResponse([basePlano]));
    renderPage();
    await screen.findByText('Reserva Emergência');
    await userEvent.click(screen.getByRole('button', { name: /Cancelar/i }));

    const dialog = await screen.findByRole('dialog', { name: /Cancelar plano/i });
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(planosApi.cancelar).not.toHaveBeenCalled();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar plano' }));
    await waitFor(() => expect(planosApi.cancelar).toHaveBeenCalledWith('p1'));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('success', 'Plano cancelado', expect.stringContaining('Reserva Emergência')));
    confirmSpy.mockRestore();
  });

  it('mostra o motivo quando a API recusa o cancelamento', async () => {
    vi.mocked(planosApi.listar).mockResolvedValue(pagedResponse([basePlano]));
    vi.mocked(planosApi.cancelar).mockRejectedValue(new Error('Plano com retirada pendente.'));
    renderPage();
    await screen.findByText('Reserva Emergência');
    await userEvent.click(screen.getByRole('button', { name: /Cancelar/i }));
    const dialog = await screen.findByRole('dialog', { name: /Cancelar plano/i });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar plano' }));

    await waitFor(() => expect(notify).toHaveBeenCalledWith('error', 'Não foi possível cancelar o plano', 'Plano com retirada pendente.'));
  });

  it('opens edit modal when Editar is clicked', async () => {
    vi.mocked(planosApi.listar).mockResolvedValue(pagedResponse([basePlano]));
    renderPage();
    await screen.findByText('Reserva Emergência');
    await userEvent.click(screen.getByRole('button', { name: /Editar/i }));
    expect(screen.getByText('Editar plano')).toBeInTheDocument();
  });

  it('opens retirada modal when Retirar is clicked', async () => {
    vi.mocked(planosApi.listar).mockResolvedValue(pagedResponse([basePlano]));
    renderPage();
    await screen.findByText('Reserva Emergência');
    await userEvent.click(screen.getByRole('button', { name: /Retirar/i }));
    expect(screen.getByText('Retirar do plano')).toBeInTheDocument();
  });

  it('submits create plan form via PlanoModal', async () => {
    vi.mocked(planosApi.listar).mockResolvedValue(pagedResponse([]));
    renderPage();
    await screen.findByText(/Nenhum plano encontrado/);
    await userEvent.click(screen.getAllByRole('button', { name: /Novo plano/i })[0]);
    expect(screen.getByText('Novo plano de poupança')).toBeInTheDocument();
    await userEvent.type(screen.getByPlaceholderText('Ex: Reserva de emergência'), 'Meu Plano');
    await userEvent.type(screen.getByPlaceholderText('12'), '12');
    // Open the conta bancaria combo box to see loaded options
    await userEvent.click(screen.getByPlaceholderText('Selecione a conta destino'));
    expect(await screen.findByText('Nubank')).toBeInTheDocument();
  });

  it('toggles show-cancelados filter', async () => {
    vi.mocked(planosApi.listar).mockResolvedValue(pagedResponse([]));
    renderPage();
    await screen.findByText(/Nenhum plano encontrado/);
    await userEvent.click(screen.getByRole('button', { name: /Ver cancelados/i }));
    await waitFor(() =>
      expect(planosApi.listar).toHaveBeenLastCalledWith(
        expect.objectContaining({ cancelado: undefined })
      )
    );
  });

  it('shows plan with progress bar at 80%+ (warning color branch)', async () => {
    const planoQuaseCompleto = { ...basePlano, parcelasPagas: 10, numParcelas: 12 };
    vi.mocked(planosApi.listar).mockResolvedValue(pagedResponse([planoQuaseCompleto]));
    renderPage();
    await screen.findByText('Reserva Emergência');
    expect(screen.getByText('83%')).toBeInTheDocument();
  });

  it('clicks Criar primeiro plano button in empty state to open modal', async () => {
    vi.mocked(planosApi.listar).mockResolvedValue(pagedResponse([]));
    renderPage();
    await screen.findByText(/Nenhum plano encontrado/);
    await userEvent.click(screen.getByRole('button', { name: /Criar primeiro plano/i }));
    expect(screen.getByText('Novo plano de poupança')).toBeInTheDocument();
  });

  it('submits create PlanoModal and calls planosApi.criar', async () => {
    vi.mocked(planosApi.listar).mockResolvedValue(pagedResponse([]));
    renderPage();
    await screen.findByText(/Nenhum plano encontrado/);
    await userEvent.click(screen.getAllByRole('button', { name: /Novo plano/i })[0]);

    await userEvent.type(screen.getByPlaceholderText('Ex: Reserva de emergência'), 'Meu Plano Novo');
    await userEvent.type(screen.getByPlaceholderText('12'), '6');
    await userEvent.type(screen.getByPlaceholderText('R$ 0,00'), '300');

    await userEvent.click(screen.getByPlaceholderText('Selecione a conta destino'));
    await userEvent.click(await screen.findByText('Nubank'));

    const createBtn = screen.getByRole('button', { name: /Criar plano/i });
    expect(createBtn).not.toBeDisabled();
    await userEvent.click(createBtn);

    await waitFor(() =>
      expect(planosApi.criar).toHaveBeenCalledWith(
        expect.objectContaining({ nome: 'Meu Plano Novo', valorMensal: 300, numParcelas: 6 })
      )
    );
  }, 20000);

  it('shows error message when planosApi.criar fails', async () => {
    vi.mocked(planosApi.listar).mockResolvedValue(pagedResponse([]));
    vi.mocked(planosApi.criar).mockRejectedValue(new Error('Saldo insuficiente'));
    renderPage();
    await screen.findByText(/Nenhum plano encontrado/);
    await userEvent.click(screen.getAllByRole('button', { name: /Novo plano/i })[0]);

    await userEvent.type(screen.getByPlaceholderText('Ex: Reserva de emergência'), 'Plano com Erro');
    await userEvent.type(screen.getByPlaceholderText('12'), '12');
    await userEvent.type(screen.getByPlaceholderText('R$ 0,00'), '500');
    await userEvent.click(screen.getByPlaceholderText('Selecione a conta destino'));
    await userEvent.click(await screen.findByText('Nubank'));

    await userEvent.click(screen.getByRole('button', { name: /Criar plano/i }));
    expect(await screen.findByText('Saldo insuficiente')).toBeInTheDocument();
  }, 20000);

  it('submits edit PlanoModal and calls planosApi.atualizar', async () => {
    vi.mocked(planosApi.listar).mockResolvedValue(pagedResponse([basePlano]));
    renderPage();
    await screen.findByText('Reserva Emergência');
    await userEvent.click(screen.getByRole('button', { name: /Editar/i }));

    expect(screen.getByText('Editar plano')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Salvar alterações/i }));

    await waitFor(() =>
      expect(planosApi.atualizar).toHaveBeenCalledWith('p1', expect.objectContaining({ nome: 'Reserva Emergência' }))
    );
  }, 15000);

  it('shows error when planosApi.atualizar fails', async () => {
    vi.mocked(planosApi.listar).mockResolvedValue(pagedResponse([basePlano]));
    vi.mocked(planosApi.atualizar).mockRejectedValue(new Error('Falha ao editar'));
    renderPage();
    await screen.findByText('Reserva Emergência');
    await userEvent.click(screen.getByRole('button', { name: /Editar/i }));
    await userEvent.click(screen.getByRole('button', { name: /Salvar alterações/i }));
    expect(await screen.findByText('Falha ao editar')).toBeInTheDocument();
  }, 15000);

  it('submits RetiradaModal and calls planosApi.retirarDinheiro', async () => {
    vi.mocked(planosApi.listar).mockResolvedValue(pagedResponse([basePlano]));
    renderPage();
    await screen.findByText('Reserva Emergência');
    await userEvent.click(screen.getByRole('button', { name: /Retirar/i }));

    const valorInput = screen.getByPlaceholderText('Valor a retirar');
    await userEvent.type(valorInput, '200');
    await userEvent.tab();

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^Retirar$/i })).not.toBeDisabled()
    );
    await userEvent.click(screen.getByRole('button', { name: /^Retirar$/i }));

    await waitFor(() => expect(planosApi.retirarDinheiro).toHaveBeenCalledWith('p1', 200));
  }, 15000);

  it('shows error when planosApi.retirarDinheiro fails', async () => {
    vi.mocked(planosApi.listar).mockResolvedValue(pagedResponse([basePlano]));
    vi.mocked(planosApi.retirarDinheiro).mockRejectedValue(new Error('Valor excede saldo'));
    renderPage();
    await screen.findByText('Reserva Emergência');
    await userEvent.click(screen.getByRole('button', { name: /Retirar/i }));

    const valorInput = screen.getByPlaceholderText('Valor a retirar');
    await userEvent.type(valorInput, '5000');
    await userEvent.tab();

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^Retirar$/i })).not.toBeDisabled()
    );
    await userEvent.click(screen.getByRole('button', { name: /^Retirar$/i }));
    expect(await screen.findByText('Valor excede saldo')).toBeInTheDocument();
  }, 15000);
});
