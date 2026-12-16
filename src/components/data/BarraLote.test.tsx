import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BarraLote } from './BarraLote';

describe('BarraLote', () => {
  it('resumo em cima, ação principal à parte e secundárias com rótulo inteiro em grade de 2 colunas', async () => {
    const pagar = vi.fn();
    render(
      <BarraLote
        quantidade={3}
        rotulo="contas"
        onLimpar={vi.fn()}
        resumo="3 selecionadas · R$ 3.949,94"
        detalhe="Saldo em aberto das contas marcadas."
        principal={{ key: 'p', label: 'Pagar 3 contas', icon: 'checklist', onClick: pagar }}
        acoes={[
          { key: 'c', label: 'Alterar categoria', icon: 'label', onClick: vi.fn() },
          { key: 'e', label: 'Excluir', icon: 'delete', variant: 'danger', onClick: vi.fn() }
        ]}
      />
    );
    const barra = screen.getByTestId('barra-lote');
    expect(barra).toHaveTextContent('3 selecionadas · R$ 3.949,94');
    const principal = within(barra).getByRole('button', { name: 'Pagar 3 contas' });
    expect(principal).toHaveClass('w-full');
    expect(screen.getByTestId('barra-lote-secundarias')).toHaveClass('grid-cols-2');
    expect(within(screen.getByTestId('barra-lote-secundarias')).getByRole('button', { name: 'Alterar categoria' }).className).toContain('max-lg:[&>span]:whitespace-normal');
    // "Limpar" some no celular (o X da barra de seleção limpa).
    expect(within(barra).getByRole('button', { name: 'Limpar' })).toHaveClass('max-lg:hidden');
    // Acima da navegação inferior e do "+", respeitando a área segura.
    expect(barra.className).toContain('bottom-[calc(env(safe-area-inset-bottom)+6rem)]');
    await userEvent.click(principal);
    expect(pagar).toHaveBeenCalled();
  });

  it('nada aparece sem seleção', () => {
    render(<BarraLote quantidade={0} rotulo="x" onLimpar={vi.fn()} acoes={[]} />);
    expect(screen.queryByTestId('barra-lote')).toBeNull();
  });
});
