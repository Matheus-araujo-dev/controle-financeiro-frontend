import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { SummarySidebar } from './SummarySidebar';
import type { FinancialAccountFormApi } from './useFinancialAccountForm';

vi.mock('./ReembolsoModal', () => ({
  ReembolsoModal: ({ open, onClose, onSuccess }: { open: boolean; onClose: () => void; onSuccess: (r: unknown) => void }) =>
    open ? (
      <div role="dialog" aria-label="Gerar reembolso">
        <button onClick={onClose}>Fechar modal</button>
        <button onClick={() => onSuccess({ grupoReembolsoId: 'gr1', contasReceber: [{ id: 'cr1', pagadorId: 'p1', pagadorNome: 'Alice', valorLiquido: 500, numeroParcela: 1, quantidadeParcelas: 1, dataVencimento: '2026-08-01', descricao: 'R' }] })}>Confirmar</button>
      </div>
    ) : null,
}));

function makeMockForm(overrides: Partial<Record<string, unknown>> = {}): FinancialAccountFormApi {
  return {
    id: undefined,
    isSubmitting: false,
    actionLoading: false,
    isValid: true,
    valorLiquido: 1000,
    watchedValues: {
      valorOriginal: 1000,
      valorDesconto: 0,
      valorJuros: 0,
      valorMulta: 0,
      quantidadeParcelas: 1,
      formaPagamentoId: 'fp1',
      dataVencimento: '2026-08-01',
      dataLiquidacao: '',
    } as never,
    detailStatus: undefined,
    detailFaturaStatus: undefined,
    faturaLocked: false,
    errorMessage: undefined,
    onCancel: vi.fn(),
    cancelar: vi.fn().mockResolvedValue(undefined),
    estornar: vi.fn().mockResolvedValue(undefined),
    origemCompraPlanejadaId: undefined,
    exibeRecorrencia: false,
    savedOrigins: { ehRecorrente: false },
    saving: false,
    propagationError: undefined,
    grupoParcelamentoId: undefined,
    numeroParcela: undefined,
    totalRateios: 1000,
    pendingValues: null,
    onConfirmApenas: vi.fn().mockResolvedValue(undefined),
    onConfirmAlterarFuturas: vi.fn().mockResolvedValue(undefined),
    clearPendingScope: vi.fn(),
    contaVinculada: null,
    pendingPropagation: null,
    propagarParaVinculada: vi.fn().mockResolvedValue(undefined),
    salvarSemPropagar: vi.fn().mockResolvedValue(undefined),
    dismissPropagation: vi.fn(),
    cancelarReembolso: vi.fn().mockResolvedValue(undefined),
    control: {} as never,
    handleSubmit: vi.fn() as never,
    errors: {} as never,
    fields: [],
    append: vi.fn(),
    remove: vi.fn(),
    formaPagamentoBehavior: { ehCartao: false, baixarAutomaticamente: false } as never,
    canEdit: true,
    canAlterarFuturas: false,
    recurringStartDatePreview: null,
    automaticRecurringStartPreview: null,
    loading: false,
    cardInvoicePreview: null,
    pessoaOptions: [],
    membroOptions: [],
    formaPagamentoOptions: [],
    contaBancariaOptions: [],
    cartaoOptions: [],
    rateioOptions: [],
    setValue: vi.fn(),
    pendingDuplicateValues: null,
    duplicateItems: [],
    createDespiteDuplicate: vi.fn(),
    cancelDuplicateCheck: vi.fn(),
    pendingFaturaIndisponivelValues: null,
    faturaIndisponivelMessage: null,
    confirmarProximaFatura: vi.fn(),
    cancelarFaturaIndisponivel: vi.fn(),
    reloadPessoaOptions: vi.fn(),
    reloadResponsavelOptions: vi.fn(),
    reloadFormaPagamentoOptions: vi.fn(),
    reloadContaBancariaOptions: vi.fn(),
    reloadCartaoOptions: vi.fn(),
    reloadRateioOptions: vi.fn(),
    gerarReembolso: false,
    setGerarReembolso: vi.fn(),
    reembolsoData: null,
    clearReembolso: vi.fn(),
    ...overrides,
  } as unknown as FinancialAccountFormApi;
}

function renderSidebar(overrides: Partial<Record<string, unknown>> = {}) {
  return render(
    <MemoryRouter>
      <SummarySidebar form={makeMockForm(overrides)} />
    </MemoryRouter>
  );
}

