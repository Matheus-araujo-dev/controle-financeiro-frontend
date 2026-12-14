import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RateiosCell } from './RateiosCell';

const OPCOES = [
  { value: 'a', label: 'Mercado' },
  { value: 'b', label: 'Farmácia' }
];

describe('RateiosCell', () => {
  it('com uma conta só não mostra valor (é o total do item)', () => {
    render(<RateiosCell value={[{ contaGerencialId: 'a', valor: 50 }]} total={50} options={OPCOES} disabled={false} onChange={vi.fn()} />);
    expect(screen.queryByLabelText('Valor do rateio 1')).not.toBeInTheDocument();
    expect(screen.getByText('Total: R$50,00')).toBeInTheDocument();
  });

  it('dividir acrescenta uma conta; dividido, cada parte tem valor e botão de remover', async () => {
    const onChange = vi.fn();
    const { rerender } = render(<RateiosCell value={[{ contaGerencialId: 'a', valor: 50 }]} total={50} options={OPCOES} disabled={false} onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: /Dividir em outra conta/ }));
    expect(onChange).toHaveBeenCalledWith([{ contaGerencialId: 'a', valor: 50 }, { contaGerencialId: '', valor: 0 }]);

    const divididos = [{ contaGerencialId: 'a', valor: 30 }, { contaGerencialId: 'b', valor: 10 }];
    rerender(<RateiosCell value={divididos} total={50} options={OPCOES} disabled={false} onChange={onChange} />);
    expect(screen.getByText('Soma R$40,00 de R$50,00')).toHaveClass('text-warning');
    const valor = screen.getByLabelText('Valor do rateio 2');
    fireEvent.focus(valor);
    fireEvent.change(valor, { target: { value: '20,00' } });
    expect(onChange).toHaveBeenLastCalledWith([{ contaGerencialId: 'a', valor: 30 }, { contaGerencialId: 'b', valor: 20 }]);
    await userEvent.click(screen.getByRole('button', { name: 'Remover rateio 1' }));
    expect(onChange).toHaveBeenLastCalledWith([{ contaGerencialId: 'b', valor: 10 }]);
  });

  it('bloqueado não oferece dividir nem remover', () => {
    render(
      <RateiosCell value={[{ contaGerencialId: 'a', valor: 25 }, { contaGerencialId: 'b', valor: 25 }]} total={50} options={OPCOES} disabled onChange={vi.fn()} />
    );
    expect(screen.queryByRole('button', { name: /Dividir/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Remover rateio/ })).not.toBeInTheDocument();
    expect(screen.getByText('Soma R$50,00 de R$50,00')).not.toHaveClass('text-warning');
  });
});
