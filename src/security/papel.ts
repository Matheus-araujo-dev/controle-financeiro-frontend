import { useAuthStore } from '../store/auth-store';

/** Papéis do membro na família/espaço ativo (backend: `PapelEscritaFilter`). */
export type PapelFamilia = 'Administrador' | 'Membro' | 'Visualizador';

const NIVEL: Record<PapelFamilia, number> = { Visualizador: 0, Membro: 1, Administrador: 2 };

/**
 * SEG-09: guarda de papel no cliente — só esconde o que o servidor recusaria; a autorização real é
 * do backend. Papel ausente (sessão antiga, modo local) não esconde nada: o backend decide.
 */
export function temPapel(papel: string | null | undefined, minimo: PapelFamilia) {
  if (!papel || !(papel in NIVEL)) return true;
  return NIVEL[papel as PapelFamilia] >= NIVEL[minimo];
}

export const usePapelAtual = () =>
  useAuthStore((state) => (state.currentUser?.workspace ?? state.currentUser?.familia)?.papel ?? null);
