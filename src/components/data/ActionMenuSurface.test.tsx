import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CardMenu } from '../../features/financeiro/FinancialAccountMobileCard';

function setCompact(matches: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn().mockReturnValue({ matches, addEventListener: vi.fn(), removeEventListener: vi.fn() })
  });
}

describe('menu ⋯ dos cards', () => {
  const original = window.matchMedia;
  afterEach(() => Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: original }));

  function renderMenu(onSelect = vi.fn()) {
    render(
      <div data-testid="lista" style={{ overflow: 'hidden' }}>
        <CardMenu items={[{ key: 'a', label: 'Abrir / editar', icon: 'edit', onSelect }]} />
      </div>
    );
    return onSelect;
  }

  it('no celular abre como folha inferior num portal fora da lista e fecha no fundo', async () => {
    setCompact(true);
    const onSelect = renderMenu();
    await userEvent.click(screen.getByRole('button', { name: 'Mais ações' }));
    const sheet = screen.getByTestId('action-sheet');
    expect(sheet.parentElement).toBe(document.body);
    expect(within(screen.getByTestId('lista')).queryByRole('menu')).not.toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('menuitem', { name: 'Abrir / editar' }));
    expect(onSelect).toHaveBeenCalled();
    expect(screen.queryByTestId('action-sheet')).not.toBeInTheDocument();
  });

  it('no desktop vira dropdown em portal (não cortado pelo contêiner)', async () => {
    setCompact(false);
    renderMenu();
    await userEvent.click(screen.getByRole('button', { name: 'Mais ações' }));
    expect(screen.getByTestId('action-dropdown').parentElement).toBe(document.body);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});
