import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DashboardFreshness, formatFreshness } from './DashboardFreshness';

describe('DashboardFreshness (R2-FE-08)', () => {
  it('descreve a idade dos dados', () => {
    const base = 1_000_000_000;
    expect(formatFreshness(base, base + 10_000)).toBe('Atualizado agora');
    expect(formatFreshness(base, base + 7 * 60_000)).toBe('Atualizado há 7 min');
    expect(formatFreshness(base, base + 3 * 3_600_000)).toBe('Atualizado há 3 h');
    expect(formatFreshness(base, base + 24 * 3_600_000)).toBe('Atualizado há 1 dia');
    expect(formatFreshness(base, base + 72 * 3_600_000)).toBe('Atualizado há 3 dias');
  });

  it('não aparece sem dados e chama onRefresh no botão', async () => {
    const onRefresh = vi.fn();
    const { rerender } = render(<DashboardFreshness updatedAt={0} refreshing={false} onRefresh={onRefresh} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    rerender(<DashboardFreshness updatedAt={Date.now()} refreshing={false} onRefresh={onRefresh} />);
    expect(screen.getByText('Atualizado agora')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Atualizar dados do dashboard' }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
    rerender(<DashboardFreshness updatedAt={Date.now()} refreshing onRefresh={onRefresh} />);
    expect(screen.getByText('Atualizando…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Atualizar dados do dashboard' })).toBeDisabled();
  });
});
