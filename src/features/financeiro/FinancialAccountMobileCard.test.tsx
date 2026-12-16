import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { FinancialAccountMobileCard } from './FinancialAccountMobileCard';
import type { FinancialRecord } from './account-row-actions';

const base: FinancialRecord = {
  id: '1',
  descricao: 'Honorário contabilidade',
  recebedorNome: 'Renan Contador',
  pagadorNome: 'Matheus',
  dataVencimento: '2026-12-20',
  statusCodigo: 'PENDENTE',
  valorLiquido: 300,
  formaPagamentoNome: 'Pix',
  quantidadeParcelas: 1,
  numeroParcela: 1
};

function setup(record: Partial<FinancialRecord> = {}, isPagar = true) {
  const handlers = {
    onLiquidar: vi.fn(), onVerFatura: vi.fn(), onEstornar: vi.fn(), onDuplicar: vi.fn(), onAbrir: vi.fn()
  };
  render(<FinancialAccountMobileCard record={{ ...base, ...record }} isPagar={isPagar} statusLabel="Pendente" {...handlers} />);
  return handlers;
}

describe('FinancialAccountMobileCard', () => {
  it('mostra chips sem rótulos FORMA/PARCELA e esconde parcela única', () => {
    setup();
    expect(screen.getByTestId('card-chips')).toHaveTextContent('Pix · Matheus');
    expect(screen.queryByText(/forma:/i)).toBeNull();
    // Data saiu do card: vai no cabeçalho do dia (ou pequena na linha 3 com showDate).
    expect(screen.queryByText('dez')).toBeNull();
  });

  it('mostra a parcela quando há mais de uma', () => {
    setup({ numeroParcela: 2, quantidadeParcelas: 10 });
    expect(screen.getByTestId('card-chips')).toHaveTextContent('Pix · Matheus · 2/10');
  });

  it('Pagar só quando pode liquidar; menu sempre presente', () => {
    const h = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Pagar' }));
    expect(h.onLiquidar).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Mais ações' })).toBeInTheDocument();
  });

  it('liquidada: sem Pagar, com Estornar no menu', () => {
    const h = setup({ statusCodigo: 'LIQUIDADA' });
    expect(screen.queryByRole('button', { name: 'Pagar' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Mais ações' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Estornar/ }));
    expect(h.onEstornar).toHaveBeenCalled();
  });

  it('menu traz lançar similar e abrir', () => {
    const h = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Mais ações' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Lançar similar/ }));
    expect(h.onDuplicar).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Mais ações' }));
    expect(screen.getByRole('menuitem', { name: /Abrir/ })).toBeInTheDocument();
  });

  it('compra no cartão mostra Ver fatura no lugar de Pagar', () => {
    const h = setup({ cartaoId: 'c1', faturaCartaoId: 'f1' });
    expect(screen.queryByRole('button', { name: 'Pagar' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Ver fatura/ }));
    expect(h.onVerFatura).toHaveBeenCalled();
  });

  it('a receber usa Receber e não mostra copiar', () => {
    setup({ pagamento: { codigoEfetivo: 'x', tipoEfetivo: 'CHAVE_PIX' } as never }, false);
    expect(screen.getByRole('button', { name: 'Receber' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Copiar/ })).toBeNull();
  });

  it('copia o Pix efetivo para a área de transferência', () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    setup({ pagamento: { codigoEfetivo: 'chave@pix.com', tipoEfetivo: 'CHAVE_PIX' } as never });
    fireEvent.click(screen.getByRole('button', { name: /Copiar Pix/ }));
    expect(writeText).toHaveBeenCalledWith('chave@pix.com');
  });

  it('boleto usa "Copiar código"; sem código não há botão', () => {
    setup({ pagamento: { codigoEfetivo: '123', tipoEfetivo: 'BOLETO_BANCARIO' } as never });
    expect(screen.getByRole('button', { name: /Copiar código/ })).toBeInTheDocument();
  });

  it('sem código efetivo não mostra copiar', () => {
    setup();
    expect(screen.queryByRole('button', { name: /Copiar/ })).toBeNull();
  });

  it('no modo de seleção esconde a faixa de ações (Pagar, copiar, ⋯)', () => {
    render(<FinancialAccountMobileCard record={base} isPagar selectionMode statusLabel="Pendente" onLiquidar={vi.fn()} onVerFatura={vi.fn()} onDuplicar={vi.fn()} onAbrir={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Pagar' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mais ações' })).toBeNull();
    expect(screen.getByText('Honorário contabilidade')).toBeInTheDocument();
  });
});
