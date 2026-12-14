import { render, act, screen, fireEvent } from '@testing-library/react';
import { NotificationCenter } from './NotificationCenter';
import { useNotificationStore, notify } from '../../store/notification-store';

function renderCenter() {
  const utils = render(<NotificationCenter />);
  const polite = utils.container.querySelector('[aria-live="polite"]') as HTMLElement;
  const assertive = utils.container.querySelector('[aria-live="assertive"]') as HTMLElement;
  return { ...utils, polite, assertive };
}

describe('NotificationCenter', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    useNotificationStore.getState().clear();
  });

  it('renderiza as regiões live polite e assertive', () => {
    const { polite, assertive } = renderCenter();
    expect(polite).toBeInTheDocument();
    expect(assertive).toBeInTheDocument();
  });

  it('anuncia sucesso na região polite e mostra o toast', () => {
    const { polite } = renderCenter();
    act(() => notify('success', 'Salvo', 'Tudo certo'));
    expect(polite).toHaveTextContent('Salvo. Tudo certo');
    expect(screen.getByTestId('toast')).toHaveAttribute('data-level', 'success');
  });

  it('anuncia erro na região assertive', () => {
    const { assertive } = renderCenter();
    act(() => notify('error', 'Falhou'));
    expect(assertive).toHaveTextContent('Falhou');
  });

  it('o toast some sozinho e o anúncio permanece para o leitor de tela', () => {
    const { polite } = renderCenter();
    act(() => notify('success', 'Salvo'));
    act(() => vi.advanceTimersByTime(4100));
    expect(screen.queryByTestId('toast')).not.toBeInTheDocument();
    expect(polite).toHaveTextContent('Salvo');
  });

  it('erros repetidos (API fora + nova tentativa) viram um único toast (R2-FE-07)', () => {
    renderCenter();
    act(() => notify('error', 'Falha na comunicação com a API', 'Network Error'));
    act(() => vi.advanceTimersByTime(1000));
    act(() => notify('error', 'Falha na comunicação com a API', 'Network Error'));
    act(() => vi.advanceTimersByTime(1000));
    act(() => notify('error', 'Falha na comunicação com a API', 'Network Error'));
    expect(screen.getAllByTestId('toast')).toHaveLength(1);
  });

  it('fecha pelo botão e pausa o tempo com o ponteiro em cima', () => {
    renderCenter();
    act(() => notify('info', 'Aviso'));
    const toast = screen.getByTestId('toast');
    fireEvent.mouseEnter(toast);
    act(() => vi.advanceTimersByTime(10000));
    expect(screen.getByTestId('toast')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar aviso: Aviso' }));
    expect(screen.queryByTestId('toast')).not.toBeInTheDocument();
  });
});
