import { render, screen } from '@testing-library/react';
import { FaturaMobileCard } from './FaturaMobileCard';
import type { FaturaResumo } from '../../types/financeiro';

const fatura = {
  id: 'f1', cartaoId: 'c1', cartaoNome: 'Mercado pago', competencia: '2026-12', dataFechamento: '2026-12-11', dataVencimento: '2026-12-16',
  valorTotal: 4701.3, statusCodigo: 'FECHADA', statusNome: 'Fechada', quantidadeItens: 12, valorConferido: 4411, valorDocumento: 4701.3
} as unknown as FaturaResumo;

describe('FaturaMobileCard', () => {
  it('cartão + final numa linha, fechamento/vencimento com status e conferência na linha 3', () => {
    render(<FaturaMobileCard fatura={fatura} numeroFinal="9625" />);
    expect(screen.getByText('Mercado pago')).toHaveClass('truncate');
    expect(screen.getByText('•9625', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('Fecha 11/12 · Vence 16/12')).toBeInTheDocument();
    expect(screen.getByText('Fechada')).toBeInTheDocument();
    expect(screen.getByTestId('fatura-card-linha3')).toHaveTextContent('12 itens');
    expect(screen.getByTestId('fatura-conferencia').textContent).toMatch(/4\.411,00 de R\$\s?4\.701,30 conferido/);
  });

  it('sem documento importado não mostra conferência', () => {
    render(<FaturaMobileCard fatura={{ ...fatura, valorDocumento: null, quantidadeItens: 1 } as FaturaResumo} />);
    expect(screen.queryByTestId('fatura-conferencia')).toBeNull();
    expect(screen.getByTestId('fatura-card-linha3')).toHaveTextContent('1 item');
  });
});
