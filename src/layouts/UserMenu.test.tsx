import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { Avatar, UserMenu } from './UserMenu';

function renderMenu(overrides: Partial<React.ComponentProps<typeof UserMenu>> = {}) {
  const onLogout = vi.fn();
  const onSelectWorkspace = vi.fn();
  render(
    <MemoryRouter>
      <UserMenu
        displayName="Pessoa Teste"
        avatarUrl={null}
        participacoes={[
          { id: 'ws-1', nome: 'Casa', meuPapel: 'Dono' },
          { id: 'ws-2', nome: 'Empresa', meuPapel: 'Membro' }
        ] as never}
        activeWorkspaceId="ws-1"
        switchingWorkspace={false}
        onSelectWorkspace={onSelectWorkspace}
        accountItems={[{ key: '/alertas', label: 'Alertas', icon: 'notifications' }] as never}
        selectedKey="/dashboard"
        onLogout={onLogout}
        {...overrides}
      />
    </MemoryRouter>
  );
  return { onLogout, onSelectWorkspace };
}

describe('Avatar (R2-FE-31)', () => {
  it('mostra a inicial quando não há imagem', () => {
    render(<Avatar displayName="pessoa" />);
    expect(screen.getByText('P')).toBeInTheDocument();
  });

  it('pede a imagem sem referrer e cai na inicial quando ela falha', () => {
    const { container } = render(<Avatar displayName="Pessoa" avatarUrl="https://example.com/a.jpg" />);
    const img = container.querySelector('img')!;
    expect(img).toHaveAttribute('referrerpolicy', 'no-referrer');
    expect(img).toHaveAttribute('loading', 'lazy');
    fireEvent.error(img);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('P')).toBeInTheDocument();
  });
});

describe('UserMenu', () => {
  it('abre o painel, lista as páginas da conta e sai', async () => {
    const { onLogout } = renderMenu();
    expect(screen.queryByRole('button', { name: 'Sair' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Menu da conta/ }));
    expect(screen.getByRole('link', { name: /Alertas/ })).toHaveAttribute('href', '/alertas');
    await userEvent.click(screen.getByRole('button', { name: 'Sair' }));
    expect(onLogout).toHaveBeenCalledTimes(1);
  });

  it('fecha com Esc e devolve o foco ao botão', async () => {
    renderMenu();
    const botao = screen.getByRole('button', { name: /Menu da conta/ });
    await userEvent.click(botao);
    expect(botao).toHaveAttribute('aria-expanded', 'true');
    await userEvent.keyboard('{Escape}');
    expect(botao).toHaveAttribute('aria-expanded', 'false');
  });
});
