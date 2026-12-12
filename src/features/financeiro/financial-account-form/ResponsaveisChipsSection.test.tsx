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
    const { control, setValue, formState: { errors } } = (() => {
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
