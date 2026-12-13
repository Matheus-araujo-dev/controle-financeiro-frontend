import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CardActions } from './CardActions';

describe('CardActions (PROD-11)', () => {
  it('mantém até duas ações visíveis', () => {
    render(<CardActions><button aria-label="Editar" /><button aria-label="Excluir" /></CardActions>);
    expect(screen.getByRole('button', { name: 'Editar' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Ações' })).not.toBeInTheDocument();
  });

  it('agrupa três ou mais ações num menu "⋯" que fecha após a escolha', async () => {
    const liquidar = vi.fn();
    render(
      <CardActions>
        <button aria-label="Liquidar" onClick={liquidar} />
        <button aria-label="Editar" />
        <button aria-label="Excluir" />
      </CardActions>
    );
    const trigger = screen.getByRole('button', { name: 'Ações' });
    expect(screen.queryByRole('button', { name: 'Liquidar' })).not.toBeInTheDocument();
    await userEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Liquidar' }));
    expect(liquidar).toHaveBeenCalled();
    await vi.waitFor(() => expect(screen.queryByRole('button', { name: 'Liquidar' })).not.toBeInTheDocument());
  });
});
