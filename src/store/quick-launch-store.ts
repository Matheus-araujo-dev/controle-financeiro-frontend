import { create } from 'zustand';
import type { QuickLaunchInitialValues } from '../components/quick-launch/QuickLaunchButton';

export type QuickLaunchRequest = {
  seq: number;
  /** Tipo inicial (atalhos do app e do teclado). */
  tipo?: 'pagar' | 'receber' | 'transferencia';
  /** Valores iniciais (duplicar lançamento). */
  initialValues?: QuickLaunchInitialValues;
};

type QuickLaunchState = {
  request: QuickLaunchRequest | null;
  open: (request?: Omit<QuickLaunchRequest, 'seq'>) => void;
  consume: () => void;
};

/**
 * Pedido de abertura do lançamento rápido feito fora do botão (atalho de teclado, "Duplicar" na
 * lista, atalhos do ícone do app). O botão visível do shell atende e consome o pedido.
 */
export const useQuickLaunchStore = create<QuickLaunchState>((set, get) => ({
  request: null,
  open: (request) => set({ request: { ...request, seq: (get().request?.seq ?? 0) + 1 } }),
  consume: () => set({ request: null })
}));

export function openQuickLaunch(request?: Omit<QuickLaunchRequest, 'seq'>): void {
  useQuickLaunchStore.getState().open(request);
}
