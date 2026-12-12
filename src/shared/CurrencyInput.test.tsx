import { useState } from 'react';
import { render, screen } from '@testing-library/react';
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
