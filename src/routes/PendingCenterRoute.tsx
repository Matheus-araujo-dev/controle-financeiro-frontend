import { lazy } from 'react';
import { Navigate } from 'react-router-dom';
import { isPendingCenterEnabled } from '../constants/feature-flags';

const PendingCenterPage = lazy(() => import('../features/pendencias/PendingCenterPage').then((m) => ({ default: m.PendingCenterPage })));

/** Com a flag desligada a rota redireciona para o dashboard, como documentado em `.env.example`. */
export function PendingCenterRoute() {
  return isPendingCenterEnabled() ? <PendingCenterPage /> : <Navigate to="/dashboard" replace />;
}
