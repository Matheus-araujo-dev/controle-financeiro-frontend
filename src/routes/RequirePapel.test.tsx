import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useAuthStore } from '../store/auth-store';
import { RequirePapel } from './RequirePapel';

function renderAt(papel: string | null) {
  useAuthStore.setState({
    currentUser: { userId: 'u1', displayName: 'Ana', workspace: papel ? { id: 'w1', nome: 'Casa', papel } : null }
  });
  return render(
    <MemoryRouter initialEntries={['/seguranca/api-keys']}>
      <Routes>
        <Route path="/seguranca/api-keys" element={<RequirePapel minimo="Membro"><p>Tela de chaves</p></RequirePapel>} />
        <Route path="/acesso-negado" element={<p>Acesso negado</p>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('RequirePapel (SEG-09)', () => {
  afterEach(() => useAuthStore.setState({ currentUser: null, token: null }));

  it('redireciona o Visualizador para /acesso-negado', () => {
    renderAt('Visualizador');
    expect(screen.getByText('Acesso negado')).toBeInTheDocument();
    expect(screen.queryByText('Tela de chaves')).not.toBeInTheDocument();
  });

  it.each(['Membro', 'Administrador', null])('libera a tela para %s', (papel) => {
    renderAt(papel);
    expect(screen.getByText('Tela de chaves')).toBeInTheDocument();
  });
});
