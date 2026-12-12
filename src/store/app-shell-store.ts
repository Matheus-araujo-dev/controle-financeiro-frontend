import { create } from 'zustand';

type AppShellState = {
  pageTitle: string;
  setPageTitle: (value: string) => void;
};

export const useAppShellStore = create<AppShellState>((set) => ({
  pageTitle: 'Dashboard',
  setPageTitle: (pageTitle) => set({ pageTitle })
}));
