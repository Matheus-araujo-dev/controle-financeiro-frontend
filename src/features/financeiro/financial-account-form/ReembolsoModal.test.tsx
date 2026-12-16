import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';

vi.mock('../../../services/http/financeiro-api', () => ({
  financeiroApi: {
    reembolsos: {
      criar: vi.fn(),
    },
  },
}));

vi.mock('../module-config', () => ({
  contasReceberModuleConfig: {
    loadRateioOptions: vi.fn().mockResolvedValue([
      { value: 'cg1', label: 'Receita Geral' },
    ]),
  },
}));

import { financeiroApi } from '../../../services/http/financeiro-api';
import { contasReceberModuleConfig } from '../module-config';
import { ReembolsoModal } from './ReembolsoModal';

const onClose = vi.fn();
const onSuccess = vi.fn();

const defaultProps = {
  open: true,
  contaId: 'conta-001',
  descricao: 'Conta teste',
  valorLiquido: 500,
  quantidadeParcelas: 1,
  dataVencimento: '2026-08-01',
  pessoaOptions: [
    { value: 'p1', label: 'Alice' },
    { value: 'p2', label: 'Bob' },
  ],
  formaPagamentoOptions: [
    { value: 'fp1', label: 'Pix', ehCartao: false, baixarAutomaticamente: false },
    { value: 'fp2', label: 'Dinheiro', ehCartao: false, baixarAutomaticamente: false },
  ],
  onClose,
  onSuccess,
};

function renderModal(props: Partial<typeof defaultProps> = {}) {
  return render(
    <MemoryRouter>
      <ReembolsoModal {...defaultProps} {...props} />
    </MemoryRouter>
  );
}

/** Selects an option in a ComboBox by clicking the input then the option button. */
async function selectComboOption(user: ReturnType<typeof userEvent.setup>, ariaLabel: RegExp | string, optionText: string) {
  const input = screen.getByRole('combobox', { name: ariaLabel });
  await user.click(input);
  const option = await screen.findByRole('option', { name: optionText });
  await user.click(option);
}

