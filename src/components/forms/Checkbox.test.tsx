import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Checkbox } from './Checkbox';

describe('Checkbox', () => {
  it('é acessível pelo rótulo, alterna e fica alinhado ao topo com espaço até o texto', async () => {
    const onChange = vi.fn();
    render(<Checkbox checked={false} onChange={onChange}>Lembrar desta decisão nas próximas faturas</Checkbox>);
    const caixa = screen.getByRole('checkbox', { name: 'Lembrar desta decisão nas próximas faturas' });
    await userEvent.click(screen.getByText(/Lembrar desta decisão/));
    expect(onChange).toHaveBeenCalledTimes(1);
    const label = caixa.closest('label')!;
    expect(label.className).toContain('items-start');
    expect(label.className).toContain('gap-3');
    expect(caixa.className).toContain('appearance-none');
    expect(caixa.className).toContain('checked:bg-primary');
  });

  it('desabilitado não alterna', async () => {
    const onChange = vi.fn();
    render(<Checkbox disabled onChange={onChange}>Repete todo mês</Checkbox>);
    await userEvent.click(screen.getByText('Repete todo mês'));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('checkbox')).toBeDisabled();
  });
});
