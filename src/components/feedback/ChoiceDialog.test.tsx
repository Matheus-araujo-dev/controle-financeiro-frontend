import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ChoiceDialog } from './ChoiceDialog';

describe('ChoiceDialog (ARQ-03)', () => {
  it('não renderiza fechado', () => {
    render(<ChoiceDialog open={false} title="Cancelar parcela" onClose={vi.fn()} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('é um diálogo modal com o título como nome e as ações na ordem', async () => {
    const apenas = vi.fn();
    const cascata = vi.fn();
    render(
      <ChoiceDialog
        open
        title="Cancelar parcela"
        description="Deseja cancelar em cascata?"
        onClose={vi.fn()}
        actions={[{ label: 'Apenas esta parcela', onClick: apenas }, { label: 'Cancelar em cascata', variant: 'danger', onClick: cascata }]}
      />
    );
    const dialog = screen.getByRole('dialog', { name: 'Cancelar parcela' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveFocus();
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Voltar', 'Apenas esta parcela', 'Cancelar em cascata']);

    await userEvent.click(screen.getByRole('button', { name: 'Cancelar em cascata' }));
    expect(cascata).toHaveBeenCalledTimes(1);
    expect(apenas).not.toHaveBeenCalled();
  });

  it('Esc volta, exceto com ação em andamento', async () => {
    const onClose = vi.fn();
    const { rerender } = render(<ChoiceDialog open title="Propagar" onClose={onClose} />);
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(<ChoiceDialog open busy title="Propagar" onClose={onClose} />);
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Voltar' })).toBeDisabled();
  });
});
