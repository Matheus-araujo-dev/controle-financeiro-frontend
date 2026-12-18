import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { QuickLaunchButton, QuickLaunchModal } from './QuickLaunchButton';
import { cadastrosApi } from '../../services/http/cadastros-api';
import { financeiroApi } from '../../services/http/financeiro-api';
import { notify } from '../../store/notification-store';
import { useAuthStore } from '../../store/auth-store';

vi.mock('../forms/DateInput', () => ({
  DateInput: ({ ariaLabel, value, onChange }: { ariaLabel: string; value: string; onChange: (value: string) => void }) => (
    <input aria-label={ariaLabel} value={value} onChange={(event) => onChange(event.target.value)} />
  )
}));

vi.mock('../forms/ComboBox', () => ({
  ComboBox: ({
    value,
    onChange,
    options,
    placeholder,
    addNewLabel,
    onAddNew,
    'aria-label': ariaLabel
  }: {
    value: string;
    onChange: (value: string) => void;
    options: Array<{ label: string; value: string }>;
    placeholder?: string;
    addNewLabel?: string;
    onAddNew?: () => void;
    'aria-label': string;
  }) => (
    <div>
      <select aria-label={ariaLabel} value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{placeholder ?? 'Selecionar'}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {onAddNew ? (
        <button type="button" onClick={onAddNew}>
          {addNewLabel}
        </button>
      ) : null}
    </div>
  )
}));

vi.mock('../../shared/CurrencyInput', async () => {
  // O valor principal é simplificado; os valores por pagador (commitOn="blur") usam o componente real.
  const actual = await vi.importActual<typeof import('../../shared/CurrencyInput')>('../../shared/CurrencyInput');
  return {
    CurrencyInput: (props: { value: number; onChange: (value: number | null) => void; commitOn?: 'change' | 'blur' }) =>
      props.commitOn === 'blur' ? (
        <actual.CurrencyInput {...props} />
      ) : (
        <input aria-label="Valor" value={props.value || ''} onChange={(event) => props.onChange(Number(event.target.value) || null)} />
      )
  };
});

vi.mock('../../features/cadastros/quick-add/QuickAddPessoaModal', () => ({
  QuickAddPessoaModal: ({
    open,
    onClose,
    onSuccess
  }: {
    open: boolean;
    onClose: () => void;
    onSuccess: (newId: string, label: string) => void;
  }) =>
    open ? (
      <div role="dialog" aria-label="Nova pessoa">
        <button type="button" onClick={() => onSuccess('p-new', 'Pessoa nova')}>
          Salvar pessoa
        </button>
        <button type="button" onClick={onClose}>
          Fechar pessoa
        </button>
      </div>
    ) : null
}));

vi.mock('../../features/cadastros/quick-add/QuickAddFormaPagamentoModal', () => ({
  QuickAddFormaPagamentoModal: ({
    open,
    onClose,
    onSuccess
  }: {
    open: boolean;
    onClose: () => void;
    onSuccess: (newId: string, label: string) => void;
  }) =>
    open ? (
      <div role="dialog" aria-label="Nova forma de pagamento">
        <button type="button" onClick={() => onSuccess('f-new', 'Pix novo')}>
          Salvar forma
        </button>
        <button type="button" onClick={onClose}>
          Fechar forma
        </button>
      </div>
    ) : null
}));

vi.mock('../../features/cadastros/quick-add/QuickAddContaGerencialModal', () => ({
  QuickAddContaGerencialModal: ({
    open,
    onClose,
    onSuccess,
    defaultTipo
  }: {
    open: boolean;
    onClose: () => void;
    onSuccess: (newId: string, label: string) => void;
    defaultTipo: string;
  }) =>
    open ? (
      <div role="dialog" aria-label={`Nova conta gerencial ${defaultTipo}`}>
        <button type="button" onClick={() => onSuccess('cg-new', `${defaultTipo} nova`)}>
          Salvar conta
        </button>
        <button type="button" onClick={onClose}>
          Fechar conta
        </button>
      </div>
    ) : null
}));

vi.mock('../../features/cadastros/quick-add/QuickAddCartaoModal', () => ({
  QuickAddCartaoModal: ({
    open,
    onClose,
    onSuccess
  }: {
    open: boolean;
    onClose: () => void;
    onSuccess: (newId: string, label: string) => void;
  }) =>
    open ? (
      <div role="dialog" aria-label="Novo cartao">
        <button type="button" onClick={() => onSuccess('card-new', 'Cartao novo')}>
          Salvar cartao
        </button>
        <button type="button" onClick={onClose}>
          Fechar cartao
        </button>
      </div>
    ) : null
}));

vi.mock('../../services/http/cadastros-api', () => ({
  cadastrosApi: {
    pessoas: { listar: vi.fn() },
    formasPagamento: { listar: vi.fn() },
    cartoes: { listar: vi.fn() },
    contasGerenciais: { listar: vi.fn() },
    contasBancarias: { listar: vi.fn() }
  }
}));

vi.mock('../../features/cadastros/quick-add/QuickAddContaBancariaModal', () => ({
  QuickAddContaBancariaModal: ({
    open,
    onClose,
    onSuccess
  }: {
    open: boolean;
    onClose: () => void;
    onSuccess: (newId: string, label: string) => void;
  }) =>
    open ? (
      <div role="dialog" aria-label="Nova conta bancaria">
        <button type="button" onClick={() => onSuccess('cb-new', 'Conta nova')}>
          Salvar conta bancaria
        </button>
        <button type="button" onClick={onClose}>
          Fechar conta bancaria
        </button>
      </div>
    ) : null
}));

vi.mock('../../services/http/financeiro-api', () => ({
  financeiroApi: {
    contasPagar: { criar: vi.fn(), listar: vi.fn(), obterPorId: vi.fn() },
    contasReceber: { criar: vi.fn(), listar: vi.fn() },
    transferencias: { criar: vi.fn() }
  }
}));

vi.mock('../../store/notification-store', () => ({
  notify: vi.fn()
}));

vi.mock('../../services/http/api-error', () => ({
  getApiErrorMessage: () => 'Erro de API',
  isFaturaIndisponivelError: (error: { fatura?: boolean } | undefined) => error?.fatura === true,
  getContasDuplicadas: (error: { duplicadas?: unknown[] } | undefined) => error?.duplicadas ?? null
}));

const contasBancariasResponse = {
  items: [
    { id: 'cb1', nome: 'Conta Corrente' },
    { id: 'cb2', nome: 'Conta Poupança' }
  ]
};

