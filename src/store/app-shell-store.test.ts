import { useAppShellStore } from './app-shell-store';

describe('app-shell-store', () => {
  afterEach(() => {
    useAppShellStore.setState({ pageTitle: 'Dashboard' });
  });

  it('updates shell state', () => {
    useAppShellStore.getState().setPageTitle('Relatorios');

    expect(useAppShellStore.getState().pageTitle).toBe('Relatorios');
  });
});
