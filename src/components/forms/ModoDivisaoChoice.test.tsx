import { render, screen } from '@testing-library/react';
import { ModoDivisaoChoice } from './ModoDivisaoChoice';

const pessoas = [
  { id: 'a', label: 'Ana' },
  { id: 'b', label: 'Bia' }
];

describe('ModoDivisaoChoice', () => {
  it('sem escolha mostra o título com a quantidade e a dica de atenção', () => {
    render(<ModoDivisaoChoice modo="" onModoChange={vi.fn()} pessoas={pessoas} onPrincipalChange={vi.fn()} />);
    expect(screen.getByText('Como lançar para 2 pessoas?')).toBeInTheDocument();
    expect(screen.getByText('Escolha uma opção para continuar.')).toBeInTheDocument();
  });

  it('conta única mostra "Quem paga" com rótulo visível e o combobox do projeto', () => {
    render(<ModoDivisaoChoice modo="ContaUnica" onModoChange={vi.fn()} pessoas={pessoas} onPrincipalChange={vi.fn()} />);
    expect(screen.getByText('Quem paga')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /Quem paga a conta única/i })).toBeInTheDocument();
    expect(screen.queryByText('Escolha uma opção para continuar.')).not.toBeInTheDocument();
  });

  it('envio barrado (focusSignal + erro) leva a escolha para a tela e foca a primeira opção', () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    const { rerender } = render(<ModoDivisaoChoice modo="" onModoChange={vi.fn()} pessoas={pessoas} onPrincipalChange={vi.fn()} />);
    expect(scroll).not.toHaveBeenCalled();
    rerender(
      <ModoDivisaoChoice modo="" onModoChange={vi.fn()} pessoas={pessoas} onPrincipalChange={vi.fn()} error="Escolha" focusSignal={{ message: 'Escolha' }} />
    );
    expect(scroll).toHaveBeenCalled();
    expect(screen.getByRole('radio', { name: /1 conta para cada pessoa/i })).toHaveFocus();
  });
});
