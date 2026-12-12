import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { PendingCenterRoute } from './PendingCenterRoute';

vi.mock('../features/pendencias/PendingCenterPage', () => ({ PendingCenterPage: () => <p>Central</p> }));

function renderAt() {
  return render(
    <MemoryRouter initialEntries={['/pendencias']}>
      <Routes>
        <Route path="/pendencias" element={<PendingCenterRoute />} />
        <Route path="/dashboard" element={<p>Dashboard</p>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('PendingCenterRoute', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('abre a central quando a flag não está desligada', async () => {
    vi.stubEnv('VITE_PRODUCT_PENDING_ENABLED', 'true');
    renderAt();
    expect(await screen.findByText('Central')).toBeInTheDocument();
  });

  it('redireciona para o dashboard com a flag desligada (LMP-11)', () => {
    vi.stubEnv('VITE_PRODUCT_PENDING_ENABLED', 'false');
    renderAt();
    expect(screen.getByText('Dashboard')).toBeInTheDocument();
  });
});
