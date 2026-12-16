import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useForm } from 'react-hook-form';
import { TermsValueSection } from './TermsValueSection';
import type { FinancialAccountFormApi } from './useFinancialAccountForm';
import type { FinanceiroFormValues } from '../module-config';

function buildMockFormApi(
  form: ReturnType<typeof useForm<FinanceiroFormValues>>,
  overrides: Partial<FinancialAccountFormApi> = {}
): FinancialAccountFormApi {
  return {
    id: undefined,
    control: form.control,
    errors: {} as never,
    isSubmitting: false,
    isValid: true,
    actionLoading: false,
    canEdit: true,
    canAlterarFuturas: false,
    loading: false,
    valorLiquido: 1000,
    totalRateios: 1000,
    watchedValues: form.watch() as never,
    setValue: form.setValue as never,
    formaPagamentoBehavior: { ehCartao: false, baixarAutomaticamente: false } as never,
    fields: [],
    append: vi.fn(),
    remove: vi.fn(),
    handleSubmit: vi.fn() as never,
    errorMessage: undefined,
    detailStatus: undefined,
    detailFaturaStatus: undefined,
    faturaLocked: false,
    origemCompraPlanejadaId: undefined,
    exibeRecorrencia: false,
    grupoParcelamentoId: undefined,
    numeroParcela: undefined,
    recurringStartDatePreview: null,
    automaticRecurringStartPreview: null,
    cardInvoicePreview: null,
    pessoaOptions: [],
    membroOptions: [],
    formaPagamentoOptions: [],
    contaBancariaOptions: [],
    cartaoOptions: [],
    rateioOptions: [],
    pendingValues: null,
    pendingDuplicateValues: null,
    duplicateItems: [],
    pendingFaturaIndisponivelValues: null,
    faturaIndisponivelMessage: null,
    onCancel: vi.fn(),
    cancelar: vi.fn(),
    estornar: vi.fn(),
    onConfirmApenas: vi.fn(),
    onConfirmAlterarFuturas: vi.fn(),
    clearPendingScope: vi.fn(),
    createDespiteDuplicate: vi.fn(),
    cancelDuplicateCheck: vi.fn(),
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
    contaVinculada: null,
    pendingPropagation: null,
    propagarParaVinculada: vi.fn(),
    dismissPropagation: vi.fn(),
    ...overrides,
  } as unknown as FinancialAccountFormApi;
}

function TermsWrapper({
  defaultValues,
  overrides,
  moduloLabel,
}: {
  defaultValues?: Partial<FinanceiroFormValues>;
  overrides?: Partial<FinancialAccountFormApi>;
  moduloLabel?: string;
}) {
  const form = useForm<FinanceiroFormValues>({
    defaultValues: {
      quantidadeParcelas: 1,
      valorOriginal: 100,
      dataVencimento: '2026-08-01',
      dataLiquidacao: '',
      formaPagamentoId: 'fp1',
      ...defaultValues,
    } as never,
  });

  const api = buildMockFormApi(form, {
    watchedValues: form.watch() as never,
    setValue: form.setValue as never,
    ...overrides,
  });

  return <TermsValueSection form={api} moduloLabel={moduloLabel} />;
}