const pessoasResponse = {
  items: [
    { id: 'p1', nome: 'Mercado', ehPagador: false, ehRecebedor: true },
    { id: 'r1', nome: 'Responsavel', ehPagador: true, ehRecebedor: true },
    { id: 'r2', nome: 'Responsavel Dois', ehPagador: true, ehRecebedor: true }
  ]
};

const formasResponse = {
  items: [
    { id: 'f-card', nome: 'Cartao', ehCartao: true },
    { id: 'f-pix', nome: 'Pix', ehCartao: false }
  ]
};

const cartoesResponse = {
  items: [{ id: 'c1', nome: 'Visa', numeroFinal: '1234' }]
};

const despesasResponse = {
  items: [
    { id: 'cd1', codigo: '1.1', descricao: 'Mercado', aceitaLancamentos: true },
    { id: 'cd-sintetica', codigo: '1', descricao: 'Despesas', aceitaLancamentos: false }
  ]
};

const receitasResponse = {
  items: [{ id: 'cr1', codigo: '2.1', descricao: 'Salario', aceitaLancamentos: true }]
};

const recebedoresResponse = {
  items: [{ id: 'p1', nome: 'Mercado', ehPagador: false, ehRecebedor: true }]
};

const membrosResponse = {
  items: [
    { id: 'r1', nome: 'Responsavel', ehPagador: true, ehRecebedor: true },
    { id: 'r2', nome: 'Responsavel Dois', ehPagador: true, ehRecebedor: true }
  ]
};

const pagadoresResponse = {
  items: [
    { id: 'r1', nome: 'Responsavel', ehPagador: true },
    { id: 'r2', nome: 'Responsavel Dois', ehPagador: true }
  ]
};

function mockSuccessfulOptions() {
  vi.mocked(cadastrosApi.pessoas.listar).mockImplementation((filters: Record<string, unknown>) => {
    if (filters.ehPagador === true && filters.ehRecebedor === true) return Promise.resolve(membrosResponse as never);
    if (filters.ehRecebedor === true) return Promise.resolve(recebedoresResponse as never);
    if (filters.ehPagador === true) return Promise.resolve(pagadoresResponse as never);
    return Promise.resolve(pessoasResponse as never);
  });
  vi.mocked(cadastrosApi.formasPagamento.listar).mockResolvedValue(formasResponse as never);
  vi.mocked(cadastrosApi.cartoes.listar).mockResolvedValue(cartoesResponse as never);
  vi.mocked(cadastrosApi.contasGerenciais.listar).mockImplementation((filters: { tipo?: string }) =>
    Promise.resolve((filters.tipo === 'Receita' ? receitasResponse : despesasResponse) as never)
  );
  vi.mocked(cadastrosApi.contasBancarias.listar).mockResolvedValue(contasBancariasResponse as never);
}

function createTestQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

function Wrapper({ children }: { children: React.ReactNode }) {
  return <QueryClientProvider client={createTestQueryClient()}>{children}</QueryClientProvider>;
}

async function openQuickLaunch() {
  const user = userEvent.setup();
  render(
    <>
      <main data-testid="admin-shell" aria-hidden="false" />
      <QuickLaunchButton>Adicionar</QuickLaunchButton>
    </>,
    { wrapper: Wrapper }
  );

  await user.click(screen.getByRole('button', { name: /lan.amento r.pido/i }));
  const dialog = await screen.findByRole('dialog', { name: /lan.amento r.pido/i });
  await waitFor(() => expect(cadastrosApi.pessoas.listar).toHaveBeenCalled());
  return { user, dialog };
}

