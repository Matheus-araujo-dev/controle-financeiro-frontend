import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DashboardPendingActions } from './DashboardPendingActions';
import type { DashboardContaResumo } from '../../../types/dashboard';
import { addDaysIso, todayIso } from '../../../shared/date';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

function makeItem(overrides: Partial<DashboardContaResumo> = {}): DashboardContaResumo {
  return {
    id: 'item-1',
    tipoLancamento: 'ContaPagar',
    descricao: 'Aluguel',
    pessoaNome: 'Imobiliária XYZ',
    dataVencimento: '2026-07-20',
    valor: 2500,
    statusCodigo: 'VENCIDA',
    statusNome: 'Vencida',
    ...overrides
  };
}

// Nos testes, os totais do backend são simulados a partir das listas, salvo quando o teste os informa.
function totaisDasListas(vencidas: DashboardContaResumo[], aVencer: DashboardContaResumo[]) {
  const soma = (items: DashboardContaResumo[], receber: boolean) =>
    items.filter((i) => (i.tipoLancamento === 'ContaReceber') === receber).reduce((acc, i) => acc + i.valor, 0);
  return {
    totalAPagar: soma([...vencidas, ...aVencer], false),
    totalAReceber: soma([...vencidas, ...aVencer], true),
    totalAPagarVencido: soma(vencidas, false),
    totalAReceberVencido: soma(vencidas, true),
    quantidadeVencidas: vencidas.length,
  };
}

function renderComponent(props: Partial<Parameters<typeof DashboardPendingActions>[0]> = {}) {
  const vencidas = props.vencidas ?? [];
  const aVencer = props.aVencer ?? [];
  return render(
    <MemoryRouter>
      <DashboardPendingActions vencidas={vencidas} aVencer={aVencer} totais={props.totais ?? totaisDasListas(vencidas, aVencer)} />
    </MemoryRouter>
  );
}

