import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CurrencyInput } from './CurrencyInput';

function Harness({ onValue }: { onValue: (value: number | null) => void }) {
  const [value, setValue] = useState<number | null>(null);
  return (
    <CurrencyInput
      aria-label="Valor"
      value={value}
      onChange={(next) => {
        setValue(next);
        onValue(next);
      }}
    />
  );
}

describe('CurrencyInput', () => {
  it('"1.500" é mil e quinhentos, não R$ 1,50 (BUG-38)', async () => {
    const onValue = vi.fn();
    render(<Harness onValue={onValue} />);
    const input = screen.getByLabelText('Valor');
    await userEvent.type(input, '1.500');
    await userEvent.tab();
    expect(onValue).toHaveBeenLastCalledWith(1500);
    expect((input as HTMLInputElement).value).toBe('R$1.500,00');
  });

  it('"1.234.567" não limpa o campo', async () => {
    const onValue = vi.fn();
    render(<Harness onValue={onValue} />);
    const input = screen.getByLabelText('Valor');
    await userEvent.type(input, '1.234.567');
    await userEvent.tab();
    expect(onValue).toHaveBeenLastCalledWith(1234567);
  });

  it('"12.5" continua decimal', async () => {
    const onValue = vi.fn();
    render(<Harness onValue={onValue} />);
    await userEvent.type(screen.getByLabelText('Valor'), '12.5');
    await userEvent.tab();
    expect(onValue).toHaveBeenLastCalledWith(12.5);
  });
});

describe('CurrencyInput commitOn="blur" (CC-07)', () => {
  it('só avisa a mudança ao sair do campo', () => {
    const onChange = vi.fn();
    render(<CurrencyInput aria-label="Valor" commitOn="blur" value={100} onChange={onChange} />);
    const input = screen.getByLabelText('Valor');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '150,00' } });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.blur(input);
    expect(onChange).toHaveBeenCalledWith(150);
  });
});

describe('CurrencyInput (R2-FE-47)', () => {
  it('guarda o mesmo valor que exibe: arredonda a 2 casas', () => {
    const onChange = vi.fn();
    render(<CurrencyInput aria-label="Valor" value={null} onChange={onChange} />);
    const input = screen.getByLabelText('Valor');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '10,999' } });
    expect(onChange).toHaveBeenLastCalledWith(11);
    fireEvent.blur(input);
    expect(onChange).toHaveBeenLastCalledWith(11);
  });

  it('por padrão descarta o sinal de negativo', () => {
    const onChange = vi.fn();
    render(<CurrencyInput aria-label="Valor" value={null} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Valor'), { target: { value: '-50' } });
    expect(onChange).toHaveBeenLastCalledWith(50);
  });

  it('com allowNegative aceita saldo negativo (cheque especial)', async () => {
    const onChange = vi.fn();
    render(<CurrencyInput aria-label="Saldo" allowNegative value={null} onChange={onChange} />);
    await userEvent.type(screen.getByLabelText('Saldo'), '-150,50');
    expect(onChange).toHaveBeenLastCalledWith(-150.5);
  });
});