describe('ReembolsoModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('mostra erro quando as contas gerenciais não carregam (BUG-41)', async () => {
    vi.mocked(contasReceberModuleConfig.loadRateioOptions).mockRejectedValueOnce(new Error('offline'));
    renderModal();
    expect(await screen.findByText(/Não foi possível carregar as contas gerenciais/)).toBeInTheDocument();
  });

  it('renders nothing when open=false', () => {
    const { container } = renderModal({ open: false });
    expect(container).toBeEmptyDOMElement();
  });

  it('renders the modal dialog and origin banner when open=true', () => {
    renderModal();
    expect(screen.getByRole('dialog', { name: /Gerar reembolso/i })).toBeInTheDocument();
    expect(screen.getByText('Conta teste')).toBeInTheDocument();
  });

  it('does not show parcelarIgual when quantidadeParcelas=1', () => {
    renderModal({ quantidadeParcelas: 1 });
    expect(screen.queryByText(/Parcelar igual/i)).not.toBeInTheDocument();
  });

  it('shows parcelarIgual checkbox when quantidadeParcelas > 1', () => {
    renderModal({ quantidadeParcelas: 3 });
    expect(screen.getByText(/Parcelar igual/i)).toBeInTheDocument();
  });

  it('adds a pagador via ComboBox and shows the chip', async () => {
    renderModal();
    const user = userEvent.setup();
    await selectComboOption(user, /Adicionar pagador/i, 'Alice');
    expect(screen.getByText('Alice')).toBeInTheDocument();
  });

  it('removes a pagador chip via × button', async () => {
    renderModal();
    const user = userEvent.setup();
    await selectComboOption(user, /Adicionar pagador/i, 'Alice');
    expect(screen.getByText('Alice')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Remover Alice/i }));
    expect(screen.queryByText('Alice')).not.toBeInTheDocument();
  });

  it('shows divisão igualitária when 2+ pagadores are added', async () => {
    renderModal({ valorLiquido: 200 });
    const user = userEvent.setup();
    await selectComboOption(user, /Adicionar pagador/i, 'Alice');
    await selectComboOption(user, /Adicionar pagador/i, 'Bob');
    expect(screen.getByText(/Valor dividido igualmente/i)).toBeInTheDocument();
  });

  it('shows error when no pagadores added on submit', async () => {
    renderModal();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Gerar Reembolso/i }));
    await waitFor(() =>
      expect(screen.getByText(/Selecione ao menos um pagador/i)).toBeInTheDocument()
    );
  });

  it('shows error when valor field is cleared (empty = NaN)', async () => {
    renderModal();
    const valorInput = screen.getByPlaceholderText('0,00');
    fireEvent.change(valorInput, { target: { value: '' } });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Gerar Reembolso/i }));
    await waitFor(() =>
      expect(screen.getByText(/Informe um valor válido/i)).toBeInTheDocument()
    );
  });

  it('shows error when forma de pagamento is missing', async () => {
    renderModal();
    const user = userEvent.setup();
    await selectComboOption(user, /Adicionar pagador/i, 'Alice');
    await selectComboOption(user, /^Recebedor$/i, 'Bob');
    await user.click(screen.getByRole('button', { name: /Gerar Reembolso/i }));
    await waitFor(() =>
      expect(screen.getByText(/Selecione a forma de pagamento/i)).toBeInTheDocument()
    );
  });

  it('shows error when conta gerencial is missing', async () => {
    renderModal();
    const user = userEvent.setup();
    await selectComboOption(user, /Adicionar pagador/i, 'Alice');
    await selectComboOption(user, /^Recebedor$/i, 'Bob');
    await selectComboOption(user, /Forma de pagamento/i, 'Pix');
    await user.click(screen.getByRole('button', { name: /Gerar Reembolso/i }));
    await waitFor(() =>
      expect(screen.getByText(/Selecione a conta gerencial/i)).toBeInTheDocument()
    );
  });

  it('calls onSuccess after successful submission', async () => {
    const mockResult = {
      grupoReembolsoId: 'gr1',
      contasReceber: [
        { id: 'cr1', pagadorId: 'p1', pagadorNome: 'Alice', numeroParcela: 1, quantidadeParcelas: 1, valorLiquido: 500, dataVencimento: '2026-08-01', descricao: 'Reembolso: Conta teste' },
      ],
    };
    vi.mocked(financeiroApi.reembolsos.criar).mockResolvedValue(mockResult);

    renderModal();
    const user = userEvent.setup();

    await selectComboOption(user, /Adicionar pagador/i, 'Alice');
    await selectComboOption(user, /^Recebedor$/i, 'Bob');

    await selectComboOption(user, /Forma de pagamento/i, 'Pix');

    // Open conta gerencial, wait for async load, then select
    const cgInput = screen.getByRole('combobox', { name: /Conta gerencial/i });
    await user.click(cgInput);
    await screen.findByRole('option', { name: 'Receita Geral' });
    await user.click(screen.getByRole('option', { name: 'Receita Geral' }));

    await user.click(screen.getByRole('button', { name: /Gerar Reembolso/i }));

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(mockResult));
  });

  async function preencherEEnviar(user: ReturnType<typeof userEvent.setup>, opts: { recebedor?: string | null } = {}) {
    await selectComboOption(user, /Adicionar pagador/i, 'Alice');
    if (opts.recebedor !== null) await selectComboOption(user, /^Recebedor$/i, opts.recebedor ?? 'Bob');
    await selectComboOption(user, /Forma de pagamento/i, 'Pix');
    await user.click(screen.getByRole('combobox', { name: /Conta gerencial/i }));
    await user.click(await screen.findByRole('option', { name: 'Receita Geral' }));
    await user.click(screen.getByRole('button', { name: /Gerar Reembolso/i }));
  }

  it('pagador padrão é o responsável da origem (quem comprou) e o recebedor começa vazio', async () => {
    vi.mocked(financeiroApi.reembolsos.criar).mockResolvedValue({ grupoReembolsoId: 'gr1', contasReceber: [] });
    renderModal({ pagadorPadraoId: 'p1' } as Partial<typeof defaultProps>);
    expect(screen.getByRole('button', { name: /Remover Alice/i })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /^Recebedor$/i })).toHaveValue('');
    const user = userEvent.setup();
    await selectComboOption(user, /^Recebedor$/i, 'Bob');
    await selectComboOption(user, /Forma de pagamento/i, 'Pix');
    await user.click(screen.getByRole('combobox', { name: /Conta gerencial/i }));
    await user.click(await screen.findByRole('option', { name: 'Receita Geral' }));
    await user.click(screen.getByRole('button', { name: /Gerar Reembolso/i }));
    await waitFor(() => expect(financeiroApi.reembolsos.criar).toHaveBeenCalledWith(
      expect.objectContaining({ recebedorId: 'p2', pagadoresIds: ['p1'] })));
  });

  it('exige o recebedor', async () => {
    renderModal();
    const user = userEvent.setup();
    await preencherEEnviar(user, { recebedor: null });
    expect(await screen.findByText('Selecione o recebedor do reembolso.')).toBeInTheDocument();
    expect(financeiroApi.reembolsos.criar).not.toHaveBeenCalled();
  });

  it('bloqueia a mesma pessoa como pagador e recebedor', async () => {
    renderModal({ pagadorPadraoId: 'p1' } as Partial<typeof defaultProps>);
    const user = userEvent.setup();
    await selectComboOption(user, /^Recebedor$/i, 'Alice');
    expect(screen.getByText(/Alice já é pagador/)).toBeInTheDocument();
    await selectComboOption(user, /Forma de pagamento/i, 'Pix');
    await user.click(screen.getByRole('combobox', { name: /Conta gerencial/i }));
    await user.click(await screen.findByRole('option', { name: 'Receita Geral' }));
    await user.click(screen.getByRole('button', { name: /Gerar Reembolso/i }));
    expect(await screen.findByText('Alice não pode ser pagador e recebedor do mesmo reembolso.')).toBeInTheDocument();
    expect(financeiroApi.reembolsos.criar).not.toHaveBeenCalled();
  });

  it('a pessoa escolhida no select já conta como pagador, sem clicar em +', async () => {
    vi.mocked(financeiroApi.reembolsos.criar).mockResolvedValue({ grupoReembolsoId: 'gr1', contasReceber: [] });
    renderModal();
    const user = userEvent.setup();
    await preencherEEnviar(user);
    await waitFor(() => expect(financeiroApi.reembolsos.criar).toHaveBeenCalledWith(
      expect.objectContaining({ pagadoresIds: ['p1'] })));
    expect(screen.queryByText(/ao menos um pagador/i)).not.toBeInTheDocument();
  });

  it('vencimento padrão é o da fatura do cartão que contém a parcela', () => {
    renderModal({ vencimentoFatura: '2026-12-25', dataVencimento: '2026-11-15' } as Partial<typeof defaultProps>);
    expect(screen.getByLabelText('Data de Vencimento')).toHaveValue('25/12/2026');
  });

  it('parcelar igual à origem: o valor é por parcela e o total enviado é valor × parcelas restantes', async () => {
    vi.mocked(financeiroApi.reembolsos.criar).mockResolvedValue({ grupoReembolsoId: 'gr1', contasReceber: [] });
    renderModal({ valorLiquido: 80.37, quantidadeParcelas: 4, numeroParcela: 1, vencimentoFatura: '2026-12-25' } as Partial<typeof defaultProps>);
    expect(screen.getByText(/80,37 por parcela · parcela 1 de 4/)).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole('checkbox'));
    expect(screen.getByText('Valor por parcela')).toBeInTheDocument();
    expect(screen.getByText(/4 reembolsos de R\$\s?80,37 · total R\$\s?321,48/)).toBeInTheDocument();
    expect(screen.getByText(/vence junto com a fatura da sua parcela de origem/)).toBeInTheDocument();
    await preencherEEnviar(user);
    await waitFor(() => expect(financeiroApi.reembolsos.criar).toHaveBeenCalledWith(
      expect.objectContaining({ parcelarIgual: true, valorTotal: 321.48, rateios: [{ contaGerencialId: 'cg1', valor: 321.48 }] })));
  });

  it('parcelar igual a partir da parcela 3 de 4 gera 2 reembolsos', async () => {
    vi.mocked(financeiroApi.reembolsos.criar).mockResolvedValue({ grupoReembolsoId: 'gr1', contasReceber: [] });
    renderModal({ valorLiquido: 50, quantidadeParcelas: 4, numeroParcela: 3 } as Partial<typeof defaultProps>);
    const user = userEvent.setup();
    await user.click(screen.getByRole('checkbox'));
    await preencherEEnviar(user);
    await waitFor(() => expect(financeiroApi.reembolsos.criar).toHaveBeenCalledWith(
      expect.objectContaining({ valorTotal: 100 })));
  });

  it('sem parcelar igual envia só o valor desta parcela', async () => {
    vi.mocked(financeiroApi.reembolsos.criar).mockResolvedValue({ grupoReembolsoId: 'gr1', contasReceber: [] });
    renderModal({ valorLiquido: 80.37, quantidadeParcelas: 4, numeroParcela: 1 } as Partial<typeof defaultProps>);
    expect(screen.getByText(/nascem como Futuro e viram Pendente/i)).toBeInTheDocument();
    const user = userEvent.setup();
    await preencherEEnviar(user);
    await waitFor(() => expect(financeiroApi.reembolsos.criar).toHaveBeenCalledWith(
      expect.objectContaining({ parcelarIgual: false, valorTotal: 80.37 })));
  });

  it('despesa recorrente: padrão é toda a recorrência (aplicarNaRecorrencia=true)', async () => {
    vi.mocked(financeiroApi.reembolsos.criar).mockResolvedValue({ grupoReembolsoId: 'gr1', contasReceber: [], recorrente: true });
    renderModal({ origemRecorrente: true } as Partial<typeof defaultProps>);
    expect(screen.getByRole('radio', { name: /Toda a recorrência/i })).toBeChecked();
    const user = userEvent.setup();
    await preencherEEnviar(user);
    await waitFor(() => expect(financeiroApi.reembolsos.criar).toHaveBeenCalledWith(
      expect.objectContaining({ aplicarNaRecorrencia: true })));
  });

  it('despesa recorrente: "Só esta ocorrência" envia aplicarNaRecorrencia=false', async () => {
    vi.mocked(financeiroApi.reembolsos.criar).mockResolvedValue({ grupoReembolsoId: 'gr1', contasReceber: [] });
    renderModal({ origemRecorrente: true } as Partial<typeof defaultProps>);
    const user = userEvent.setup();
    await user.click(screen.getByRole('radio', { name: /Só esta ocorrência/i }));
    await preencherEEnviar(user);
    await waitFor(() => expect(financeiroApi.reembolsos.criar).toHaveBeenCalledWith(
      expect.objectContaining({ aplicarNaRecorrencia: false })));
  });

  it('despesa não recorrente não pergunta nem envia aplicarNaRecorrencia', async () => {
    vi.mocked(financeiroApi.reembolsos.criar).mockResolvedValue({ grupoReembolsoId: 'gr1', contasReceber: [] });
    renderModal();
    expect(screen.queryByRole('radio', { name: /Toda a recorrência/i })).not.toBeInTheDocument();
    const user = userEvent.setup();
    await preencherEEnviar(user);
    await waitFor(() => expect(financeiroApi.reembolsos.criar).toHaveBeenCalled());
    expect(vi.mocked(financeiroApi.reembolsos.criar).mock.calls[0][0]).not.toHaveProperty('aplicarNaRecorrencia');
  });

  it('shows API error banner when criar fails', async () => {
    vi.mocked(financeiroApi.reembolsos.criar).mockRejectedValue(
      Object.assign(new Error('Erro server'), {
        isAxiosError: true,
        response: { data: { message: 'Conta já reembolsada' } },
      })
    );

    renderModal();
    const user = userEvent.setup();

    await selectComboOption(user, /Adicionar pagador/i, 'Alice');
    await selectComboOption(user, /^Recebedor$/i, 'Bob');
    await selectComboOption(user, /Forma de pagamento/i, 'Pix');

    const cgInput = screen.getByRole('combobox', { name: /Conta gerencial/i });
    await user.click(cgInput);
    await screen.findByRole('option', { name: 'Receita Geral' });
    await user.click(screen.getByRole('option', { name: 'Receita Geral' }));

    await user.click(screen.getByRole('button', { name: /Gerar Reembolso/i }));

    await waitFor(() =>
      expect(screen.getByText('Conta já reembolsada')).toBeInTheDocument()
    );
  });

  it('calls onClose when the Fechar (×) button is clicked', async () => {
    renderModal();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Fechar/i }));
    expect(onClose).toHaveBeenCalled();
  });

  it('calls onClose when Cancelar button is clicked', async () => {
    renderModal();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /^Cancelar$/i }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('ReembolsoModal dentro do formulário da conta (R2-FE-40)', () => {
  it('"Gerar Reembolso" não submete o formulário externo', async () => {
    const outer = vi.fn((event: React.FormEvent) => event.preventDefault());
    render(
      <MemoryRouter>
        <form onSubmit={outer}>
          <ReembolsoModal {...defaultProps} />
        </form>
      </MemoryRouter>
    );
    await userEvent.click(screen.getByRole('button', { name: /Gerar Reembolso/i }));
    expect(await screen.findByText('Selecione ao menos um pagador.')).toBeInTheDocument();
    expect(outer).not.toHaveBeenCalled();
  });
});