describe('SummarySidebar', () => {
  it('renders "Confirmar" for new form (no id)', () => {
    renderSidebar();
    // Mobile footer button + desktop sidebar button
    const buttons = screen.getAllByRole('button', { name: /Confirmar/i });
    expect(buttons.length).toBeGreaterThanOrEqual(1);
  });

  it('renders "Atualizar" text for existing record', () => {
    renderSidebar({ id: 'existing-id' });
    const labels = screen.getAllByText(/Atualizar/i);
    expect(labels.length).toBeGreaterThanOrEqual(1);
  });

  it('shows conta vinculada section when contaVinculada is Receber', () => {
    renderSidebar({
      contaVinculada: {
        id: 'cv1',
        descricao: 'Reembolso Viagem',
        tipo: 'Receber',
        valorLiquido: 500,
        dataVencimento: '2026-08-15',
      },
    });
    expect(screen.getByText('Reembolso Viagem')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ver conta vinculada/i })).toBeInTheDocument();
    expect(screen.getByText(/A receber/)).toBeInTheDocument();
  });

  it('shows conta vinculada section when contaVinculada is Pagar', () => {
    renderSidebar({
      contaVinculada: {
        id: 'cv2',
        descricao: 'Despesa Vinculada',
        tipo: 'Pagar',
        valorLiquido: 200,
        dataVencimento: '2026-09-01',
      },
    });
    expect(screen.getByText('Despesa Vinculada')).toBeInTheDocument();
    expect(screen.getByText(/A pagar/)).toBeInTheDocument();
  });

  it('shows faturaLocked warning with "liquidada" when PAGA', () => {
    renderSidebar({ id: 'c1', faturaLocked: true, detailFaturaStatus: 'PAGA' });
    expect(screen.getByText(/liquidada/)).toBeInTheDocument();
  });

  it('shows faturaLocked warning with "fechada" for non-PAGA status', () => {
    renderSidebar({ id: 'c1', faturaLocked: true, detailFaturaStatus: 'FECHADA' });
    expect(screen.getByText(/fechada/)).toBeInTheDocument();
  });

  it('shows "Cancelar Título" button for PENDENTE status', () => {
    renderSidebar({ id: 'c1', detailStatus: 'PENDENTE', faturaLocked: false });
    expect(screen.getByRole('button', { name: /Cancelar Título/i })).toBeInTheDocument();
  });

  it('shows "Cancelar Título" button for VENCIDA status', async () => {
    renderSidebar({ id: 'c1', detailStatus: 'VENCIDA', faturaLocked: false });
    await userEvent.click(screen.getByRole('button', { name: /Cancelar Título/i }));
    expect(screen.getByText('Confirmar Cancelamento')).toBeInTheDocument();
  });

  it('shows "Cancelar Título" button for EM_FATURA status', () => {
    renderSidebar({ id: 'c1', detailStatus: 'EM_FATURA', faturaLocked: false });
    expect(screen.getByRole('button', { name: /Cancelar Título/i })).toBeInTheDocument();
  });

  it('opens ConfirmDialog when clicking "Cancelar Título" (simple case)', async () => {
    const cancelar = vi.fn().mockResolvedValue(undefined);
    renderSidebar({
      id: 'c1',
      detailStatus: 'PENDENTE',
      faturaLocked: false,
      cancelar,
    });
    await userEvent.click(screen.getByRole('button', { name: /Cancelar Título/i }));
    expect(screen.getByText('Confirmar Cancelamento')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sim, cancelar/i })).toBeInTheDocument();
  });

  it('calls cancelar when confirming from ConfirmDialog', async () => {
    const cancelar = vi.fn().mockResolvedValue(undefined);
    renderSidebar({
      id: 'c1',
      detailStatus: 'PENDENTE',
      faturaLocked: false,
      cancelar,
    });
    await userEvent.click(screen.getByRole('button', { name: /Cancelar Título/i }));
    await userEvent.click(screen.getByRole('button', { name: /Sim, cancelar/i }));
    await waitFor(() => expect(cancelar).toHaveBeenCalledWith(undefined));
  });

  it('dismisses ConfirmDialog on "Voltar"', async () => {
    renderSidebar({ id: 'c1', detailStatus: 'PENDENTE', faturaLocked: false });
    await userEvent.click(screen.getByRole('button', { name: /Cancelar Título/i }));
    expect(screen.getByText('Confirmar Cancelamento')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Voltar/i }));
    expect(screen.queryByText('Confirmar Cancelamento')).not.toBeInTheDocument();
  });

  it('opens RecorrenciaCancelDialog for recurring items', async () => {
    renderSidebar({
      id: 'c1',
      detailStatus: 'PENDENTE',
      faturaLocked: false,
      savedOrigins: { ehRecorrente: true },
    });
    await userEvent.click(screen.getByRole('button', { name: /Cancelar Título/i }));
    expect(screen.getByText(/Cancelar lançamento recorrente/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Não, manter recorrência/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sim, pausar recorrência/i })).toBeInTheDocument();
  });

  it('calls cancelar with pausarRecorrenciaRelacionada=false from RecorrenciaCancelDialog', async () => {
    const cancelar = vi.fn().mockResolvedValue(undefined);
    renderSidebar({
      id: 'c1',
      detailStatus: 'PENDENTE',
      faturaLocked: false,
      savedOrigins: { ehRecorrente: true },
      cancelar,
    });
    await userEvent.click(screen.getByRole('button', { name: /Cancelar Título/i }));
    await userEvent.click(screen.getByRole('button', { name: /Não, manter recorrência/i }));
    await waitFor(() => expect(cancelar).toHaveBeenCalledWith({ pausarRecorrenciaRelacionada: false }));
  });

  it('calls cancelar with pausarRecorrenciaRelacionada=true from RecorrenciaCancelDialog', async () => {
    const cancelar = vi.fn().mockResolvedValue(undefined);
    renderSidebar({
      id: 'c1',
      detailStatus: 'PENDENTE',
      faturaLocked: false,
      savedOrigins: { ehRecorrente: true },
      cancelar,
    });
    await userEvent.click(screen.getByRole('button', { name: /Cancelar Título/i }));
    await userEvent.click(screen.getByRole('button', { name: /Sim, pausar recorrência/i }));
    await waitFor(() => expect(cancelar).toHaveBeenCalledWith({ pausarRecorrenciaRelacionada: true }));
  });

  it('toggle "recorrente" ligado sem salvar não pergunta sobre pausar recorrência (BUG-18)', async () => {
    renderSidebar({
      id: 'c1',
      detailStatus: 'PENDENTE',
      exibeRecorrencia: true,
      savedOrigins: { ehRecorrente: false },
    });
    await userEvent.click(screen.getByRole('button', { name: /Cancelar Título/i }));
    expect(screen.queryByText(/Cancelar lançamento recorrente/i)).not.toBeInTheDocument();
    expect(screen.getByText('Confirmar Cancelamento')).toBeInTheDocument();
  });

  it('compra planejada parcelada pergunta sobre o planejamento e as parcelas e envia as duas respostas (BUG-18)', async () => {
    const cancelar = vi.fn().mockResolvedValue(undefined);
    renderSidebar({
      id: 'c1',
      detailStatus: 'PENDENTE',
      origemCompraPlanejadaId: 'pp-1',
      savedOrigins: { ehRecorrente: true },
      grupoParcelamentoId: 'grp-1',
      numeroParcela: 2,
      watchedValues: { valorOriginal: 100, quantidadeParcelas: 5 },
      cancelar,
    });
    await userEvent.click(screen.getByRole('button', { name: /Cancelar Título/i }));
    await userEvent.click(screen.getByRole('button', { name: /Sim, cancelar planejamento/i }));
    expect(cancelar).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: /Sim, pausar recorrência/i }));
    expect(cancelar).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: /Cancelar em cascata/i }));
    await waitFor(() =>
      expect(cancelar).toHaveBeenCalledWith({
        cancelarPlanejamentoRelacionado: true,
        pausarRecorrenciaRelacionada: true,
        cancelarParcelasFuturas: true
      })
    );
    expect(cancelar).toHaveBeenCalledTimes(1);
  });

  it('bloqueia o envio enquanto qualquer caminho de escrita está salvando (BUG-19)', () => {
    renderSidebar({ id: 'c1', saving: true });
    for (const button of screen.getAllByRole('button', { name: /Atualizar/i })) {
      expect(button).toBeDisabled();
    }
  });

  it('"Cancelar Título" e "Estornar Pagamento" ficam desabilitados durante a ação (BUG-19)', () => {
    const { unmount } = renderSidebar({ id: 'c1', detailStatus: 'PENDENTE', actionLoading: true });
    expect(screen.getByRole('button', { name: /Cancelar Título/i })).toBeDisabled();
    unmount();
    renderSidebar({ id: 'c1', detailStatus: 'LIQUIDADA', actionLoading: true });
    expect(screen.getByRole('button', { name: /Estornar Pagamento/i })).toBeDisabled();
  });

  it('mostra o motivo quando salvar nas duas contas falha (nada foi salvo, ARQ-02)', () => {
    renderSidebar({
      id: 'c1',
      pendingPropagation: { diff: [{ key: 'valor', label: 'Valor líquido', from: 'R$100,00', to: 'R$120,00' }], values: {} as never },
      propagationError: 'A soma dos rateios deve fechar o valor líquido.',
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Nada foi salvo: A soma dos rateios deve fechar o valor líquido.');
    expect(screen.getByRole('button', { name: /Salvar nas duas/i })).toBeEnabled();
  });

  it('opens PlannedPurchaseCancelDialog for planned purchase origin', async () => {
    renderSidebar({
      id: 'c1',
      detailStatus: 'PENDENTE',
      faturaLocked: false,
      origemCompraPlanejadaId: 'pp-1',
    });
    await userEvent.click(screen.getByRole('button', { name: /Cancelar Título/i }));
    expect(screen.getByText(/Cancelar título originado de compra planejada/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Não, manter planejamento/i })).toBeInTheDocument();
  });

  it('calls cancelar with cancelarPlanejamentoRelacionado=false from PlannedPurchaseCancelDialog', async () => {
    const cancelar = vi.fn().mockResolvedValue(undefined);
    renderSidebar({
      id: 'c1',
      detailStatus: 'PENDENTE',
      faturaLocked: false,
      origemCompraPlanejadaId: 'pp-1',
      cancelar,
    });
    await userEvent.click(screen.getByRole('button', { name: /Cancelar Título/i }));
    await userEvent.click(screen.getByRole('button', { name: /Não, manter planejamento/i }));
    await waitFor(() => expect(cancelar).toHaveBeenCalledWith({ cancelarPlanejamentoRelacionado: false }));
  });

  it('calls cancelar with cancelarPlanejamentoRelacionado=true from PlannedPurchaseCancelDialog', async () => {
    const cancelar = vi.fn().mockResolvedValue(undefined);
    renderSidebar({
      id: 'c1',
      detailStatus: 'PENDENTE',
      faturaLocked: false,
      origemCompraPlanejadaId: 'pp-1',
      cancelar,
    });
    await userEvent.click(screen.getByRole('button', { name: /Cancelar Título/i }));
    await userEvent.click(screen.getByRole('button', { name: /Sim, cancelar planejamento/i }));
    await waitFor(() => expect(cancelar).toHaveBeenCalledWith({ cancelarPlanejamentoRelacionado: true }));
  });

  it('opens ParcelasCancelDialog for intermediate parcela', async () => {
    renderSidebar({
      id: 'c1',
      detailStatus: 'PENDENTE',
      faturaLocked: false,
      grupoParcelamentoId: 'grp-1',
      numeroParcela: 3,
      watchedValues: { valorOriginal: 100, quantidadeParcelas: 5 },
    });
    await userEvent.click(screen.getByRole('button', { name: /Cancelar Título/i }));
    expect(screen.getByText(/Cancelar parcela/i)).toBeInTheDocument();
    expect(screen.getByText(/parcela 3 de 5/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Apenas esta parcela/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cancelar em cascata/i })).toBeInTheDocument();
  });

  it.each([1, 2])('asks cascade choice for parcela %i', async (numeroParcela) => {
    const cancelar = vi.fn().mockResolvedValue(undefined);
    renderSidebar({
      id: 'c1',
      detailStatus: 'PENDENTE',
      faturaLocked: false,
      grupoParcelamentoId: 'grp-1',
      numeroParcela,
      watchedValues: { valorOriginal: 100, quantidadeParcelas: 5 },
      cancelar,
    });
    await userEvent.click(screen.getByRole('button', { name: /Cancelar Título/i }));
    await userEvent.click(screen.getByRole('button', { name: /Apenas esta parcela/i }));
    await waitFor(() => expect(cancelar).toHaveBeenCalledWith({ cancelarParcelasFuturas: false }));
  });

  it('calls cancelar with cancelarParcelasFuturas=true when cascading', async () => {
    const cancelar = vi.fn().mockResolvedValue(undefined);
    renderSidebar({
      id: 'c1',
      detailStatus: 'PENDENTE',
      faturaLocked: false,
      grupoParcelamentoId: 'grp-1',
      numeroParcela: 1,
      watchedValues: { valorOriginal: 100, quantidadeParcelas: 5 },
      cancelar,
    });
    await userEvent.click(screen.getByRole('button', { name: /Cancelar Título/i }));
    await userEvent.click(screen.getByRole('button', { name: /Cancelar em cascata/i }));
    await waitFor(() => expect(cancelar).toHaveBeenCalledWith({ cancelarParcelasFuturas: true }));
  });

  it('uses simple confirmation for the last parcela', async () => {
    renderSidebar({
      id: 'c1',
      detailStatus: 'PENDENTE',
      faturaLocked: false,
      grupoParcelamentoId: 'grp-1',
      numeroParcela: 5,
      watchedValues: { valorOriginal: 100, quantidadeParcelas: 5 },
    });
    await userEvent.click(screen.getByRole('button', { name: /Cancelar Título/i }));
    expect(screen.queryByText(/Cancelar parcela/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Confirmar Cancelamento/i)).toBeInTheDocument();
  });

  it('opens ContaVinculadaCancelDialog when contaVinculada is set and cancel clicked', async () => {
    // When contaVinculada is set, clicking "Cancelar Título" first shows ConfirmDialog,
    // then confirming calls iniciarCancelamento() which opens ContaVinculadaCancelDialog
    renderSidebar({
      id: 'c1',
      detailStatus: 'PENDENTE',
      faturaLocked: false,
      contaVinculada: {
        id: 'cv1',
        descricao: 'Reembolso',
        tipo: 'Receber',
        valorLiquido: 500,
        dataVencimento: '2026-08-15',
      },
    });
    await userEvent.click(screen.getByRole('button', { name: /Cancelar Título/i }));
    await userEvent.click(screen.getByRole('button', { name: /Sim, cancelar/i }));
    expect(screen.getByText(/Conta vinculada \(reembolso\)/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Não, só esta/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sim, cancelar ambas/i })).toBeInTheDocument();
  });

  it('calls cancelar without cancelarContaVinculada from ContaVinculadaCancelDialog "só esta"', async () => {
    const cancelar = vi.fn().mockResolvedValue(undefined);
    renderSidebar({
      id: 'c1',
      detailStatus: 'PENDENTE',
      faturaLocked: false,
      cancelar,
      contaVinculada: { id: 'cv1', descricao: 'Reembolso', tipo: 'Receber', valorLiquido: 500, dataVencimento: '2026-08-15' },
    });
    await userEvent.click(screen.getByRole('button', { name: /Cancelar Título/i }));
    await userEvent.click(screen.getByRole('button', { name: /Sim, cancelar/i }));
    await userEvent.click(screen.getByRole('button', { name: /Não, só esta/i }));
    await waitFor(() => expect(cancelar).toHaveBeenCalled());
  });

  it('calls cancelar with cancelarContaVinculada=true from "cancelar ambas"', async () => {
    const cancelar = vi.fn().mockResolvedValue(undefined);
    renderSidebar({
      id: 'c1',
      detailStatus: 'PENDENTE',
      faturaLocked: false,
      cancelar,
      contaVinculada: { id: 'cv1', descricao: 'Reembolso', tipo: 'Receber', valorLiquido: 500, dataVencimento: '2026-08-15' },
    });
    await userEvent.click(screen.getByRole('button', { name: /Cancelar Título/i }));
    await userEvent.click(screen.getByRole('button', { name: /Sim, cancelar/i }));
    await userEvent.click(screen.getByRole('button', { name: /Sim, cancelar ambas/i }));
    await waitFor(() => expect(cancelar).toHaveBeenCalledWith(expect.objectContaining({ cancelarContaVinculada: true })));
  });

  it('shows "Estornar Pagamento" button for LIQUIDADA status', () => {
    renderSidebar({ id: 'c1', detailStatus: 'LIQUIDADA', faturaLocked: false });
    expect(screen.getByRole('button', { name: /Estornar Pagamento/i })).toBeInTheDocument();
  });

  it('opens estorno ConfirmDialog when "Estornar Pagamento" is clicked', async () => {
    renderSidebar({ id: 'c1', detailStatus: 'LIQUIDADA', faturaLocked: false });
    await userEvent.click(screen.getByRole('button', { name: /Estornar Pagamento/i }));
    expect(screen.getByText(/Estornar liquidação/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sim, estornar/i })).toBeInTheDocument();
  });

  it('calls estornar when confirming estorno', async () => {
    const estornar = vi.fn().mockResolvedValue(undefined);
    renderSidebar({ id: 'c1', detailStatus: 'LIQUIDADA', faturaLocked: false, estornar });
    await userEvent.click(screen.getByRole('button', { name: /Estornar Pagamento/i }));
    await userEvent.click(screen.getByRole('button', { name: /Sim, estornar/i }));
    await waitFor(() => expect(estornar).toHaveBeenCalled());
  });

  it('shows ContaVinculadaPropagateDialog when pendingPropagation is set', () => {
    renderSidebar({
      pendingPropagation: {
        diff: [{ key: 'descricao', label: 'Descrição', from: 'Descrição Antiga', to: 'Descrição Nova' }],
        values: {} as never,
      },
    });
    expect(screen.getByText(/Aplicar também à conta vinculada/i)).toBeInTheDocument();
    expect(screen.getByText('Descrição')).toBeInTheDocument();
    expect(screen.getByText('Descrição Antiga')).toBeInTheDocument();
    expect(screen.getByText('Descrição Nova')).toBeInTheDocument();
  });

  it('calls propagarParaVinculada when "Salvar nas duas" is clicked', async () => {
    const propagarParaVinculada = vi.fn().mockResolvedValue(undefined);
    renderSidebar({
      pendingPropagation: {
        diff: [{ key: 'descricao', label: 'Descrição', from: 'Old', to: 'New' }],
        values: {} as never,
      },
      propagarParaVinculada,
    });
    await userEvent.click(screen.getByRole('button', { name: /Salvar nas duas/i }));
    await waitFor(() => expect(propagarParaVinculada).toHaveBeenCalled());
  });

  it('calls salvarSemPropagar when "Só este lançamento" is clicked', async () => {
    const salvarSemPropagar = vi.fn().mockResolvedValue(undefined);
    renderSidebar({
      pendingPropagation: {
        diff: [{ key: 'descricao', label: 'Descrição', from: 'Old', to: 'New' }],
        values: {} as never,
      },
      salvarSemPropagar,
    });
    await userEvent.click(screen.getByRole('button', { name: /Só este lançamento/i }));
    expect(salvarSemPropagar).toHaveBeenCalled();
  });

  const grupoAtivo = {
    grupoReembolsoId: 'gr1',
    contas: [{ id: 'cr1', tipo: 'Receber', descricao: 'Reembolso', valorLiquido: 50, numeroParcela: 1, quantidadeParcelas: 1, statusCodigo: 'PENDENTE', statusNome: 'Pendente', pessoaNome: 'Alice' }]
  };

  it('oferece "Cancelar reembolso" com confirmação e chama a ação do formulário (PRD-02)', async () => {
    const cancelarReembolso = vi.fn().mockResolvedValue(undefined);
    renderSidebar({ id: 'c1', detailStatus: 'PENDENTE', grupoReembolsoId: 'gr1', grupoReembolso: grupoAtivo, cancelarReembolso });

    await userEvent.click(screen.getByRole('button', { name: 'Cancelar reembolso' }));
    expect(await screen.findByText(/As contas a receber do reembolso serão canceladas/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Sim, cancelar reembolso' }));
    await waitFor(() => expect(cancelarReembolso).toHaveBeenCalled());
  });

  it('com o reembolso todo cancelado, volta a oferecer "Gerar Reembolso" e não "Cancelar reembolso" (PRD-02)', () => {
    const cancelado = { ...grupoAtivo, contas: grupoAtivo.contas.map((c) => ({ ...c, statusCodigo: 'CANCELADA', statusNome: 'Cancelada' })) };
    renderSidebar({ id: 'c1', detailStatus: 'PENDENTE', isPagar: true, grupoReembolsoId: 'gr1', grupoReembolso: cancelado });
    expect(screen.queryByRole('button', { name: 'Cancelar reembolso' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Gerar Reembolso/ })).toBeInTheDocument();
  });

  it('não oferece cancelar reembolso que já tem recebimento', () => {
    const recebido = { ...grupoAtivo, contas: grupoAtivo.contas.map((c) => ({ ...c, statusCodigo: 'LIQUIDADA', statusNome: 'Recebida' })) };
    renderSidebar({ id: 'c1', detailStatus: 'PENDENTE', grupoReembolsoId: 'gr1', grupoReembolso: recebido });
    expect(screen.queryByRole('button', { name: 'Cancelar reembolso' })).not.toBeInTheDocument();
  });

  it('shows RecorrenciaEscopoDialog when pendingValues is set', () => {
    renderSidebar({ pendingValues: { descricao: 'New' } as never });
    expect(screen.getByText(/Atualizar lançamento recorrente/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Apenas esta/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Esta e as futuras/i })).toBeInTheDocument();
  });

  it('calls onConfirmApenas when "Apenas esta" is clicked in RecorrenciaEscopoDialog', async () => {
    const onConfirmApenas = vi.fn().mockResolvedValue(undefined);
    renderSidebar({ pendingValues: { descricao: 'New' } as never, onConfirmApenas });
    await userEvent.click(screen.getByRole('button', { name: /Apenas esta/i }));
    await waitFor(() => expect(onConfirmApenas).toHaveBeenCalled());
  });

  it('calls onConfirmAlterarFuturas when "Esta e as futuras" is clicked', async () => {
    const onConfirmAlterarFuturas = vi.fn().mockResolvedValue(undefined);
    renderSidebar({ pendingValues: { descricao: 'New' } as never, onConfirmAlterarFuturas });
    await userEvent.click(screen.getByRole('button', { name: /Esta e as futuras/i }));
    await waitFor(() => expect(onConfirmAlterarFuturas).toHaveBeenCalled());
  });

  it('does not show Cancelar Título for LIQUIDADA status', () => {
    renderSidebar({ id: 'c1', detailStatus: 'LIQUIDADA', faturaLocked: false });
    expect(screen.queryByRole('button', { name: /Cancelar Título/i })).not.toBeInTheDocument();
  });

  it('does not show action buttons when faturaLocked=true', () => {
    renderSidebar({ id: 'c1', detailStatus: 'PENDENTE', faturaLocked: true });
    expect(screen.queryByRole('button', { name: /Cancelar Título/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Estornar/i })).not.toBeInTheDocument();
  });

  it('shows error message in the mobile footer', () => {
    renderSidebar({ errorMessage: 'Falha ao salvar' });
    // Error appears in both mobile footer and FormActionPanel
    expect(screen.getAllByText('Falha ao salvar').length).toBeGreaterThanOrEqual(1);
  });

  // ── Grupo de reembolso ─────────────────────────────────────────────────────

  it('shows grupoReembolso card with contas when grupoReembolso is set', () => {
    renderSidebar({
      grupoReembolso: {
        grupoReembolsoId: 'gr1',
        contas: [
          { id: 'cr1', tipo: 'Receber', descricao: 'Reembolso Alice', valorLiquido: 250, numeroParcela: 1, quantidadeParcelas: 1, statusCodigo: 'PENDENTE', statusNome: 'Pendente', pessoaNome: 'Alice' },
          { id: 'cr2', tipo: 'Receber', descricao: 'Reembolso Bob', valorLiquido: 250, numeroParcela: 1, quantidadeParcelas: 1, statusCodigo: 'PENDENTE', statusNome: 'Pendente', pessoaNome: 'Bob' },
        ],
      },
    });
    expect(screen.getByText(/Reembolso Gerado/i)).toBeInTheDocument();
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
  });

  it('shows "+ N contas" overflow when grupoReembolso has more than 4 contas', () => {
    const contas = Array.from({ length: 6 }, (_, i) => ({
      id: `cr${i}`, tipo: 'Receber' as const, descricao: `Reembolso ${i}`, valorLiquido: 100,
      numeroParcela: 1, quantidadeParcelas: 1, statusCodigo: 'PENDENTE', statusNome: 'Pendente',
      pessoaNome: `Pessoa ${i}`,
    }));
    renderSidebar({ grupoReembolso: { grupoReembolsoId: 'gr1', contas } });
    expect(screen.getByText(/\+ 2 contas/i)).toBeInTheDocument();
  });

  // ── Botão "Gerar Reembolso" ────────────────────────────────────────────────

  it('shows "Gerar Reembolso" button for isPagar=true + PENDENTE + no existing reembolso', () => {
    renderSidebar({ id: 'c1', isPagar: true, detailStatus: 'PENDENTE', grupoReembolsoId: null });
    expect(screen.getByRole('button', { name: /Gerar Reembolso/i })).toBeInTheDocument();
  });

  it('shows "Gerar Reembolso" button for VENCIDA status', () => {
    renderSidebar({ id: 'c1', isPagar: true, detailStatus: 'VENCIDA', grupoReembolsoId: null });
    expect(screen.getByRole('button', { name: /Gerar Reembolso/i })).toBeInTheDocument();
  });

  it('shows "Gerar Reembolso" button for LIQUIDADA status', () => {
    renderSidebar({ id: 'c1', isPagar: true, detailStatus: 'LIQUIDADA', grupoReembolsoId: null });
    expect(screen.getByRole('button', { name: /Gerar Reembolso/i })).toBeInTheDocument();
  });

  it('hides "Gerar Reembolso" button when isPagar=false', () => {
    renderSidebar({ id: 'c1', isPagar: false, detailStatus: 'PENDENTE', grupoReembolsoId: null });
    expect(screen.queryByRole('button', { name: /Gerar Reembolso/i })).not.toBeInTheDocument();
  });

  it('hides "Gerar Reembolso" button when grupoReembolsoId is set', () => {
    renderSidebar({ id: 'c1', isPagar: true, detailStatus: 'PENDENTE', grupoReembolsoId: 'gr1' });
    expect(screen.queryByRole('button', { name: /Gerar Reembolso/i })).not.toBeInTheDocument();
  });

  it('hides "Gerar Reembolso" button for CANCELADA status', () => {
    renderSidebar({ id: 'c1', isPagar: true, detailStatus: 'CANCELADA', grupoReembolsoId: null });
    expect(screen.queryByRole('button', { name: /Gerar Reembolso/i })).not.toBeInTheDocument();
  });

  it('opens ReembolsoModal when "Gerar Reembolso" is clicked', async () => {
    renderSidebar({ id: 'c1', isPagar: true, detailStatus: 'PENDENTE', grupoReembolsoId: null });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Gerar Reembolso/i }));
    expect(screen.getByRole('dialog', { name: /Gerar reembolso/i })).toBeInTheDocument();
  });

  it('shows result card after ReembolsoModal onSuccess and hides the button', async () => {
    renderSidebar({ id: 'c1', isPagar: true, detailStatus: 'PENDENTE', grupoReembolsoId: null });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Gerar Reembolso/i }));
    await user.click(screen.getByRole('button', { name: /Confirmar/i }));
    await waitFor(() =>
      expect(screen.getByText(/Reembolso criado/i)).toBeInTheDocument()
    );
    expect(screen.queryByRole('button', { name: /Gerar Reembolso/i })).not.toBeInTheDocument();
  });
});