describe('DashboardPendingActions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows empty state when no items', () => {
    renderComponent();
    expect(screen.getByText('Tudo em dia! Sem pendências.')).toBeInTheDocument();
  });

  it('renders the header with "Pendências" title', () => {
    renderComponent();
    expect(screen.getByText('Pendências')).toBeInTheDocument();
  });

  it('shows vencidas badge count', () => {
    renderComponent({
      vencidas: [
        makeItem({ id: 'v1', descricao: 'Conta 1' }),
        makeItem({ id: 'v2', descricao: 'Conta 2' })
      ]
    });
    expect(screen.getByText('2 vencidas')).toBeInTheDocument();
  });

  it('shows singular vencida badge for single item', () => {
    renderComponent({
      vencidas: [makeItem({ id: 'v1', descricao: 'Conta 1' })]
    });
    expect(screen.getByText('1 vencida')).toBeInTheDocument();
  });

  it('separa os totais a pagar e a receber em vez de somá-los (BUG-44)', () => {
    renderComponent({
      vencidas: [makeItem({ id: 'v1', valor: 1000 })],
      aVencer: [
        makeItem({ id: 'a1', valor: 500, dataVencimento: '2099-12-31' }),
        makeItem({ id: 'r1', valor: 300, dataVencimento: '2099-12-31', tipoLancamento: 'ContaReceber' })
      ]
    });
    expect(screen.queryByText('Total pendente')).not.toBeInTheDocument();
    expect(screen.getByText('Total a pagar').nextElementSibling).toHaveTextContent('1.500,00');
    expect(screen.getByText('Total a receber').nextElementSibling).toHaveTextContent('300,00');
  });

  it('displays "Em atraso a pagar" section when there are vencidas', () => {
    renderComponent({
      vencidas: [makeItem({ id: 'v1', valor: 1500 })]
    });
    expect(screen.getByText('Em atraso a pagar')).toBeInTheDocument();
  });

  it('renders vencidas group header', () => {
    renderComponent({
      vencidas: [makeItem({ id: 'v1', descricao: 'Fatura elétrica' })]
    });
    expect(screen.getByText('Vencidas')).toBeInTheDocument();
    expect(screen.getByText('Fatura elétrica')).toBeInTheDocument();
  });

  it('renders items that vence today under "Vencem hoje" group', () => {
    const today = todayIso();
    renderComponent({
      aVencer: [makeItem({ id: 'a1', descricao: 'Boleto hoje', dataVencimento: today })]
    });
    expect(screen.getByText('Vencem hoje')).toBeInTheDocument();
    expect(screen.getByText('Boleto hoje')).toBeInTheDocument();
  });

  it('renders items within 7 days under "Próximos 7 dias" group', () => {
    const in3days = addDaysIso(todayIso(), 3);
    renderComponent({
      aVencer: [makeItem({ id: 'a1', descricao: 'Conta semana', dataVencimento: in3days })]
    });
    expect(screen.getByText('Próximos 7 dias')).toBeInTheDocument();
    expect(screen.getByText('Conta semana')).toBeInTheDocument();
  });

  it('renders items beyond 7 days under "Restante do mês" group', () => {
    const in15days = addDaysIso(todayIso(), 15);
    renderComponent({
      aVencer: [makeItem({ id: 'a1', descricao: 'Conta mês', dataVencimento: in15days })]
    });
    expect(screen.getByText('Restante do mês')).toBeInTheDocument();
    expect(screen.getByText('Conta mês')).toBeInTheDocument();
  });

  it('shows StatusBadge with "Vencida" for overdue items', () => {
    renderComponent({
      vencidas: [makeItem({ id: 'v1', descricao: 'Item vencido' })]
    });
    expect(screen.getByText('Vencida')).toBeInTheDocument();
  });

  it('shows StatusBadge "A pagar" for ContaPagar items a vencer', () => {
    const in3days = addDaysIso(todayIso(), 3);
    renderComponent({
      aVencer: [makeItem({ id: 'a1', tipoLancamento: 'ContaPagar', dataVencimento: in3days })]
    });
    expect(screen.getByText('A pagar')).toBeInTheDocument();
  });

  it('shows StatusBadge "A receber" for ContaReceber items a vencer', () => {
    const in3days = addDaysIso(todayIso(), 3);
    renderComponent({
      aVencer: [makeItem({ id: 'a1', tipoLancamento: 'ContaReceber', dataVencimento: in3days })]
    });
    expect(screen.getByText('A receber')).toBeInTheDocument();
  });

  it('shows person name', () => {
    renderComponent({
      vencidas: [makeItem({ id: 'v1', pessoaNome: 'Fornecedor Beta' })]
    });
    expect(screen.getByText('Fornecedor Beta')).toBeInTheDocument();
  });

  it('navigates to /contas-pagar/:id on click for ContaPagar', () => {
    renderComponent({
      vencidas: [makeItem({ id: 'cp-123', tipoLancamento: 'ContaPagar' })]
    });
    fireEvent.click(screen.getByText('Aluguel'));
    expect(mockNavigate).toHaveBeenCalledWith('/contas-pagar/cp-123');
  });

  it('navigates to /contas-receber/:id on click for ContaReceber', () => {
    renderComponent({
      vencidas: [makeItem({ id: 'cr-456', tipoLancamento: 'ContaReceber' })]
    });
    fireEvent.click(screen.getByText('Aluguel'));
    expect(mockNavigate).toHaveBeenCalledWith('/contas-receber/cr-456');
  });

  it('não exibe botão de liquidar sem ação (UX-W-26)', () => {
    renderComponent({ vencidas: [makeItem({ id: 'v1', descricao: 'Para liquidar' })] });
    expect(screen.queryByLabelText('Liquidar Para liquidar')).not.toBeInTheDocument();
    expect(screen.queryByTitle('Liquidar')).not.toBeInTheDocument();
  });

  it('renders valor in error color for ContaPagar', () => {
    const { container } = renderComponent({
      vencidas: [makeItem({ tipoLancamento: 'ContaPagar' })]
    });
    const errorAmount = container.querySelector('.text-error.font-bold');
    expect(errorAmount).toBeInTheDocument();
  });

  it('renders valor in primary color for ContaReceber', () => {
    const { container } = renderComponent({
      vencidas: [makeItem({ tipoLancamento: 'ContaReceber' })]
    });
    const primaryAmount = container.querySelector('.text-primary.font-bold');
    expect(primaryAmount).toBeInTheDocument();
  });

  it('uses backend totals instead of summing the truncated lists', () => {
    renderComponent({
      vencidas: [makeItem({ id: 'v1', valor: 100 })],
      totais: { totalAPagar: 4701.15, totalAReceber: 0, totalAPagarVencido: 900, totalAReceberVencido: 0, quantidadeVencidas: 7 },
    });
    expect(screen.getByText('7 vencidas')).toBeInTheDocument();
    expect(screen.getByText(/4\.701,15/)).toBeInTheDocument();
    expect(screen.getByText(/900,00/)).toBeInTheDocument();
  });

  it('shows a card invoice without account as payable and opens the invoice', () => {
    renderComponent({
      aVencer: [makeItem({ id: 'fatura-1', tipoLancamento: 'FaturaCartao', descricao: 'Fatura Mercado Pago 2026-12', dataVencimento: '2999-12-16', statusCodigo: 'FATURA_ABERTA', statusNome: 'Fatura aberta' })],
    });
    expect(screen.getByText('Fatura')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Fatura Mercado Pago 2026-12'));
    expect(mockNavigate).toHaveBeenCalledWith('/faturas/fatura-1');
  });
});
