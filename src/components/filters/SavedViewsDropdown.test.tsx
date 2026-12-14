import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SavedViewsDropdown } from './SavedViewsDropdown';
import { useAuthStore } from '../../store/auth-store';

const KEY = 'saved-views:u1:sem-espaco:contas-pagar';

function seed() {
  localStorage.setItem(KEY, JSON.stringify([
    { id: 'v1', name: 'Vencidas', filters: { statusCodigo: ['VENCIDA'] }, createdAt: '2026-09-13T00:00:00Z' }
  ]));
}

describe('SavedViewsDropdown (R2-FE-17)', () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.setState({ currentUser: { userId: 'u1', displayName: 'Ana' } });
  });
  afterEach(() => useAuthStore.setState({ currentUser: null }));

  it('não aninha botões: carregar e excluir são irmãos', async () => {
    seed();
    render(<SavedViewsDropdown moduleKey="contas-pagar" currentFilters={{}} onLoadView={vi.fn()} />);
    await userEvent.click(screen.getByLabelText('Visões salvas'));
    const excluir = screen.getByRole('button', { name: 'Excluir visão Vencidas' });
    expect(excluir.parentElement?.closest('button')).toBeNull();
    expect(excluir.className).not.toContain('opacity-0');
  });

  it('carrega a visão e fecha o painel', async () => {
    seed();
    const onLoadView = vi.fn();
    render(<SavedViewsDropdown moduleKey="contas-pagar" currentFilters={{}} onLoadView={onLoadView} />);
    await userEvent.click(screen.getByLabelText('Visões salvas'));
    await userEvent.click(screen.getByRole('button', { name: 'Vencidas' }));
    expect(onLoadView).toHaveBeenCalledWith({ statusCodigo: ['VENCIDA'] });
    expect(screen.queryByRole('button', { name: 'Vencidas' })).not.toBeInTheDocument();
  });

  it('excluir pede confirmação e pode ser desfeito antes de confirmar', async () => {
    seed();
    render(<SavedViewsDropdown moduleKey="contas-pagar" currentFilters={{}} onLoadView={vi.fn()} />);
    await userEvent.click(screen.getByLabelText('Visões salvas'));
    await userEvent.click(screen.getByRole('button', { name: 'Excluir visão Vencidas' }));
    expect(JSON.parse(localStorage.getItem(KEY)!)).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'Manter' }));
    expect(screen.getByRole('button', { name: 'Vencidas' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Excluir visão Vencidas' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar exclusão de Vencidas' }));
    expect(JSON.parse(localStorage.getItem(KEY)!)).toHaveLength(0);
    expect(screen.getByText('Nenhuma visão salva ainda')).toBeInTheDocument();
  });

  it('Esc fecha o painel e devolve o foco ao botão', async () => {
    render(<SavedViewsDropdown moduleKey="contas-pagar" currentFilters={{}} onLoadView={vi.fn()} />);
    const trigger = screen.getByLabelText('Visões salvas');
    await userEvent.click(trigger);
    expect(screen.getByText('Nenhuma visão salva ainda')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByText('Nenhuma visão salva ainda')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('salva sem paginação nem ordenação', async () => {
    render(<SavedViewsDropdown moduleKey="contas-pagar" currentFilters={{ page: 3, pageSize: 20, sortBy: 'x', search: 'luz' }} onLoadView={vi.fn()} />);
    await userEvent.click(screen.getByLabelText('Visões salvas'));
    await userEvent.click(screen.getByText('Salvar visão atual'));
    await userEvent.type(screen.getByLabelText('Nome da visão'), 'Luz{Enter}');
    expect(JSON.parse(localStorage.getItem(KEY)!)[0].filters).toEqual({ search: 'luz' });
  });
});