describe('invoice refund removal', () => {
  it('confirms before removing a cancelled card item', async () => {
    const removerDaFatura = vi.fn();
    const form = makeMockForm({ id: 'cp1', isPagar: true, detailStatus: 'CANCELADA',
      watchedValues: { valorOriginal: 100, quantidadeParcelas: 1, cartaoId: 'c1' }, removerDaFatura });
    render(<MemoryRouter><SummarySidebar form={form} /></MemoryRouter>);
    await userEvent.click(screen.getByRole('button', { name: 'Remover estorno da fatura' }));
    expect(removerDaFatura).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Sim, remover' }));
    expect(removerDaFatura).toHaveBeenCalledOnce();
  });

  it.each([
    { faturaLocked: true, isPagar: true, cartaoId: 'c1' },
    { faturaLocked: false, isPagar: true, cartaoId: '' },
    { faturaLocked: false, isPagar: false, cartaoId: 'c1' }
  ])('does not offer removal outside an unlocked card payable: %o', (scenario) => {
    const form = makeMockForm({ id: 'cp1', detailStatus: 'CANCELADA', ...scenario,
      watchedValues: { valorOriginal: 100, quantidadeParcelas: 1, cartaoId: scenario.cartaoId } });
    render(<MemoryRouter><SummarySidebar form={form} /></MemoryRouter>);
    expect(screen.queryByRole('button', { name: 'Remover estorno da fatura' })).not.toBeInTheDocument();
  });
});