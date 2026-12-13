import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ColorPicker } from './ColorPicker';
import { BankIconPicker } from './BankIconPicker';

describe('seletores de cor e ícone (UX-W-27)', () => {
  it('expõe nome e estado de cada cor e permite limpar', async () => {
    const onChange = vi.fn();
    render(<ColorPicker value="#3b82f6" onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'Azul' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Verde' })).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(screen.getByRole('button', { name: 'Sem cor' }));
    expect(onChange).toHaveBeenLastCalledWith('');
    await userEvent.click(screen.getByRole('button', { name: 'Azul' }));
    expect(onChange).toHaveBeenLastCalledWith('');
  });

  it('permite remover o ícone escolhido', async () => {
    const onChange = vi.fn();
    render(<BankIconPicker value="savings" onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Sem ícone' }));
    expect(onChange).toHaveBeenLastCalledWith('');
  });
});
