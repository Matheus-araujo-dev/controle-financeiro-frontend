import { render, screen } from '@testing-library/react';
import { ListSummaryCards } from './ListSummaryCards';

describe('ListSummaryCards', () => {
  it('não renderiza nada sem itens', () => {
    const { container } = render(<ListSummaryCards items={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('estica o último card ímpar no grid de 2 colunas do celular (UX-M-15)', () => {
    render(
      <ListSummaryCards
        columns={3}
        items={[
          { key: 'a', label: 'Pendente', value: 'R$ 1,00', caption: '2 registros no filtro' },
          { key: 'b', label: 'Vence hoje', value: 'R$ 0,00' },
          { key: 'c', label: 'Liquidado', value: 'R$ 3,00', tone: 'success' }
        ]}
      />
    );
    const section = screen.getByText('Pendente').closest('section');
    expect(section?.className).toContain('max-lg:[&>*:last-child:nth-child(odd)]:col-span-2');
    expect(section?.className).toContain('lg:grid-cols-3');
    expect(screen.getByText('2 registros no filtro')).toBeInTheDocument();
  });
});