describe('QuickLaunchButton', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.body.innerHTML = '';
    document.body.style.overflow = '';
    document.body.className = '';
    mockSuccessfulOptions();
    vi.mocked(financeiroApi.contasPagar.criar).mockResolvedValue({} as never);
    vi.mocked(financeiroApi.contasReceber.criar).mockResolvedValue({} as never);
    vi.mocked(financeiroApi.contasPagar.listar).mockResolvedValue({ totalItems: 0, items: [], page: 1, pageSize: 5, totalPages: 0 } as never);
    vi.mocked(financeiroApi.contasReceber.listar).mockResolvedValue({ totalItems: 0, items: [], page: 1, pageSize: 5, totalPages: 0 } as never);
  });

  it('opens the modal, isolates the shell and closes with escape', async () => {
    const { user } = await openQuickLaunch();

    expect(document.body.style.overflow).toBe('hidden');
    expect(document.body).toHaveClass('quick-launch-open');
    expect(screen.getByTestId('admin-shell')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByTestId('admin-shell')).toHaveAttribute('inert');

    await user.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog', { name: /lan.amento r.pido/i })).not.toBeInTheDocument());
    expect(document.body.style.overflow).toBe('');
    expect(document.body).not.toHaveClass('quick-launch-open');
    expect(screen.getByTestId('admin-shell')).toHaveAttribute('aria-hidden', 'false');
    expect(screen.getByTestId('admin-shell')).not.toHaveAttribute('inert');
  });

  it('abas de tipo expõem aria-pressed (CC-02)', async () => {
    const { user, dialog } = await openQuickLaunch();
    const pagar = within(dialog).getByRole('button', { name: /Vou pagar/ });
    const receber = within(dialog).getByRole('button', { name: /Vou receber/ });
    expect(pagar).toHaveAttribute('aria-pressed', 'true');
    expect(receber).toHaveAttribute('aria-pressed', 'false');
    await user.click(receber);
    expect(receber).toHaveAttribute('aria-pressed', 'true');
    // PROD-09: o seletor de tipo fica fora da área rolável dos campos.
    const grupo = within(dialog).getByRole('group', { name: 'Tipo de lançamento' });
    expect(grupo.closest('.overflow-y-auto')).toBeNull();
  });

  it('novo onClose do pai não refaz foco nem scroll-lock com o modal aberto (CC-02)', async () => {
    const onCloseA = vi.fn();
    const onCloseB = vi.fn();
    const { rerender } = render(<QuickLaunchModal onClose={onCloseA} />, { wrapper: Wrapper });
    await screen.findByRole('dialog', { name: /lan.amento r.pido/i });
    const input = screen.getByLabelText('Descrição');
    input.focus();
    rerender(<QuickLaunchModal onClose={onCloseB} />);
    expect(document.activeElement).toBe(input);
    expect(document.body.style.overflow).toBe('hidden');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCloseB).toHaveBeenCalledTimes(1);
    expect(onCloseA).not.toHaveBeenCalled();
  });

  it('creates a payable entry and requires card when the payment method is card-based', async () => {
    const { user, dialog } = await openQuickLaunch();

    await user.type(within(dialog).getByPlaceholderText(/mercado/i), 'Compra do mes');
    await user.type(within(dialog).getByLabelText('Valor'), '120');
    await user.selectOptions(await within(dialog).findByLabelText('Recebedor'), 'p1');
    await user.selectOptions(within(dialog).getByLabelText(/adicionar pagador/i), 'r1');
    await user.selectOptions(within(dialog).getByLabelText('Forma de pagamento'), 'f-card');
    await user.selectOptions(within(dialog).getByLabelText('Categoria'), 'cd1');

    expect(within(dialog).getByLabelText(/cart.o de cr.dito/i)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /^Lan./i })).toBeDisabled();

    await user.selectOptions(within(dialog).getByLabelText(/cart.o de cr.dito/i), 'c1');
    await user.click(within(dialog).getByRole('button', { name: /^Lan./i }));

    await waitFor(() => expect(financeiroApi.contasPagar.criar).toHaveBeenCalledTimes(1));
    expect(financeiroApi.contasPagar.criar).toHaveBeenCalledWith(
      expect.objectContaining({
        descricao: 'Compra do mes',
        valorOriginal: 120,
        recebedorId: 'p1',
        pagadorId: 'r1',
        formaPagamentoId: 'f-card',
        cartaoId: 'c1',
        rateios: [{ contaGerencialId: 'cd1', valor: 120 }]
      })
    );
    expect(notify).toHaveBeenCalledWith('success', expect.stringMatching(/lan.amento criado/i), 'Compra do mes');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /lan.amento r.pido/i })).not.toBeInTheDocument());
  });

  it('uses quick-add selections for receivable entries and keeps the modal open on API errors', async () => {
    vi.mocked(financeiroApi.contasReceber.criar).mockRejectedValueOnce(new Error('falha'));
    const { user, dialog } = await openQuickLaunch();

    await user.click(within(dialog).getByRole('button', { name: /vou receber/i }));
    await user.type(within(dialog).getByPlaceholderText(/sal.rio/i), 'Servico prestado');
    await user.type(within(dialog).getByLabelText('Valor'), '300');

    await user.click(within(dialog).getAllByRole('button', { name: 'Nova pessoa' })[0]);
    await user.click(screen.getByRole('button', { name: 'Salvar pessoa' }));
    await user.selectOptions(within(dialog).getByLabelText(/adicionar pagador/i), 'r1');
    await user.click(within(dialog).getByRole('button', { name: 'Nova forma de pagamento' }));
    await user.click(screen.getByRole('button', { name: 'Salvar forma' }));
    await user.click(within(dialog).getByRole('button', { name: 'Nova categoria' }));
    expect(screen.getByRole('dialog', { name: 'Nova conta gerencial Receita' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Salvar conta' }));

    await user.click(within(dialog).getByRole('button', { name: /^Lan./i }));

    await waitFor(() => expect(financeiroApi.contasReceber.criar).toHaveBeenCalledTimes(1));
    expect(financeiroApi.contasReceber.criar).toHaveBeenCalledWith(
      expect.objectContaining({
        descricao: 'Servico prestado',
        valorOriginal: 300,
        recebedorId: 'p-new',
        pagadorId: 'r1',
        formaPagamentoId: 'f-new',
        cartaoId: null,
        rateios: [{ contaGerencialId: 'cg-new', valor: 300 }]
      })
    );
    expect(notify).toHaveBeenCalledWith('error', expect.stringMatching(/falha ao criar lan.amento/i), 'Erro de API');
    expect(screen.getByRole('dialog', { name: /lan.amento r.pido/i })).toBeInTheDocument();
  });

  it('notifies when option loading fails', async () => {
    vi.mocked(cadastrosApi.pessoas.listar).mockRejectedValueOnce(new Error('falha'));

    await openQuickLaunch();

    await waitFor(() =>
      expect(notify).toHaveBeenCalledWith('error', expect.stringMatching(/falha ao carregar op..es do lan.amento r.pido/i))
    );
  });

  it('passes quantidadeParcelas in the API payload', async () => {
    const { user, dialog } = await openQuickLaunch();

    await user.type(within(dialog).getByPlaceholderText(/mercado/i), 'Teste parcelas');
    await user.type(within(dialog).getByLabelText('Valor'), '300');
    fireEvent.change(within(dialog).getByLabelText('Número de parcelas'), { target: { value: '3' } });
    await user.selectOptions(await within(dialog).findByLabelText('Recebedor'), 'p1');
    await user.selectOptions(within(dialog).getByLabelText(/adicionar pagador/i), 'r1');
    await user.selectOptions(within(dialog).getByLabelText('Forma de pagamento'), 'f-pix');
    await user.selectOptions(within(dialog).getByLabelText('Categoria'), 'cd1');

    await user.click(within(dialog).getByRole('button', { name: /^Lan./i }));

    await waitFor(() => expect(financeiroApi.contasPagar.criar).toHaveBeenCalledTimes(1));
    expect(financeiroApi.contasPagar.criar).toHaveBeenCalledWith(
      expect.objectContaining({ quantidadeParcelas: 3 })
    );
  });

  it('auto-fills pagador from conta gerencial membroPadraoId', async () => {
    vi.mocked(cadastrosApi.contasGerenciais.listar).mockImplementation((filters: { tipo?: string }) => {
      if (filters.tipo === 'Receita') return Promise.resolve(receitasResponse as never);
      return Promise.resolve({
        items: [
          { id: 'cd1', codigo: '1.1', descricao: 'Mercado', aceitaLancamentos: true, membroPadraoId: 'r1' }
        ]
      } as never);
    });

    const { user, dialog } = await openQuickLaunch();

    await user.selectOptions(await within(dialog).findByLabelText('Categoria'), 'cd1');

    // Auto-fill adds pagador as a chip — verify via the remove button's aria-label
    await waitFor(() => {
      expect(within(dialog).getByRole('button', { name: /Remover Responsavel/i })).toBeInTheDocument();
    });
  });

  it('renders "Já liquidada?" toggle inline alongside the payment form (not full-row)', async () => {
    const { dialog } = await openQuickLaunch();

    const toggle = await within(dialog).findByRole('switch', { name: /j. liquidada/i });
    // The toggle must NOT be in a md:col-span-2 container (it's now inline, sharing a row)
    expect(toggle.closest('[class*="col-span-2"]')).toBeNull();
  });

  it('switches to transferencia tipo and submits a transfer', async () => {
    vi.mocked(financeiroApi.transferencias.criar).mockResolvedValue(undefined as never);
    const { user, dialog } = await openQuickLaunch();

    await user.click(within(dialog).getByRole('button', { name: /transferir/i }));

    // Should now show conta origem/destino selects
    await waitFor(() =>
      expect(within(dialog).getByLabelText(/Conta origem/i)).toBeInTheDocument()
    );

    await user.type(within(dialog).getByLabelText('Valor'), '500');
    await user.selectOptions(within(dialog).getByLabelText(/Conta origem/i), 'cb1');
    await user.selectOptions(within(dialog).getByLabelText(/Conta destino/i), 'cb2');

    await user.click(within(dialog).getByRole('button', { name: /^Transferir$/i }));

    await waitFor(() => expect(financeiroApi.transferencias.criar).toHaveBeenCalledTimes(1));
    expect(financeiroApi.transferencias.criar).toHaveBeenCalledWith(
      expect.objectContaining({
        contaBancariaOrigemId: 'cb1',
        contaBancariaDestinoId: 'cb2',
        valor: 500
      })
    );
    expect(notify).toHaveBeenCalledWith('success', 'Transferência registrada');
  });

  it('mostra chips com QLValorInput para multiplos pagadores e envia pagadoresAdicionaisIds', async () => {
    const { user, dialog } = await openQuickLaunch();

    await user.type(within(dialog).getByPlaceholderText(/mercado/i), 'Rateio teste');
    await user.type(within(dialog).getByLabelText('Valor'), '200');
    await user.selectOptions(await within(dialog).findByLabelText('Recebedor'), 'p1');

    // Selecionar auto-adiciona (não há botão add externo)
    await user.selectOptions(within(dialog).getByLabelText(/adicionar pagador/i), 'r1');

    // Chip do primeiro pagador aparece
    await waitFor(() =>
      expect(within(dialog).getByRole('button', { name: /Remover Responsavel$/i })).toBeInTheDocument()
    );

    await user.selectOptions(within(dialog).getByLabelText(/adicionar pagador/i), 'r2');

    // Chip do segundo pagador aparece e QLValorInputs ficam visíveis (count > 1)
    await waitFor(() =>
      expect(within(dialog).getByRole('button', { name: /Remover Responsavel Dois/i })).toBeInTheDocument()
    );
    // Dois inputs de valor devem existir (QLValorInput para cada pagador)
    const valorInputs = within(dialog).getAllByDisplayValue(/R\$/);
    expect(valorInputs.length).toBeGreaterThanOrEqual(2);

    await user.selectOptions(within(dialog).getByLabelText('Forma de pagamento'), 'f-pix');
    await user.selectOptions(within(dialog).getByLabelText('Categoria'), 'cd1');
    // Com 2+ pagadores a escolha é obrigatória e não tem padrão.
    expect(within(dialog).getByRole('button', { name: /^Lan./i })).toBeDisabled();
    await user.click(within(dialog).getByRole('radio', { name: /1 conta com todos/i }));
    await user.selectOptions(within(dialog).getByLabelText(/Quem paga a conta única/i), 'r2');
    await user.click(within(dialog).getByRole('button', { name: /^Lan./i }));

    await waitFor(() => expect(financeiroApi.contasPagar.criar).toHaveBeenCalledTimes(1));
    expect(financeiroApi.contasPagar.criar).toHaveBeenCalledWith(
      expect.objectContaining({
        pagadorId: 'r2',
        pagadoresAdicionaisIds: ['r2', 'r1'],
        modoDivisao: 'ContaUnica'
      })
    );
  });

  it('remove pagador secundario mantendo o primario como chip', async () => {
    const { user, dialog } = await openQuickLaunch();

    await user.selectOptions(await within(dialog).findByLabelText(/adicionar pagador/i), 'r1');
    await user.selectOptions(within(dialog).getByLabelText(/adicionar pagador/i), 'r2');

    await waitFor(() =>
      expect(within(dialog).getByRole('button', { name: /Remover Responsavel Dois/i })).toBeInTheDocument()
    );

    // Remove o secundário (else branch em removeResp)
    await user.click(within(dialog).getByRole('button', { name: /Remover Responsavel Dois/i }));

    await waitFor(() =>
      expect(within(dialog).queryByRole('button', { name: /Remover Responsavel Dois/i })).not.toBeInTheDocument()
    );
    // Primário permanece
    expect(within(dialog).getByRole('button', { name: /Remover Responsavel$/i })).toBeInTheDocument();
    // Com apenas 1 pagador, nenhum QLValorInput deve aparecer (count <= 1)
    expect(within(dialog).queryAllByDisplayValue(/R\$/).length).toBe(0);
  });

  it('fecha QuickAdd modals via handler onClose sem salvar', async () => {
    const { user, dialog } = await openQuickLaunch();

    // Abre QuickAddPessoa e fecha via onClose
    await user.click(within(dialog).getAllByRole('button', { name: 'Nova pessoa' })[0]);
    expect(screen.getByRole('dialog', { name: 'Nova pessoa' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Fechar pessoa' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Nova pessoa' })).not.toBeInTheDocument());

    // Abre QuickAddFormaPagamento e fecha via onClose
    await user.click(within(dialog).getByRole('button', { name: 'Nova forma de pagamento' }));
    expect(screen.getByRole('dialog', { name: 'Nova forma de pagamento' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Fechar forma' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Nova forma de pagamento' })).not.toBeInTheDocument());

    // Abre QuickAddContaGerencial e fecha via onClose
    await user.click(within(dialog).getByRole('button', { name: 'Nova categoria' }));
    await user.click(screen.getByRole('button', { name: 'Fechar conta' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /Nova conta gerencial/i })).not.toBeInTheDocument());
  });

  it('QLValorInput: focus mostra valor raw, blur com novo valor distribui remainder e envia valoresPorPagador', async () => {
    const { user, dialog } = await openQuickLaunch();

    await user.type(within(dialog).getByPlaceholderText(/mercado/i), 'Teste valor');
    await user.type(within(dialog).getByLabelText('Valor'), '200');
    await user.selectOptions(await within(dialog).findByLabelText('Recebedor'), 'p1');

    await user.selectOptions(within(dialog).getByLabelText(/adicionar pagador/i), 'r1');
    await user.selectOptions(within(dialog).getByLabelText(/adicionar pagador/i), 'r2');

    await waitFor(() =>
      expect(within(dialog).getByRole('button', { name: /Remover Responsavel Dois/i })).toBeInTheDocument()
    );

    // Chip inputs mostram valor formatado (unfocused branch)
    const valorInputs = within(dialog).getAllByDisplayValue(/R\$/);
    expect(valorInputs).toHaveLength(2);

    // Focus no primeiro chip → mostra raw (focused branch)
    fireEvent.focus(valorInputs[0]);
    const rawInput = valorInputs[0];
    expect(rawInput).toHaveValue('100');
    fireEvent.change(rawInput, { target: { value: '150,00' } });
    fireEvent.blur(rawInput);

    // Após blur: handleValorChange distribui remainder (50) ao outro chip
    await waitFor(() => {
      const inputs = within(dialog).getAllByDisplayValue(/R\$/);
      expect(inputs).toHaveLength(2);
    });

    await user.selectOptions(within(dialog).getByLabelText('Forma de pagamento'), 'f-pix');
    await user.selectOptions(within(dialog).getByLabelText('Categoria'), 'cd1');
    await user.click(within(dialog).getByRole('radio', { name: /1 conta para cada pessoa/i }));
    await user.click(within(dialog).getByRole('button', { name: /^Lan./i }));

    await waitFor(() => expect(financeiroApi.contasPagar.criar).toHaveBeenCalledTimes(1));
    // valoresOk = true → payload inclui valoresPorPagador
    expect(financeiroApi.contasPagar.criar).toHaveBeenCalledWith(
      expect.objectContaining({
        pagadoresAdicionaisIds: ['r1', 'r2'],
        valoresPorPagador: [150, 50],
        modoDivisao: 'ContaPorPessoa'
      })
    );
  });

  it('divisão entre pagadores que não fecha o valor bloqueia o lançamento (BUG-40)', async () => {
    const { user, dialog } = await openQuickLaunch();

    await user.type(within(dialog).getByPlaceholderText(/mercado/i), 'Divisão errada');
    await user.type(within(dialog).getByLabelText('Valor'), '200');
    await user.selectOptions(await within(dialog).findByLabelText('Recebedor'), 'p1');
    await user.selectOptions(within(dialog).getByLabelText(/adicionar pagador/i), 'r1');
    await user.selectOptions(within(dialog).getByLabelText(/adicionar pagador/i), 'r2');
    await user.selectOptions(within(dialog).getByLabelText('Forma de pagamento'), 'f-pix');
    await user.selectOptions(within(dialog).getByLabelText('Categoria'), 'cd1');

    const [primeiro] = within(dialog).getAllByDisplayValue(/R\$/);
    fireEvent.focus(primeiro);
    const raw = within(dialog).getAllByDisplayValue(/100[,.]00/)[0];
    fireEvent.change(raw, { target: { value: '250,00' } });
    fireEvent.blur(raw);

    await waitFor(() => expect(within(dialog).getByText(/excede/)).toBeInTheDocument());
    expect(within(dialog).getByRole('button', { name: /^Lan./i })).toBeDisabled();
    await user.click(within(dialog).getByRole('button', { name: /^Lan./i }));
    expect(financeiroApi.contasPagar.criar).not.toHaveBeenCalled();
  });

  it('mudar o valor descarta a divisão manual e volta à divisão igual (BUG-40)', async () => {
    const { user, dialog } = await openQuickLaunch();

    await user.type(within(dialog).getByPlaceholderText(/mercado/i), 'Divisão nova');
    await user.type(within(dialog).getByLabelText('Valor'), '100');
    await user.selectOptions(await within(dialog).findByLabelText('Recebedor'), 'p1');
    await user.selectOptions(within(dialog).getByLabelText(/adicionar pagador/i), 'r1');
    await user.selectOptions(within(dialog).getByLabelText(/adicionar pagador/i), 'r2');
    await user.selectOptions(within(dialog).getByLabelText('Forma de pagamento'), 'f-pix');
    await user.selectOptions(within(dialog).getByLabelText('Categoria'), 'cd1');

    const [primeiro] = within(dialog).getAllByDisplayValue(/R\$/);
    fireEvent.focus(primeiro);
    const raw = primeiro;
    expect(raw).toHaveValue('50');
    fireEvent.change(raw, { target: { value: '70,00' } });
    fireEvent.blur(raw);
    await waitFor(() => expect(within(dialog).getByDisplayValue(/R\$\s?30,00/)).toBeInTheDocument());

    const valor = within(dialog).getByLabelText('Valor');
    await user.clear(valor);
    await user.type(valor, '200');

    await waitFor(() => expect(within(dialog).getAllByDisplayValue(/R\$\s?100,00/)).toHaveLength(2));
    await user.click(within(dialog).getByRole('radio', { name: /1 conta para cada pessoa/i }));
    await user.click(within(dialog).getByRole('button', { name: /^Lan./i }));
    await waitFor(() => expect(financeiroApi.contasPagar.criar).toHaveBeenCalledTimes(1));
    const payload = vi.mocked(financeiroApi.contasPagar.criar).mock.calls[0][0] as { valorOriginal: number; valoresPorPagador?: number[] };
    expect(payload.valorOriginal).toBe(200);
    expect(payload.valoresPorPagador ?? [100, 100]).toEqual([100, 100]);
  });

  it('divisão igual entre pagadores mostra ✓ quando fecha o valor (BUG-40)', async () => {
    const { user, dialog } = await openQuickLaunch();
    await user.type(within(dialog).getByLabelText('Valor'), '100');
    await user.selectOptions(await within(dialog).findByLabelText(/adicionar pagador/i), 'r1');
    await user.selectOptions(within(dialog).getByLabelText(/adicionar pagador/i), 'r2');
    expect(within(dialog).getAllByDisplayValue(/R\$\s?50,00/)).toHaveLength(2);
    expect(within(dialog).getByText(/R\$\s?100,00 ✓/)).toBeInTheDocument();
  });

  it('shows confirm-close dialog when dirty form receives close request', async () => {
    const { user, dialog } = await openQuickLaunch();

    await user.type(within(dialog).getByPlaceholderText(/mercado/i), 'Teste');

    // Press escape to trigger requestClose on dirty form
    await user.keyboard('{Escape}');

    // Confirm close dialog should appear ("Descartar dados?")
    expect(await screen.findByText(/Descartar dados/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Continuar editando/i })).toBeInTheDocument();
    // Dismiss it
    await user.click(screen.getByRole('button', { name: /Continuar editando/i }));
    await waitFor(() => {
      expect(screen.queryByText(/Descartar dados/i)).not.toBeInTheDocument();
    });
  });

  it('gerar reembolso de ContaReceber inverte pessoaId e membroId no onGerarReembolso', async () => {
    const onGerarReembolso = vi.fn();
    const user = userEvent.setup();

    render(
      <QuickLaunchModal
        onClose={vi.fn()}
        onGerarReembolso={onGerarReembolso}
      />,
      { wrapper: Wrapper }
    );

    const dialog = await screen.findByRole('dialog', { name: /lan.amento r.pido/i });
    await waitFor(() => expect(cadastrosApi.pessoas.listar).toHaveBeenCalled());

    await user.click(within(dialog).getByRole('button', { name: /vou receber/i }));

    await user.type(within(dialog).getByPlaceholderText(/sal.rio/i), 'Vale salario');
    await user.type(within(dialog).getByLabelText('Valor'), '1000');
    await user.selectOptions(await within(dialog).findByLabelText('Recebedor'), 'r1');
    await user.selectOptions(within(dialog).getByLabelText(/adicionar pagador/i), 'r2');
    await user.selectOptions(within(dialog).getByLabelText('Forma de pagamento'), 'f-pix');
    await user.selectOptions(within(dialog).getByLabelText('Categoria'), 'cr1');

    await user.click(within(dialog).getByRole('switch', { name: /gerar reembolso/i }));

    vi.mocked(financeiroApi.contasReceber.criar).mockResolvedValueOnce({ id: 'cr-456' } as never);
    await user.click(within(dialog).getByRole('button', { name: /^Lan./i }));

    await waitFor(() => expect(onGerarReembolso).toHaveBeenCalledTimes(1));
    expect(onGerarReembolso).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: 'pagar',
        pessoaId: 'r2',
        pessoaNome: 'Responsavel Dois',
        membroId: 'r1',
        membroNome: 'Responsavel',
        pagadoresAdicionaisIds: undefined,
        contaVinculadaOrigemId: 'cr-456'
      })
    );
  });

  it('gerar reembolso de ContaPagar pré-preenche quem pagou como recebedor e quem recebeu como pagador', async () => {
    const onGerarReembolso = vi.fn();
    const user = userEvent.setup();

    render(
      <QuickLaunchModal
        onClose={vi.fn()}
        onGerarReembolso={onGerarReembolso}
      />,
      { wrapper: Wrapper }
    );

    const dialog = await screen.findByRole('dialog', { name: /lan.amento r.pido/i });
    await waitFor(() => expect(cadastrosApi.pessoas.listar).toHaveBeenCalled());

    await user.type(within(dialog).getByPlaceholderText(/mercado/i), 'Almoco');
    await user.type(within(dialog).getByLabelText('Valor'), '100');
    await user.selectOptions(await within(dialog).findByLabelText('Recebedor'), 'p1');
    await user.selectOptions(within(dialog).getByLabelText(/adicionar pagador/i), 'r1');
    await user.selectOptions(within(dialog).getByLabelText('Forma de pagamento'), 'f-pix');
    await user.selectOptions(within(dialog).getByLabelText('Categoria'), 'cd1');

    await user.click(within(dialog).getByRole('switch', { name: /gerar reembolso/i }));

    vi.mocked(financeiroApi.contasPagar.criar).mockResolvedValueOnce({ id: 'cp-789' } as never);
    await user.click(within(dialog).getByRole('button', { name: /^Lan./i }));

    await waitFor(() => expect(onGerarReembolso).toHaveBeenCalledTimes(1));
    // Conta a receber do reembolso: quem pagou (r1) recebe de volta; o pagador é a outra parte (p1).
    expect(onGerarReembolso).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: 'receber',
        pessoaId: 'r1',
        pessoaNome: 'Responsavel',
        membroId: 'p1',
        membroNome: 'Mercado',
        pagadoresAdicionaisIds: undefined,
        contaVinculadaOrigemId: 'cp-789'
      })
    );
  });

  it('"Vou receber" + "Salvar e lançar outro" envia recebedor e pagador nos campos certos', async () => {
    const user = userEvent.setup();
    render(<QuickLaunchModal onClose={vi.fn()} />, { wrapper: Wrapper });

    const dialog = await screen.findByRole('dialog', { name: /lan.amento r.pido/i });
    await waitFor(() => expect(cadastrosApi.pessoas.listar).toHaveBeenCalled());

    await user.click(within(dialog).getByRole('button', { name: /vou receber/i }));
    await user.type(within(dialog).getByPlaceholderText(/sal.rio/i), 'Vale salario');
    await user.type(within(dialog).getByLabelText('Valor'), '1000');
    await user.selectOptions(await within(dialog).findByLabelText('Recebedor'), 'r1');
    await user.selectOptions(within(dialog).getByLabelText(/adicionar pagador/i), 'r2');
    await user.selectOptions(within(dialog).getByLabelText('Forma de pagamento'), 'f-pix');
    await user.selectOptions(within(dialog).getByLabelText('Categoria'), 'cr1');

    vi.mocked(financeiroApi.contasReceber.criar).mockResolvedValueOnce({ id: 'cr-789' } as never);
    await user.click(within(dialog).getByRole('button', { name: /Salvar e lan.ar outro/i }));

    await waitFor(() => expect(financeiroApi.contasReceber.criar).toHaveBeenCalledTimes(1));
    expect(financeiroApi.contasReceber.criar).toHaveBeenCalledWith(
      expect.objectContaining({ recebedorId: 'r1', pagadorId: 'r2' })
    );
    // A duplicidade não é mais conferida pela listagem no front: é o backend que avisa (409).
    expect(financeiroApi.contasReceber.listar).not.toHaveBeenCalled();
  });

  it('aviso de duplicata do backend abre o modal e "Criar mesmo assim" reenvia com criarMesmoAssim', async () => {
    const user = userEvent.setup();
    render(<QuickLaunchModal onClose={vi.fn()} />, { wrapper: Wrapper });

    const dialog = await screen.findByRole('dialog', { name: /lan.amento r.pido/i });
    await waitFor(() => expect(cadastrosApi.pessoas.listar).toHaveBeenCalled());

    await user.click(within(dialog).getByRole('button', { name: /vou receber/i }));
    await user.type(within(dialog).getByPlaceholderText(/sal.rio/i), 'Vale salario');
    await user.type(within(dialog).getByLabelText('Valor'), '1000');
    await user.selectOptions(await within(dialog).findByLabelText('Recebedor'), 'r1');
    await user.selectOptions(within(dialog).getByLabelText(/adicionar pagador/i), 'r2');
    await user.selectOptions(within(dialog).getByLabelText('Forma de pagamento'), 'f-pix');
    await user.selectOptions(within(dialog).getByLabelText('Categoria'), 'cr1');

    vi.mocked(financeiroApi.contasReceber.criar)
      .mockRejectedValueOnce({
        duplicadas: [
          { id: 'd1', descricao: 'Vale salario', pessoaNome: 'Fulano', valorLiquido: 1000, dataVencimento: '2026-04-20', statusNome: 'Pendente', statusCodigo: 'PENDENTE' }
        ]
      })
      .mockResolvedValueOnce({ id: 'cr-dup' } as never);
    await user.click(within(dialog).getByRole('button', { name: /Salvar e lan.ar outro/i }));

    await user.click(await screen.findByRole('button', { name: /Criar mesmo assim/i }));
    await waitFor(() => expect(financeiroApi.contasReceber.criar).toHaveBeenCalledTimes(2));
    expect(vi.mocked(financeiroApi.contasReceber.criar).mock.calls[0][0]).not.toHaveProperty('criarMesmoAssim');
    expect(financeiroApi.contasReceber.criar).toHaveBeenLastCalledWith(expect.objectContaining({ criarMesmoAssim: true }));
  });

  async function preencherReceita(user: ReturnType<typeof userEvent.setup>) {
    const dialog = await screen.findByRole('dialog', { name: /lan.amento r.pido/i });
    await waitFor(() => expect(cadastrosApi.pessoas.listar).toHaveBeenCalled());
    await user.click(within(dialog).getByRole('button', { name: /vou receber/i }));
    await user.type(within(dialog).getByPlaceholderText(/sal.rio/i), 'Vale salario');
    await user.type(within(dialog).getByLabelText('Valor'), '1000');
    await user.selectOptions(await within(dialog).findByLabelText('Recebedor'), 'r1');
    await user.selectOptions(within(dialog).getByLabelText(/adicionar pagador/i), 'r2');
    await user.selectOptions(within(dialog).getByLabelText('Forma de pagamento'), 'f-pix');
    await user.selectOptions(within(dialog).getByLabelText('Categoria'), 'cr1');
    return dialog;
  }

  const duplicadaErro = {
    duplicadas: [
      { id: 'd1', descricao: 'Vale salario', pessoaNome: 'Fulano', valorLiquido: 1000, dataVencimento: '2026-04-20', statusNome: 'Pendente', statusCodigo: 'PENDENTE' }
    ]
  };

  it('PWA: segundo 409 depois de "Criar mesmo assim" mostra o erro', async () => {
    const user = userEvent.setup();
    render(<QuickLaunchModal onClose={vi.fn()} />, { wrapper: Wrapper });
    const dialog = await preencherReceita(user);
    vi.mocked(financeiroApi.contasReceber.criar).mockRejectedValueOnce(duplicadaErro).mockRejectedValueOnce(duplicadaErro);
    await user.click(within(dialog).getByRole('button', { name: /Salvar e lan.ar outro/i }));

    await user.click(await screen.findByRole('button', { name: /Criar mesmo assim/i }));
    await waitFor(() => expect(financeiroApi.contasReceber.criar).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('error', 'Falha ao criar lançamento', expect.any(String)));
    expect(screen.queryByRole('button', { name: /Criar mesmo assim/i })).not.toBeInTheDocument();
  });

  it('PWA: duplicata → fatura indisponível mantém criarMesmoAssim ao incluir na próxima fatura', async () => {
    const user = userEvent.setup();
    render(<QuickLaunchModal onClose={vi.fn()} />, { wrapper: Wrapper });
    const dialog = await preencherReceita(user);
    vi.mocked(financeiroApi.contasReceber.criar)
      .mockRejectedValueOnce(duplicadaErro)
      .mockRejectedValueOnce({ fatura: true })
      .mockResolvedValueOnce({ id: 'cr-ok' } as never);
    await user.click(within(dialog).getByRole('button', { name: /Salvar e lan.ar outro/i }));

    await user.click(await screen.findByRole('button', { name: /Criar mesmo assim/i }));
    await user.click(await screen.findByRole('button', { name: 'Incluir na próxima fatura' }));
    await waitFor(() => expect(financeiroApi.contasReceber.criar).toHaveBeenCalledTimes(3));
    expect(vi.mocked(financeiroApi.contasReceber.criar).mock.calls[2][0]).toEqual(expect.objectContaining({ criarMesmoAssim: true }));
  });

  it('preenche chips com nomes via initialValues.pagadoresAdicionaisIds e membrosNomes', async () => {
    render(
      <QuickLaunchModal
        initialValues={{
          tipo: 'pagar',
          pessoaId: 'p1',
          pessoaNome: 'Mercado',
          membroId: 'r1',
          // membroNome ausente propositalmente — cobre o branch `?? nomes[id]`
          membrosNomes: { r1: 'Responsavel', r2: 'Responsavel Dois' },
          pagadoresAdicionaisIds: ['r2'],
          valor: 200,
          dataVencimento: '2026-09-20',
          descricao: 'Reembolso: Compra',
          quantidadeParcelas: 5
        }}
        isReembolso
        onClose={vi.fn()}
      />,
      { wrapper: Wrapper }
    );

    await waitFor(() => expect(cadastrosApi.pessoas.listar).toHaveBeenCalled());

    // Chips devem exibir nomes (não UUIDs) mesmo antes das queries resolverem
    expect(await screen.findByRole('button', { name: /Remover Responsavel$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Remover Responsavel Dois/i })).toBeInTheDocument();
  });
});

