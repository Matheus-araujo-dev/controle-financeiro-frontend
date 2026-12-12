import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PageState } from './PageState';

describe('PageState', () => {
  it('renders the loading state', () => {
    render(<PageState state="loading" title="Carregando dashboard" />);

    expect(screen.getByTestId('page-state-loading')).toBeInTheDocument();
    expect(screen.getByText('Carregando dashboard')).toBeInTheDocument();
  });

  it('renders the error state', () => {
    render(<PageState state="error" title="Falha" subtitle="Tente novamente." />);

    expect(screen.getByTestId('page-state-error')).toBeInTheDocument();
    expect(screen.getByText('Falha')).toBeInTheDocument();
    expect(screen.getByText('Tente novamente.')).toBeInTheDocument();
  });

  it('renders the empty state with its call to action', async () => {
    const onAction = vi.fn();
    render(<PageState state="empty" title="Nada por aqui" subtitle="Cadastre o primeiro item." actionLabel="Cadastrar" onAction={onAction} />);

    expect(screen.getByTestId('page-state-empty')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Nada por aqui' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cadastrar' }));
    expect(onAction).toHaveBeenCalledOnce();
  });

  it('does not render an action button without both label and handler', () => {
    render(<PageState state="empty" title="Nada" subtitle="Sem ação." actionLabel="Cadastrar" />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