describe('TermsValueSection', () => {
  it('renders default field labels (no cartão, 1 parcela)', () => {
    render(<TermsWrapper />);
    expect(screen.getByText('Data Emissão')).toBeInTheDocument();
    expect(screen.getByText('Data Vencimento')).toBeInTheDocument();
    expect(screen.getByText('Parcelas')).toBeInTheDocument();
    expect(screen.getByText('Valor')).toBeInTheDocument();
  });

  it('shows "Já liquidada?" toggle for contas-pagar (not cartão, new form)', () => {
    render(<TermsWrapper />);
    expect(screen.getByRole('switch')).toBeInTheDocument();
    expect(screen.getByText(/Já liquidada\?/i)).toBeInTheDocument();
  });

  it('shows "Já recebida?" toggle when moduloLabel=receber', () => {
    render(<TermsWrapper moduloLabel="receber" />);
    expect(screen.getByText(/Já recebida\?/i)).toBeInTheDocument();
  });

  it('shows Data de Liquidação label and Liquidada badge when switch toggled on', async () => {
    render(<TermsWrapper />);
    await userEvent.click(screen.getByRole('switch'));
    expect(screen.getByText(/Data de Liquidação/i)).toBeInTheDocument();
    expect(screen.getByText('Liquidada')).toBeInTheDocument();
  });

  it('shows "Recebida" badge for moduloLabel=receber when toggled on', async () => {
    render(<TermsWrapper moduloLabel="receber" />);
    await userEvent.click(screen.getByRole('switch'));
    expect(screen.getByText('Recebida')).toBeInTheDocument();
    expect(screen.getByText(/Data de Recebimento/i)).toBeInTheDocument();
  });

  it('shows "Valor Total" label and parcela mode toggle buttons when qtdParcelas=3', () => {
    render(<TermsWrapper defaultValues={{ quantidadeParcelas: 3, valorOriginal: 300 }} />);
    expect(screen.getByText('Valor Total')).toBeInTheDocument();
    // Mode toggle buttons appear: ÷3x and ×3x
    expect(screen.getByTitle(/Total ÷ 3x/)).toBeInTheDocument();
    expect(screen.getByTitle(/Parcela × 3x/)).toBeInTheDocument();
  });

  it('switches to parcela mode and shows "Valor Parcela" label', async () => {
    render(<TermsWrapper defaultValues={{ quantidadeParcelas: 3, valorOriginal: 300 }} />);
    await userEvent.click(screen.getByTitle(/Parcela × 3x/));
    expect(screen.getByText('Valor Parcela')).toBeInTheDocument();
  });

  it('valor total vindo da parcela é arredondado em centavos (BUG-14)', async () => {
    const setValue = vi.fn();
    render(<TermsWrapper defaultValues={{ quantidadeParcelas: 6, valorOriginal: 300 }} overrides={{ setValue: setValue as never }} />);
    await userEvent.click(screen.getByTitle(/Parcela × 6x/));
    const parcela = screen.getByDisplayValue(/R\$\s?50,00/);
    await userEvent.clear(parcela);
    await userEvent.type(parcela, '16,67');
    await userEvent.tab();
    const totais = setValue.mock.calls.filter(([campo]) => campo === 'valorOriginal').map(([, valor]) => valor);
    expect(totais.at(-1)).toBe(100.02);
    expect(totais.every((valor) => Math.round(valor * 100) / 100 === valor)).toBe(true);
  });

  it('no modo parcela, mudar a quantidade mantém a parcela e recalcula o total (UX-W-25)', async () => {
    render(<TermsWrapper defaultValues={{ quantidadeParcelas: 3, valorOriginal: 300 }} />);
    await userEvent.click(screen.getByTitle(/Parcela × 3x/));
    const quantidade = screen.getByDisplayValue('3');
    await userEvent.clear(quantidade);
    await userEvent.type(quantidade, '5');
    expect(await screen.findByText(/Total:\s*R\$\s?500,00/)).toBeInTheDocument();
    expect(screen.getByDisplayValue(/R\$\s?100,00/)).toBeInTheDocument();
  });

  it('shows "Total:" annotation in parcela mode', async () => {
    render(<TermsWrapper defaultValues={{ quantidadeParcelas: 3, valorOriginal: 300 }} />);
    await userEvent.click(screen.getByTitle(/Parcela × 3x/));
    expect(screen.getByText(/Total:/)).toBeInTheDocument();
  });

  it('shows "Parcela:" annotation in total mode when qtdParcelas > 1', () => {
    render(<TermsWrapper defaultValues={{ quantidadeParcelas: 3, valorOriginal: 300 }} />);
    // Default is total mode; annotation shows per-parcela amount
    expect(screen.getByText(/Parcela:/)).toBeInTheDocument();
  });

  it('hides toggle and date fields for existing record (id set)', () => {
    render(<TermsWrapper overrides={{ id: 'existing-123' }} />);
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it('hides date fields (emissão, vencimento) when ehCartao=true', () => {
    render(
      <TermsWrapper
        overrides={{
          formaPagamentoBehavior: { ehCartao: true, baixarAutomaticamente: false } as never,
        }}
      />
    );
    expect(screen.queryByText('Data Emissão')).not.toBeInTheDocument();
    expect(screen.queryByText('Data Vencimento')).not.toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  describe('parcela gravada (cartão, importação ou parcelamento)', () => {
    it('mostra parcela N de M, valor da parcela e total sem o ÷/×', () => {
      render(
        <TermsWrapper
          defaultValues={{ quantidadeParcelas: 4, valorOriginal: 80.37 }}
          overrides={{ id: 'cp1', numeroParcela: 1, grupoParcelamentoId: 'g1', formaPagamentoBehavior: { ehCartao: true, baixarAutomaticamente: false } as never }}
        />
      );
      expect(screen.getByLabelText('Parcela')).toHaveTextContent('1 de 4');
      expect(screen.getByLabelText('Valor da parcela')).toHaveValue('R$80,37');
      expect(screen.getByText(/Total da compra: R\$\s?321,48/)).toBeInTheDocument();
      expect(screen.queryByText('÷4')).not.toBeInTheDocument();
      expect(screen.queryByText('×4')).not.toBeInTheDocument();
      expect(screen.queryByText(/Parcela: R\$/)).not.toBeInTheDocument();
    });

    it('lançamento novo parcelado mantém o ÷/×', () => {
      render(<TermsWrapper defaultValues={{ quantidadeParcelas: 4, valorOriginal: 400 }} />);
      expect(screen.getByText('÷4')).toBeInTheDocument();
      expect(screen.getByText(/Parcela: R\$\s?100,00/)).toBeInTheDocument();
    });
  });
});