describe('QuickLaunchButton — rodada 2', () => {
  let client: QueryClient;
  function R2Wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  }

  async function openR2() {
    const user = userEvent.setup();
    render(
      <>
        <main data-testid="admin-shell" aria-hidden="false" />
        <QuickLaunchButton>Adicionar</QuickLaunchButton>
      </>,
      { wrapper: R2Wrapper }
    );
    await user.click(screen.getByRole('button', { name: /lan.amento r.pido/i }));
    const dialog = await screen.findByRole('dialog', { name: /lan.amento r.pido/i });
    await within(dialog).findByRole('option', { name: 'Mercado' });
    return { user, dialog };
  }

  async function fillPagar(user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement, descricao = 'Mercado da semana') {
    await user.type(within(dialog).getByLabelText('Descrição'), descricao);
    await user.type(within(dialog).getByLabelText('Valor'), '50');
    await user.selectOptions(within(dialog).getByLabelText('Recebedor'), 'p1');
    if (!within(dialog).queryByRole('button', { name: 'Remover Responsavel' })) {
      await user.selectOptions(within(dialog).getByLabelText(/adicionar pagador/i), 'r1');
    }
    await user.selectOptions(within(dialog).getByLabelText('Forma de pagamento'), 'f-pix');
    await user.selectOptions(within(dialog).getByLabelText('Categoria'), 'cd1');
  }

  beforeEach(() => {
    vi.clearAllMocks();
    document.body.innerHTML = '';
    document.body.style.overflow = '';
    document.body.className = '';
    localStorage.clear();
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    useAuthStore.setState({ currentUser: { userId: 'u1', displayName: 'Ana' } });
    mockSuccessfulOptions();
    vi.mocked(financeiroApi.contasPagar.criar).mockResolvedValue({ id: 'nova' } as never);
    vi.mocked(financeiroApi.contasReceber.criar).mockResolvedValue({ id: 'nova' } as never);
    vi.mocked(financeiroApi.contasPagar.listar).mockResolvedValue({ totalItems: 0, items: [], page: 1, pageSize: 5, totalPages: 0 } as never);
    vi.mocked(financeiroApi.contasReceber.listar).mockResolvedValue({ totalItems: 0, items: [], page: 1, pageSize: 5, totalPages: 0 } as never);
  });

  afterEach(() => useAuthStore.setState({ currentUser: null }));

  it('R2-FE-11: abre com o foco na descrição', async () => {
    const { dialog } = await openR2();
    expect(within(dialog).getByLabelText('Descrição')).toHaveFocus();
  });

  it('R2-FE-11: Enter na descrição envia o formulário completo', async () => {
    const { user, dialog } = await openR2();
    await fillPagar(user, dialog);
    within(dialog).getByLabelText('Descrição').focus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(financeiroApi.contasPagar.criar).toHaveBeenCalledTimes(1));
  });

  it('R2-FE-11: Ctrl+Enter envia de qualquer campo', async () => {
    const { user, dialog } = await openR2();
    await fillPagar(user, dialog);
    within(dialog).getByLabelText('Categoria').focus();
    await user.keyboard('{Control>}{Enter}{/Control}');
    await waitFor(() => expect(financeiroApi.contasPagar.criar).toHaveBeenCalledTimes(1));
  });

  it('R2-FE-11: diz quais campos faltam para lançar', async () => {
    const { user, dialog } = await openR2();
    const lancar = within(dialog).getByRole('button', { name: /^Lan.ar$/ });
    expect(lancar).toBeDisabled();
    const hint = document.getElementById(lancar.getAttribute('aria-describedby') ?? '');
    expect(hint).toHaveTextContent(/Falta preencher: Descrição, Valor, Recebedor, Categoria, Pagador, Forma de pagamento/);
    await fillPagar(user, dialog);
    expect(lancar).toBeEnabled();
    expect(within(dialog).queryByText(/Falta preencher/)).not.toBeInTheDocument();
  });

  it('R2-FE-02: criar pelo lançamento rápido invalida listas e dashboard', async () => {
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const { user, dialog } = await openR2();
    await fillPagar(user, dialog);
    await user.click(within(dialog).getByRole('button', { name: /^Lan.ar$/ }));
    await waitFor(() => expect(financeiroApi.contasPagar.criar).toHaveBeenCalled());
    await waitFor(() => {
      const roots = invalidate.mock.calls.map(([filters]) => (filters?.queryKey as unknown[] | undefined)?.[0]);
      expect(roots).toEqual(expect.arrayContaining(['contas-pagar', 'dashboard', 'movimentacoes', 'agenda']));
    });
  });

  it('R2-FE-13: uma única consulta de pessoas, na chave dos cadastros', async () => {
    await openR2();
    expect(cadastrosApi.pessoas.listar).toHaveBeenCalledTimes(1);
    expect(client.getQueryCache().findAll({ queryKey: ['pessoas'] }).length).toBeGreaterThan(0);
    expect(client.getQueryCache().findAll({ queryKey: ['formas-pagamento'] }).length).toBeGreaterThan(0);
    expect(client.getQueryCache().findAll({ queryKey: ['cartoes'] }).length).toBeGreaterThan(0);
    expect(client.getQueryCache().findAll({ queryKey: ['contas-gerenciais'] }).length).toBeGreaterThan(0);
    expect(client.getQueryCache().findAll({ queryKey: ['contas-bancarias'] }).length).toBeGreaterThan(0);
  });

  it('S1: reabre com a forma de pagamento do último lançamento e sem pagador', async () => {
    const first = await openR2();
    await fillPagar(first.user, first.dialog);
    await first.user.click(within(first.dialog).getByRole('button', { name: /^Lan.ar$/ }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /lan.amento r.pido/i })).not.toBeInTheDocument());

    await first.user.click(screen.getByRole('button', { name: /lan.amento r.pido/i }));
    const dialog = await screen.findByRole('dialog', { name: /lan.amento r.pido/i });
    await waitFor(() => expect(within(dialog).getByLabelText('Forma de pagamento')).toHaveValue('f-pix'));
    expect(within(dialog).queryByRole('button', { name: 'Remover Responsavel' })).not.toBeInTheDocument();
    // Valores lembrados não contam como "dados não salvos".
    await first.user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByText(/Descartar dados/i)).not.toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /lan.amento r.pido/i })).not.toBeInTheDocument());
  });

  it('S6: depois de "Salvar e lançar outro" o foco volta à descrição e Cancelar não pergunta nada', async () => {
    const { user, dialog } = await openR2();
    await fillPagar(user, dialog);
    await user.click(within(dialog).getByRole('button', { name: /Salvar e lan.ar outro/i }));
    await waitFor(() => expect(financeiroApi.contasPagar.criar).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(within(dialog).getByLabelText('Descrição')).toHaveValue(''));
    await waitFor(() => expect(within(dialog).getByLabelText('Descrição')).toHaveFocus());
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByText(/Descartar dados/i)).not.toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /lan.amento r.pido/i })).not.toBeInTheDocument());
  });
});
