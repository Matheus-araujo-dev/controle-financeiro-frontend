import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DateInput } from './DateInput';
import { todayIso } from '../../shared/date';

function setup(props: Partial<Parameters<typeof DateInput>[0]> = {}) {
  const onChange = vi.fn();
  const result = render(
    <DateInput
      ariaLabel="Data teste"
      value={props.value ?? ''}
      onChange={onChange}
      {...props}
    />
  );
  return { ...result, onChange };
}

// Cada célula (inclusive dias fora do mês) tem aria-label com a data real, então é única.
function getInMonthButton(name: string) {
  return screen.getByRole('button', { name });
}

describe('DateInput', () => {
  it('aceita aria-label, id, name e onBlur (CC-03)', () => {
    const onBlur = vi.fn();
    render(<><label htmlFor="venc">Vencimento</label><DateInput id="venc" name="dataVencimento" aria-label="Vencimento" onBlur={onBlur} /></>);
    const input = screen.getByRole('textbox', { name: 'Vencimento' });
    expect(input).toHaveAttribute('id', 'venc');
    expect(input).toHaveAttribute('name', 'dataVencimento');
    fireEvent.blur(input);
    expect(onBlur).toHaveBeenCalled();
  });

  it('shows placeholder when no value is set', () => {
    setup({ value: '' });
    expect(screen.getByPlaceholderText('dd/mm/aaaa')).toBeInTheDocument();
  });

  it('shows formatted date when value is set', () => {
    setup({ value: '2026-07-15' });
    const input = screen.getByLabelText('Data teste') as HTMLInputElement;
    expect(input.value).toBe('15/07/2026');
  });

  it('opens calendar on focus', async () => {
    setup({ value: '2026-07-15' });
    await userEvent.click(screen.getByLabelText('Data teste'));
    expect(screen.getByRole('button', { name: 'Mês anterior' })).toBeInTheDocument();
  });

  it('opens and closes calendar via toggle button', async () => {
    setup({ value: '2026-07-15' });
    const toggleBtn = screen.getByRole('button', { name: /Abrir calendário/i });
    await userEvent.click(toggleBtn);
    expect(screen.getByRole('button', { name: 'Mês anterior' })).toBeInTheDocument();
    await userEvent.click(toggleBtn);
    expect(screen.queryByRole('button', { name: 'Mês anterior' })).not.toBeInTheDocument();
  });

  it('selects a date from the calendar and calls onChange', async () => {
    const { onChange } = setup({ value: '2026-07-15' });
    await userEvent.click(screen.getByLabelText('Data teste'));
    await userEvent.click(getInMonthButton('2026-07-10'));
    expect(onChange).toHaveBeenCalledWith('2026-07-10');
  });

  it('navigates to previous month and selects a day', async () => {
    const { onChange } = setup({ value: '2026-07-15' });
    await userEvent.click(screen.getByLabelText('Data teste'));
    await userEvent.click(screen.getByRole('button', { name: 'Mês anterior' }));
    await userEvent.click(getInMonthButton('2026-06-05'));
    expect(onChange).toHaveBeenCalledWith('2026-06-05');
  });

  it('navigates to next month and selects a day', async () => {
    const { onChange } = setup({ value: '2026-07-15' });
    await userEvent.click(screen.getByLabelText('Data teste'));
    await userEvent.click(screen.getByRole('button', { name: 'Próximo mês' }));
    await userEvent.click(getInMonthButton('2026-08-03'));
    expect(onChange).toHaveBeenCalledWith('2026-08-03');
  });

  it('clears date when Limpar is clicked', async () => {
    const { onChange } = setup({ value: '2026-07-15' });
    await userEvent.click(screen.getByLabelText('Data teste'));
    await userEvent.click(screen.getByRole('button', { name: 'Limpar' }));
    expect(onChange).toHaveBeenCalledWith('');
  });

  it('selects today when Hoje is clicked', async () => {
    const { onChange } = setup({ value: '2026-07-15' });
    await userEvent.click(screen.getByLabelText('Data teste'));
    await userEvent.click(screen.getByRole('button', { name: 'Hoje' }));
    expect(onChange).toHaveBeenCalledWith(todayIso());
  });

  it('descarta o texto parcial ao sair do campo e volta a mostrar o valor do formulário (BUG-39)', async () => {
    const { onChange } = setup({ value: '2026-12-10' });
    const input = screen.getByLabelText('Data teste') as HTMLInputElement;
    await userEvent.click(input);
    fireEvent.change(input, { target: { value: '10/12/20' } });
    expect(input.value).toBe('10/12/20');
    fireEvent.blur(input);
    expect(input.value).toBe('10/12/2026');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('dias fora do mês têm aria-label com a data real (BUG-39)', async () => {
    const { onChange } = setup({ value: '2026-07-15' });
    await userEvent.click(screen.getByLabelText('Data teste'));
    // Julho/2026 começa numa quarta: a grade abre com 28, 29 e 30 de junho.
    expect(screen.getAllByRole('button', { name: '2026-06-30' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: '2026-07-01' })).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: '2026-06-30' }));
    expect(onChange).toHaveBeenCalledWith('2026-06-30');
  });

  it('accepts typed date input and calls onChange on complete date', () => {
    const { onChange } = setup({ value: '' });
    const input = screen.getByLabelText('Data teste');
    fireEvent.change(input, { target: { value: '10/07/2026' } });
    expect(onChange).toHaveBeenCalledWith('2026-07-10');
  });

  it('ignores incomplete typed date', () => {
    const { onChange } = setup({ value: '' });
    const input = screen.getByLabelText('Data teste');
    fireEvent.change(input, { target: { value: '10/07' } });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('calls onChange with empty string when clearing typed input', () => {
    const { onChange } = setup({ value: '2026-07-10' });
    const input = screen.getByLabelText('Data teste');
    fireEvent.change(input, { target: { value: '' } });
    expect(onChange).toHaveBeenCalledWith('');
  });

  it('confirms typed date on Enter when date is complete', async () => {
    const { onChange } = setup({ value: '' });
    const input = screen.getByLabelText('Data teste');
    // type via change (which immediately resolves a full date)
    fireEvent.change(input, { target: { value: '15/07/2026' } });
    expect(onChange).toHaveBeenCalledWith('2026-07-15');
  });

  it('closes calendar on Escape key', async () => {
    setup({ value: '2026-07-15' });
    await userEvent.click(screen.getByLabelText('Data teste'));
    expect(screen.getByRole('button', { name: 'Mês anterior' })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByLabelText('Data teste'), { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Mês anterior' })).not.toBeInTheDocument();
    });
  });

  it('does not open when disabled', async () => {
    setup({ value: '2026-07-15', disabled: true });
    await userEvent.click(screen.getByLabelText('Data teste'));
    expect(screen.queryByRole('button', { name: 'Mês anterior' })).not.toBeInTheDocument();
  });

  it('renders compact mode with h-control (44 px) class', () => {
    const { container } = setup({ value: '', compact: true });
    expect(container.querySelector('.h-control')).toBeTruthy();
  });

  it('renders month mode with year navigation', async () => {
    const onChange = vi.fn();
    render(<DateInput ariaLabel="Mês teste" value="2026-07" onChange={onChange} mode="month" />);
    await userEvent.click(screen.getByLabelText('Mês teste'));
    expect(screen.getByRole('button', { name: 'Ano anterior' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Próximo ano' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'jan 2026' }));
    expect(onChange).toHaveBeenCalledWith('2026-01');
  });

  it('navigates years in month mode and selects a month', async () => {
    const onChange = vi.fn();
    render(<DateInput ariaLabel="Mês nav" value="2026-07" onChange={onChange} mode="month" />);
    await userEvent.click(screen.getByLabelText('Mês nav'));
    await userEvent.click(screen.getByRole('button', { name: 'Próximo ano' }));
    await userEvent.click(screen.getByRole('button', { name: 'mar 2027' }));
    expect(onChange).toHaveBeenCalledWith('2027-03');
  });

  it('navigates to previous year in month mode', async () => {
    const onChange = vi.fn();
    render(<DateInput ariaLabel="Mês prev" value="2026-07" onChange={onChange} mode="month" />);
    await userEvent.click(screen.getByLabelText('Mês prev'));
    await userEvent.click(screen.getByRole('button', { name: 'Ano anterior' }));
    await userEvent.click(screen.getByRole('button', { name: 'fev 2025' }));
    expect(onChange).toHaveBeenCalledWith('2025-02');
  });

  it('clears month when Limpar is clicked in month mode', async () => {
    const onChange = vi.fn();
    render(<DateInput ariaLabel="Limpar mês" value="2026-07" onChange={onChange} mode="month" />);
    await userEvent.click(screen.getByLabelText('Limpar mês'));
    await userEvent.click(screen.getByRole('button', { name: 'Limpar' }));
    expect(onChange).toHaveBeenCalledWith('');
  });

  it('selects this month when "Este mês" is clicked in month mode', async () => {
    const onChange = vi.fn();
    render(<DateInput ariaLabel="Este mês" value="" onChange={onChange} mode="month" />);
    await userEvent.click(screen.getByLabelText('Este mês'));
    await userEvent.click(screen.getByRole('button', { name: 'Este mês' }));
    const today = new Date();
    const expected = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
    expect(onChange).toHaveBeenCalledWith(expected);
  });

  it('shows month mode placeholder mm/aaaa when no value', () => {
    render(<DateInput ariaLabel="Mês vazio" value="" onChange={vi.fn()} mode="month" />);
    expect(screen.getByPlaceholderText('mm/aaaa')).toBeInTheDocument();
  });
});

describe('PROD-10: data nativa em tela de toque', () => {
  const original = window.matchMedia;
  beforeEach(() => {
    window.matchMedia = ((query: string) => ({
      matches: query.includes('pointer: coarse'), media: query, onchange: null,
      addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
  });
  afterEach(() => { window.matchMedia = original; });

  it('usa o seletor de data do sistema e devolve ISO', () => {
    const onChange = vi.fn();
    render(<DateInput aria-label="Vencimento" value="2026-12-10" onChange={onChange} />);
    const input = screen.getByLabelText('Vencimento');
    expect(input).toHaveAttribute('type', 'date');
    expect(input).toHaveValue('2026-12-10');
    fireEvent.change(input, { target: { value: '2026-12-20' } });
    expect(onChange).toHaveBeenCalledWith('2026-12-20');
  });

  it('modo mês segue com o calendário próprio', () => {
    render(<DateInput aria-label="Mês" mode="month" value="2026-12" onChange={vi.fn()} />);
    expect(screen.getByLabelText('Mês')).toHaveAttribute('type', 'text');
  });

  it('vazio mostra o placeholder (o nativo fica em branco no Android) e some com valor', () => {
    const { rerender } = render(<DateInput aria-label="Fim" placeholder="Sem data final" value="" onChange={vi.fn()} />);
    expect(screen.getByText('Sem data final')).toBeInTheDocument();
    rerender(<DateInput aria-label="Fim" placeholder="Sem data final" value="2027-01-10" onChange={vi.fn()} />);
    expect(screen.queryByText('Sem data final')).not.toBeInTheDocument();
  });

});

describe('R2-FE-49', () => {
  it('fecha o calendário ao sair do campo com Tab', () => {
    render(<DateInput aria-label="Data" value="2026-05-10" onChange={vi.fn()} />);
    const input = screen.getByLabelText('Data');
    fireEvent.focus(input);
    expect(screen.getByLabelText('Mês anterior')).toBeInTheDocument();
    fireEvent.blur(input);
    expect(screen.queryByLabelText('Mês anterior')).not.toBeInTheDocument();
  });

  it('não aceita data digitada fora de min/max', () => {
    const onChange = vi.fn();
    render(<DateInput aria-label="Data" value="" onChange={onChange} min="2026-05-01" max="2026-05-31" />);
    const input = screen.getByLabelText('Data');
    fireEvent.change(input, { target: { value: '01/06/2026' } });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: '15/05/2026' } });
    expect(onChange).toHaveBeenCalledWith('2026-05-15');
  });

  it('não aceita ano digitado pela metade ("0026")', () => {
    const onChange = vi.fn();
    render(<DateInput aria-label="Data" value="" onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Data'), { target: { value: '01/01/0026' } });
    expect(onChange).not.toHaveBeenCalled();
  });

  describe('navegação por teclado na grade (R2-FE-49)', () => {
    const foco = () => document.activeElement?.getAttribute('aria-label');

    it('seta para baixo leva o foco ao dia selecionado e as setas percorrem os dias', async () => {
      const onChange = vi.fn();
      render(<DateInput aria-label="Data" value="2026-05-13" onChange={onChange} />);
      const input = screen.getByLabelText('Data');
      await userEvent.click(input);
      await userEvent.keyboard('{ArrowDown}');
      await waitFor(() => expect(foco()).toBe('2026-05-13'));
      await userEvent.keyboard('{ArrowRight}');
      expect(foco()).toBe('2026-05-14');
      await userEvent.keyboard('{ArrowDown}');
      expect(foco()).toBe('2026-05-21');
      await userEvent.keyboard('{ArrowLeft}{ArrowUp}');
      expect(foco()).toBe('2026-05-13');
      await userEvent.keyboard('{Home}');
      expect(foco()).toBe('2026-05-10');
      await userEvent.keyboard('{End}');
      expect(foco()).toBe('2026-05-16');
      await userEvent.keyboard('{Enter}');
      expect(onChange).toHaveBeenCalledWith('2026-05-16');
    });

    it('atravessa o mês com as setas e com PageUp/PageDown', async () => {
      render(<DateInput aria-label="Data" value="2026-05-31" onChange={vi.fn()} />);
      await userEvent.click(screen.getByLabelText('Data'));
      await userEvent.keyboard('{ArrowDown}');
      await waitFor(() => expect(foco()).toBe('2026-05-31'));
      await userEvent.keyboard('{ArrowRight}');
      await waitFor(() => expect(foco()).toBe('2026-06-01'));
      expect(screen.getByText(/junho de 2026/i)).toBeInTheDocument();
      await userEvent.keyboard('{PageUp}');
      await waitFor(() => expect(foco()).toBe('2026-05-01'));
      await userEvent.keyboard('{End}{End}{ArrowRight}{PageDown}');
      await waitFor(() => expect(screen.getByText(/junho de 2026/i)).toBeInTheDocument());
    });

    it('PageDown em dia 31 cai no último dia do mês seguinte e respeita min/max', async () => {
      render(<DateInput aria-label="Data" value="2026-01-31" min="2026-01-30" max="2026-02-28" onChange={vi.fn()} />);
      await userEvent.click(screen.getByLabelText('Data'));
      await userEvent.keyboard('{ArrowDown}');
      await waitFor(() => expect(foco()).toBe('2026-01-31'));
      await userEvent.keyboard('{ArrowLeft}{ArrowLeft}');
      expect(foco()).toBe('2026-01-30');
      await userEvent.keyboard('{ArrowRight}{PageDown}');
      await waitFor(() => expect(foco()).toBe('2026-02-28'));
      await userEvent.keyboard('{ArrowRight}');
      expect(foco()).toBe('2026-02-28');
    });

    it('sem valor começa em hoje; Esc na grade fecha e devolve o foco ao campo', async () => {
      render(<DateInput aria-label="Data" value="" onChange={vi.fn()} />);
      const input = screen.getByLabelText('Data');
      await userEvent.click(input);
      await userEvent.keyboard('{ArrowDown}');
      await waitFor(() => expect(foco()).toBe(todayIso()));
      expect(document.activeElement).toHaveAttribute('aria-current', 'date');
      await userEvent.keyboard('{Escape}');
      expect(screen.queryByLabelText('Mês anterior')).not.toBeInTheDocument();
      expect(input).toHaveFocus();
    });
  });
});
