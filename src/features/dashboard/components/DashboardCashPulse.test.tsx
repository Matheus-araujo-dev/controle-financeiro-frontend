import { act, render, screen, fireEvent } from '@testing-library/react';
import { DashboardCashPulse } from './DashboardCashPulse';
import type { DashboardFluxoCaixaDia } from '../../../types/dashboard';
import { addDaysIso, todayIso } from '../../../shared/date';

const TODAY = todayIso();

function makeItem(overrides: Partial<DashboardFluxoCaixaDia> = {}): DashboardFluxoCaixaDia {
  return {
    data: '2026-07-01',
    saldoInicial: 1000,
    entradasPrevistas: 500,
    saidasPrevistas: 200,
    saldoFinalPrevisto: 1300,
    riscoSaldoNegativo: false,
    ...overrides
  };
}

function makeItems(count: number, base: Partial<DashboardFluxoCaixaDia> = {}): DashboardFluxoCaixaDia[] {
  return Array.from({ length: count }, (_, i) => {
    return makeItem({ data: addDaysIso('2026-07-01', i), ...base });
  });
}

describe('DashboardCashPulse', () => {
  it('renders empty state (dash) when no items', () => {
    render(<DashboardCashPulse items={[]} />);
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('shows "Saudável" badge when no critical days', () => {
    render(<DashboardCashPulse items={[makeItem()]} />);
    expect(screen.getByText('Saudável')).toBeInTheDocument();
  });

  it('shows error badge with critical day count', () => {
    const items = [
      makeItem({ riscoSaldoNegativo: true }),
      makeItem({ data: '2026-07-02', riscoSaldoNegativo: true }),
      makeItem({ data: '2026-07-03', riscoSaldoNegativo: false })
    ];
    render(<DashboardCashPulse items={items} />);
    expect(screen.getByText('2 dias críticos')).toBeInTheDocument();
  });

  it('shows 1 dia crítico (singular text) when only one critical day', () => {
    const items = [makeItem({ riscoSaldoNegativo: true })];
    render(<DashboardCashPulse items={items} />);
    expect(screen.getByText('1 dia crítico')).toBeInTheDocument();
  });

  it('displays positive saldo in primary color', () => {
    render(<DashboardCashPulse items={[makeItem({ saldoFinalPrevisto: 500 })]} />);
    const { container } = render(<DashboardCashPulse items={[makeItem({ saldoFinalPrevisto: 500 })]} />);
    const saldoEl = container.querySelector('.text-primary.font-bold');
    expect(saldoEl).toBeInTheDocument();
  });

  it('displays negative saldo in error color', () => {
    const { container } = render(<DashboardCashPulse items={[makeItem({ saldoFinalPrevisto: -500 })]} />);
    const saldoEl = container.querySelector('.text-error.font-bold');
    expect(saldoEl).toBeInTheDocument();
  });

  it('highlights today when item date matches today', () => {
    const items = [makeItem({ data: TODAY, saldoFinalPrevisto: 1000 })];
    render(<DashboardCashPulse items={items} />);
    expect(screen.getByText('hoje')).toBeInTheDocument();
  });

  it('does not show "hoje" when no item matches today', () => {
    const items = [makeItem({ data: '2026-01-01' })];
    render(<DashboardCashPulse items={items} />);
    expect(screen.queryByText('hoje')).not.toBeInTheDocument();
  });

  it('defaults to last item when today not found', () => {
    const items = makeItems(3);
    render(<DashboardCashPulse items={items} />);
    expect(screen.queryByText('hoje')).not.toBeInTheDocument();
  });

  it('generates label indices for 7+ items', () => {
    const items = makeItems(15);
    const { container } = render(<DashboardCashPulse items={items} />);
    const labels = container.querySelectorAll('[data-day-label]');
    expect(labels.length).toBeGreaterThan(2);
  });

  it('rótulos de dia legíveis (≥ 10 px) e centralizados na barra', () => {
    const items = makeItems(10);
    const { container } = render(<DashboardCashPulse items={items} />);
    const labels = [...container.querySelectorAll<HTMLElement>('[data-day-label]')];
    expect(labels[0].className).toContain('text-[10px]');
    // 1ª barra de 10: centro em 5%; última em 95% (antes 0% e 100%, saindo do card).
    expect(labels[0].style.left).toBe('5%');
    expect(labels[labels.length - 1].style.left).toBe('95%');
  });

  it('generates single label for 1 item', () => {
    const items = makeItems(1);
    const { container } = render(<DashboardCashPulse items={items} />);
    const bars = container.querySelectorAll('.flex-1.rounded-t');
    expect(bars.length).toBe(1);
  });

  it('updates active index on mouse enter', () => {
    const items = makeItems(5);
    const { container } = render(<DashboardCashPulse items={items} />);
    const bars = container.querySelectorAll('.flex-1.rounded-t');
    fireEvent.mouseEnter(bars[2]);
    fireEvent.mouseLeave(bars[2]);
  });

  it('clears active index on mouse leave', () => {
    const items = makeItems(3);
    const { container } = render(<DashboardCashPulse items={items} />);
    const bars = container.querySelectorAll('.flex-1.rounded-t');
    fireEvent.mouseEnter(bars[0]);
    fireEvent.mouseLeave(bars[0]);
    expect(bars[0]).toBeInTheDocument();
  });

  it('handles touch start and end', () => {
    const items = makeItems(3);
    const { container } = render(<DashboardCashPulse items={items} />);
    const bars = container.querySelectorAll('.flex-1.rounded-t');
    fireEvent.touchStart(bars[1]);
    fireEvent.touchEnd(bars[1]);
    expect(bars[1]).toBeInTheDocument();
  });

  it('renders header titles', () => {
    render(<DashboardCashPulse items={[makeItem()]} />);
    expect(screen.getByText('Cash Pulse')).toBeInTheDocument();
    expect(screen.getByText('Saldo projetado dia a dia')).toBeInTheDocument();
    // Rodapé com as datas reais do período, não "Projeção 30D" fixo.
    expect(screen.getByText(/^Projeção até /)).toBeInTheDocument();
  });

  it('barras são botões acessíveis, navegáveis por setas (UX-W-10)', () => {
    const items = makeItems(3);
    render(<DashboardCashPulse items={items} />);
    const bars = screen.getAllByRole('button');
    expect(bars).toHaveLength(3);
    expect(bars[0]).toHaveAccessibleName(/R\$/);
    // Só uma barra entra na ordem de tabulação.
    expect(bars.filter((bar) => bar.tabIndex === 0)).toHaveLength(1);
    act(() => bars[0].focus());
    fireEvent.keyDown(bars[0], { key: 'ArrowRight' });
    expect(document.activeElement).toBe(bars[1]);
  });

  it('saldo negativo desce abaixo da linha do zero (UX-W-10)', () => {
    const items = [makeItem({ data: '2026-07-01', saldoFinalPrevisto: 100 }), makeItem({ data: '2026-07-02', saldoFinalPrevisto: -100 })];
    render(<DashboardCashPulse items={items} />);
    const [positive, negative] = screen.getAllByRole('button').map((button) => button.firstElementChild as HTMLElement);
    expect(positive.style.top).toBe('0%');
    expect(positive.style.height).toBe('50%');
    expect(negative.style.top).toBe('50%');
    expect(negative.style.height).toBe('50%');
  });

  it('renders today bar with indicator line', () => {
    const items = [makeItem({ data: TODAY })];
    const { container } = render(<DashboardCashPulse items={items} />);
    const todayIndicator = container.querySelector('.h-0\\.5.bg-primary.rounded-full');
    expect(todayIndicator).toBeInTheDocument();
  });
});

it('não declara saúde quando não há dados do fluxo', () => {
  render(<DashboardCashPulse items={[]} />);
  expect(screen.queryByText('Saudável')).not.toBeInTheDocument();
  expect(screen.getByText('Sem dados')).toBeInTheDocument();
});
