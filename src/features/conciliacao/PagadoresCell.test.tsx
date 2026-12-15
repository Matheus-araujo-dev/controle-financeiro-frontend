import { fireEvent, render, screen } from '@testing-library/react';
import { PagadoresCell } from './PagadoresCell';

const options = [
  { value: 'a', label: 'Ana' },
  { value: 'b', label: 'Bia' }
];

describe('PagadoresCell — conta única', () => {
  it('com um pagador não pede a escolha', () => {
    render(<PagadoresCell pagadorId="a" adicionaisIds={[]} valores={[]} total={100} options={options} disabled={false} onChange={vi.fn()} />);
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
  });

  it('com 2+ pagadores pede a escolha (sem padrão) e envia o modo escolhido', () => {
    const onChange = vi.fn();
    render(<PagadoresCell pagadorId="a" adicionaisIds={['b']} valores={[]} total={100} options={options} disabled={false} onChange={onChange} />);
    expect(screen.getByRole('alert')).toHaveTextContent(/1 conta para cada pessoa/);
    for (const radio of screen.getAllByRole('radio')) expect(radio).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(screen.getByRole('radio', { name: /1 conta com todos/i }));
    expect(onChange).toHaveBeenCalledWith({ modoDivisao: 'ContaUnica' });
  });

  it('conta única: trocar o principal reordena pagadores e valores', () => {
    const onChange = vi.fn();
    render(
      <PagadoresCell pagadorId="a" adicionaisIds={['b']} valores={[70, 30]} total={100} options={options} disabled={false} onChange={onChange} modoDivisao="ContaUnica" />
    );
    expect(screen.getByText('(principal)')).toBeInTheDocument();
    fireEvent.focus(screen.getByRole('combobox', { name: /Quem paga a conta única/i }));
    fireEvent.click(screen.getByRole('option', { name: 'Bia' }));
    expect(onChange).toHaveBeenCalledWith({ pagadorId: 'b', pagadoresAdicionaisIds: ['a'], pagadoresValores: [30, 70] });
  });
});
