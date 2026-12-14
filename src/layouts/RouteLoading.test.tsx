import { render, screen } from '@testing-library/react';
import { lazy, Suspense } from 'react';
import { RouteLoading } from './RouteLoading';
import { preloadRoute, registerRoutesForPreload } from '../routes/route-preload';
import { lazyWithRetry } from '../routes/lazy-with-retry';

describe('carregamento de rota (R2-FE-15)', () => {
  it('mostra o esqueleto enquanto a tela lazy não chega', async () => {
    let liberar: (mod: { default: () => React.ReactElement }) => void = () => {};
    const Tela = lazy(() => new Promise<{ default: () => React.ReactElement }>((resolve) => { liberar = resolve; }));
    render(<Suspense fallback={<RouteLoading />}><Tela /></Suspense>);
    expect(screen.getByRole('status')).toHaveTextContent('Carregando tela…');
    liberar({ default: () => <p>Tela pronta</p> });
    expect(await screen.findByText('Tela pronta')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('pré-carrega o chunk da rota uma única vez', () => {
    const factory = vi.fn().mockResolvedValue({ default: () => null });
    const Tela = lazyWithRetry(factory);
    registerRoutesForPreload([{ path: '/', children: [{ path: 'agenda', element: <Tela /> }, { path: 'simples', element: <p /> }] }]);
    preloadRoute('/agenda');
    preloadRoute('/agenda');
    preloadRoute('/simples');
    preloadRoute('/nao-existe');
    expect(factory).toHaveBeenCalledTimes(1);
  });
});
