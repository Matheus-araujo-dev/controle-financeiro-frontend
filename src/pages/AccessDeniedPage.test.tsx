import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AccessDeniedPage } from './AccessDeniedPage';

it('explica o bloqueio no padrão visual do app, sem textos de fase antiga (UX-W-28)', () => {
  render(<MemoryRouter><AccessDeniedPage /></MemoryRouter>);
  expect(screen.getByRole('heading', { name: 'Acesso negado' })).toBeInTheDocument();
  expect(screen.queryByText(/nesta fase/)).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Voltar ao início' })).toHaveAttribute('href', '/dashboard');
});
