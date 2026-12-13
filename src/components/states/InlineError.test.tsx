import { fireEvent, render, screen } from '@testing-library/react';
import { InlineError } from './InlineError';

describe('InlineError', () => {
  it('anuncia a falha e oferece nova tentativa', () => {
    const onRetry = vi.fn();
    render(<InlineError message="Não foi possível carregar as faturas." onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível carregar as faturas.');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('sem onRetry não mostra o botão', () => {
    render(<InlineError message="Falhou." />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
