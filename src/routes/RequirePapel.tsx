import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { temPapel, usePapelAtual, type PapelFamilia } from '../security/papel';

/** SEG-09: rota que o papel atual não pode usar vai para /acesso-negado em vez de falhar só ao salvar. */
export function RequirePapel({ minimo, children }: { minimo: PapelFamilia; children: ReactNode }) {
  const papel = usePapelAtual();
  return temPapel(papel, minimo) ? children : <Navigate to="/acesso-negado" replace />;
}
