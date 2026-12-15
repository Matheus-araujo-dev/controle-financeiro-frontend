import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { ResponsaveisChipsSection } from './ResponsaveisChipsSection';
import type { FinancialAccountFormApi } from './useFinancialAccountForm';
import type { FinanceiroFormValues } from '../module-config';

vi.mock('../../../components/forms/ComboBox', () => ({
  ComboBox: ({
    value,
    onChange,
    options,
    placeholder,
    onAddNew,
    addNewLabel,
    'aria-label': ariaLabel,
    children
  }: {
    value: string;
    onChange: (value: string) => void;
    options?: Array<{ label: string; value: string }>;
    placeholder?: string;
    onAddNew?: () => void;
    addNewLabel?: string;
    'aria-label': string;
    children?: React.ReactNode;
  }) => (
    <div>
      <select aria-label={ariaLabel} value={value} onChange={(e) => onChange(e.target.value)}>
        {children ?? (
          <>
            <option value="">{placeholder ?? 'Selecionar'}</option>
            {(options ?? []).map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </>
        )}
      </select>
      {onAddNew && <button type="button" onClick={onAddNew}>{addNewLabel}</button>}
    </div>
  )
}));

vi.mock('../../cadastros/quick-add/QuickAddPessoaModal', () => ({
  QuickAddPessoaModal: ({
    open,
    onClose,
    onSuccess
  }: {
    open: boolean;
    onClose: () => void;
    onSuccess: (newId: string) => void;
  }) =>
    open ? (
      <div role="dialog" aria-label="Nova pessoa">
        <button type="button" onClick={() => onSuccess('new-id')}>Salvar</button>
        <button type="button" onClick={onClose}>Fechar</button>
      </div>
    ) : null
}));

const OPTIONS = [
  { value: 'r1', label: 'Alice' },
  { value: 'r2', label: 'Bob' },
  { value: 'r3', label: 'Carlos' }
];

// Opções do campo principal (recebedor): não devem aparecer nos chips de pagador.
const PESSOA_OPTIONS = [{ value: 'x1', label: 'Recebedor Externo' }];

function Wrapper({
  defaultValues,
  canEdit = true,
  valorLiquido = 0,
  personRole
}: {
  defaultValues?: Partial<FinanceiroFormValues>;
  canEdit?: boolean;
  valorLiquido?: number;
  personRole?: 'recebedor' | 'pagador';
}) {
  const { control, setValue, formState: { errors } } = useForm<FinanceiroFormValues>({
    defaultValues: {
      responsavelId: '',
      responsaveisAdicionaisIds: [],
      ...defaultValues
    }
  });

  const form = {
    control,
    errors,
    canEdit,
    membroOptions: OPTIONS,
    pessoaOptions: PESSOA_OPTIONS,
    setValue,
    valorLiquido,
    reloadResponsavelOptions: vi.fn().mockResolvedValue(undefined)
  } as unknown as FinancialAccountFormApi;

  return <ResponsaveisChipsSection form={form} personRole={personRole} />;
}

describe('ResponsaveisChipsSection', () => {
  it('com 2+ pessoas pede a escolha entre uma conta por pessoa e conta única, sem padrão', () => {
    render(<Wrapper valorLiquido={100} defaultValues={{ responsavelId: 'r1', responsaveisAdicionaisIds: [] }} />);
    expect(screen.queryByRole('radiogroup', { name: /Como dividir/i })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Adicionar membro'), { target: { value: 'r2' } });
    const porPessoa = screen.getByRole('radio', { name: /1 conta para cada pessoa/i });
    const unica = screen.getByRole('radio', { name: /1 conta com todos/i });
    expect(porPessoa).toHaveAttribute('aria-checked', 'false');
    expect(unica).toHaveAttribute('aria-checked', 'false');
    expect(screen.queryByLabelText(/Quem paga a conta única/i)).not.toBeInTheDocument();
    fireEvent.click(unica);
    expect(unica).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('(principal)')).toBeInTheDocument();
  });

  it('conta única: trocar o principal leva a pessoa (e o valor dela) para o topo', () => {
    render(
      <Wrapper
        valorLiquido={100}
        defaultValues={{ responsavelId: 'r1', responsaveisAdicionaisIds: ['r2'], responsaveisValores: [70, 30], modoDivisao: 'ContaUnica' }}
      />
    );
    fireEvent.change(screen.getByLabelText(/Quem paga a conta única/i), { target: { value: 'r2' } });
    const valores = screen.getAllByLabelText(/Valor de/i);
    expect(valores[0]).toHaveAccessibleName('Valor de Bob');
    expect((valores[0] as HTMLInputElement).value).toMatch(/30,00/);
    expect((valores[1] as HTMLInputElement).value).toMatch(/70,00/);
  });

  it('renders the add combobox with all options when empty', () => {
    render(<Wrapper />);
    const select = screen.getByLabelText('Adicionar membro');
    expect(select).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Alice' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Bob' })).toBeInTheDocument();
  });

  it('auto-adiciona o primeiro membro como primário ao selecionar', () => {
    render(<Wrapper />);
    // Auto-adiciona ao selecionar — sem botão "+" separado
    fireEvent.change(screen.getByLabelText('Adicionar membro'), { target: { value: 'r1' } });
    expect(screen.getByRole('button', { name: /Remover Alice/i })).toBeInTheDocument();
    // Alice não aparece mais como opção disponível
    expect(screen.queryByRole('option', { name: 'Alice' })).not.toBeInTheDocument();
  });

  it('auto-adiciona segundo membro a responsaveisAdicionaisIds ao selecionar', () => {
    render(<Wrapper defaultValues={{ responsavelId: 'r1', responsaveisAdicionaisIds: [] }} />);
    fireEvent.change(screen.getByLabelText('Adicionar membro'), { target: { value: 'r2' } });
    expect(screen.getByRole('button', { name: /Remover Bob/i })).toBeInTheDocument();
  });

  it('removing primary membro promotes the first additional', () => {
    render(<Wrapper defaultValues={{ responsavelId: 'r1', responsaveisAdicionaisIds: ['r2'] }} />);
    // Both Alice and Bob are chips
    expect(screen.getByRole('button', { name: /Remover Alice/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Remover Bob/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Remover Alice/i }));

    // Bob promoted, Alice removed
    expect(screen.queryByRole('button', { name: /Remover Alice/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Remover Bob/i })).toBeInTheDocument();
  });

  it('removing an additional membro leaves primary untouched', () => {
    render(<Wrapper defaultValues={{ responsavelId: 'r1', responsaveisAdicionaisIds: ['r2'] }} />);
    fireEvent.click(screen.getByRole('button', { name: /Remover Bob/i }));
    expect(screen.getByRole('button', { name: /Remover Alice/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Remover Bob/i })).not.toBeInTheDocument();
  });

  it('shows total distribuído and valor inputs when count > 1 and valorLiquido > 0', () => {
    render(
      <Wrapper
        defaultValues={{ responsavelId: 'r1', responsaveisAdicionaisIds: ['r2'] }}
        valorLiquido={300}
      />
    );
    expect(screen.getByText(/total distribuído/i)).toBeInTheDocument();
    expect(screen.getAllByRole('textbox').some((el) => (el as HTMLInputElement).value.includes('150'))).toBe(true);
  });

  it('divide em centavos com o resto na última parte e fecha o total (BUG-13a/b)', () => {
    render(
      <Wrapper
        defaultValues={{ responsavelId: 'r1', responsaveisAdicionaisIds: ['r2', 'r3'] }}
        valorLiquido={100}
      />
    );
    expect((screen.getByLabelText('Valor de Alice') as HTMLInputElement).value).toBe('R$33,33');
    expect((screen.getByLabelText('Valor de Bob') as HTMLInputElement).value).toBe('R$33,33');
    expect((screen.getByLabelText('Valor de Carlos') as HTMLInputElement).value).toBe('R$33,34');
    expect(screen.getByText(/R\$\s?100,00 ✓/)).toBeInTheDocument();
  });

  it('não marca ✓ quando a divisão difere em 1 centavo (BUG-13b)', () => {
    render(
      <Wrapper
        defaultValues={{ responsavelId: 'r1', responsaveisAdicionaisIds: ['r2'], responsaveisValores: [50, 50.01] }}
        valorLiquido={100}
      />
    );
    expect(screen.queryByText(/✓/)).not.toBeInTheDocument();
    expect(screen.getByText(/excede/)).toBeInTheDocument();
  });

  it('"10.50" digitado num membro vale R$ 10,50, não R$ 1.050,00 (BUG-13d)', () => {
    render(
      <Wrapper
        defaultValues={{ responsavelId: 'r1', responsaveisAdicionaisIds: ['r2'] }}
        valorLiquido={100}
      />
    );
    const alice = screen.getByLabelText('Valor de Alice');
    fireEvent.focus(alice);
    fireEvent.change(alice, { target: { value: '10.50' } });
    fireEvent.blur(alice);
    expect((screen.getByLabelText('Valor de Alice') as HTMLInputElement).value).toBe('R$10,50');
    expect((screen.getByLabelText('Valor de Bob') as HTMLInputElement).value).toBe('R$89,50');
  });

  it('R2-FE-45: 50/30/20 entre três pessoas — valor já digitado não é apagado', () => {
    render(
      <Wrapper
        defaultValues={{ responsavelId: 'r1', responsaveisAdicionaisIds: ['r2', 'r3'] }}
        valorLiquido={100}
      />
    );
    const digitar = (nome: string, valor: string) => {
      const input = screen.getByLabelText(`Valor de ${nome}`);
      fireEvent.focus(input);
      fireEvent.change(input, { target: { value: valor } });
      fireEvent.blur(input);
    };
    digitar('Alice', '50');
    digitar('Bob', '30');
    expect((screen.getByLabelText('Valor de Alice') as HTMLInputElement).value).toBe('R$50,00');
    expect((screen.getByLabelText('Valor de Bob') as HTMLInputElement).value).toBe('R$30,00');
    expect((screen.getByLabelText('Valor de Carlos') as HTMLInputElement).value).toBe('R$20,00');

    fireEvent.click(screen.getByRole('button', { name: 'Dividir igualmente' }));
    expect((screen.getByLabelText('Valor de Alice') as HTMLInputElement).value).toBe('R$33,33');
  });

  it('S21: alterna para percentual, converte para valor e mantém as travas', () => {
    render(
      <Wrapper
        defaultValues={{ responsavelId: 'r1', responsaveisAdicionaisIds: ['r2', 'r3'] }}
        valorLiquido={200}
      />
    );
    expect(screen.getByRole('button', { name: 'Valor (R$)' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Percentual (%)' }));
    expect(screen.queryByLabelText('Valor de Alice')).not.toBeInTheDocument();
    expect((screen.getByLabelText('Percentual de Alice') as HTMLInputElement).value).toBe('33,3');
    const digitar = (nome: string, valor: string, tecla?: string) => {
      const input = screen.getByLabelText(`Percentual de ${nome}`);
      fireEvent.focus(input);
      fireEvent.change(input, { target: { value: valor } });
      if (tecla) fireEvent.keyDown(input, { key: tecla });
      else fireEvent.blur(input);
    };
    digitar('Alice', '50');
    digitar('Bob', '12,5', 'Enter');
    expect((screen.getByLabelText('Percentual de Alice') as HTMLInputElement).value).toBe('50');
    expect((screen.getByLabelText('Percentual de Bob') as HTMLInputElement).value).toBe('12,5');
    expect((screen.getByLabelText('Percentual de Carlos') as HTMLInputElement).value).toBe('37,5');
    // Texto vazio ou inválido não altera nada; acima de 100 % vira 100 %.
    digitar('Carlos', '');
    expect((screen.getByLabelText('Percentual de Carlos') as HTMLInputElement).value).toBe('37,5');
    fireEvent.click(screen.getByRole('button', { name: 'Valor (R$)' }));
    expect((screen.getByLabelText('Valor de Alice') as HTMLInputElement).value).toBe('R$100,00');
    expect((screen.getByLabelText('Valor de Bob') as HTMLInputElement).value).toBe('R$25,00');
    expect((screen.getByLabelText('Valor de Carlos') as HTMLInputElement).value).toBe('R$75,00');
    expect(screen.getByText(/R\$\s?200,00 ✓/)).toBeInTheDocument();
  });

  it('S21: sem valor líquido não oferece a divisão por percentual', () => {
    render(<Wrapper defaultValues={{ responsavelId: 'r1', responsaveisAdicionaisIds: ['r2'] }} valorLiquido={0} />);
    expect(screen.queryByRole('button', { name: 'Percentual (%)' })).not.toBeInTheDocument();
  });

  it('descarta os valores por membro quando o valor líquido muda (BUG-13c)', () => {
    const { rerender } = render(
      <Wrapper
        defaultValues={{ responsavelId: 'r1', responsaveisAdicionaisIds: ['r2'], responsaveisValores: [70, 30] }}
        valorLiquido={100}
      />
    );
    expect((screen.getByLabelText('Valor de Alice') as HTMLInputElement).value).toBe('R$70,00');
    rerender(
      <Wrapper
        defaultValues={{ responsavelId: 'r1', responsaveisAdicionaisIds: ['r2'], responsaveisValores: [70, 30] }}
        valorLiquido={200}
      />
    );
    expect((screen.getByLabelText('Valor de Alice') as HTMLInputElement).value).toBe('R$100,00');
    expect((screen.getByLabelText('Valor de Bob') as HTMLInputElement).value).toBe('R$100,00');
  });

  it('does not show total distribuído when only one membro', () => {
    render(<Wrapper defaultValues={{ responsavelId: 'r1', responsaveisAdicionaisIds: [] }} valorLiquido={300} />);
    expect(screen.queryByText(/total distribuído/i)).not.toBeInTheDocument();
  });

  it('hides add controls when canEdit is false', () => {
    render(
      <Wrapper
        defaultValues={{ responsavelId: 'r1', responsaveisAdicionaisIds: [] }}
        canEdit={false}
      />
    );
    expect(screen.queryByLabelText('Adicionar membro')).not.toBeInTheDocument();
    // Remove buttons also hidden
    expect(screen.queryByRole('button', { name: /Remover/i })).not.toBeInTheDocument();
  });

  it('shows error message when errors.responsavelId is set', () => {
    const { control, setValue } = (() => {
      let captured: ReturnType<typeof useForm<FinanceiroFormValues>> | null = null;
      function Capture() {
        captured = useForm<FinanceiroFormValues>({ defaultValues: { responsavelId: '', responsaveisAdicionaisIds: [] } });
        return null;
      }
      render(<Capture />);
      return captured!;
    })();

    // Build form with a fake error
    const formWithError = {
      control,
      errors: { responsavelId: { message: 'Selecione o membro', type: 'required' } },
      canEdit: true,
      membroOptions: OPTIONS,
      setValue,
      valorLiquido: 0,
      reloadResponsavelOptions: vi.fn().mockResolvedValue(undefined)
    } as unknown as FinancialAccountFormApi;

    render(<ResponsaveisChipsSection form={formWithError} />);
    expect(screen.getByText('Selecione o membro')).toBeInTheDocument();
  });

  it('opens QuickAdd modal when "Nova pessoa" button clicked and closes it', async () => {
    render(<Wrapper />);
    fireEvent.click(screen.getByRole('button', { name: /nova pessoa/i }));
    expect(screen.getByRole('dialog', { name: /nova pessoa/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /fechar/i }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: /nova pessoa/i })).not.toBeInTheDocument()
    );
  });

  it('label shows "Membros" when count > 1', () => {
    render(<Wrapper defaultValues={{ responsavelId: 'r1', responsaveisAdicionaisIds: ['r2'] }} />);
    // plural: Membro + s
    expect(screen.getByText('Membros')).toBeInTheDocument();
  });

  it('label shows "Membro" when count is 0 or 1', () => {
    render(<Wrapper />);
    // singular: Membro
    expect(screen.getByText('Membro')).toBeInTheDocument();
  });

  it('personRole=pagador renders Pagador label, pagador aria-label and uses the pagador list (not the recebedor field options)', () => {
    render(<Wrapper personRole="pagador" />);
    expect(screen.getByText('Pagador')).toBeInTheDocument();
    expect(screen.getByLabelText('Adicionar pagador')).toBeInTheDocument();
    expect(screen.queryByLabelText('Adicionar membro')).not.toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Alice' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Recebedor Externo' })).not.toBeInTheDocument();
  });

  it('personRole=pagador shows Pagadores label when count > 1', () => {
    render(<Wrapper personRole="pagador" defaultValues={{ responsavelId: 'r1', responsaveisAdicionaisIds: ['r2'] }} />);
    expect(screen.getByText('Pagadores')).toBeInTheDocument();
  });
});
