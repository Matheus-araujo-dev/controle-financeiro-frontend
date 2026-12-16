import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { FaturaItemMobileCard, tipoFaturaItem } from './FaturaItemMobileCard';
import type { FaturaItem } from '../../types/financeiro';

const item = {
  contaPagarId: 'c1', descricao: 'Pet Love Clube 2/11', recebedorNome: 'Pet Love', pagadorNome: 'Michelle',
  dataCompra: '2026-11-03', valorLiquido: 89.9, statusCodigo: 'EM_FATURA', numeroParcela: 2, quantidadeParcelas: 11, ehEstorno: false
} as FaturaItem;

describe('FaturaItemMobileCard', () => {
  it('chips pagador · parcela · tipo, sem rótulos e sem repetir a parcela no título', () => {
    render(<FaturaItemMobileCard item={item} statusLabel="Em fatura" onAbrir={vi.fn()} />);
    expect(screen.getByTestId('fatura-item-chips')).toHaveTextContent('Michelle · 2/11 · Parcelada');
    expect(screen.getByText('Pet Love Clube')).toBeInTheDocument();
    expect(screen.queryByText(/pagador:/i)).toBeNull();
    expect(screen.getByTestId('fatura-item-chips')).not.toHaveTextContent(/\d{2} [a-z]{3}/);
  });

  it('sem agrupamento por dia mostra a data pequena na linha 3', () => {
    render(<FaturaItemMobileCard item={item} showDate statusLabel="Em fatura" onAbrir={vi.fn()} />);
    expect(screen.getByTestId('fatura-item-chips').textContent).toMatch(/^\d{2} [a-z]{3} · Michelle/);
  });

  it('menu ⋯ abre o lançamento sem propagar o clique', () => {
    const onAbrir = vi.fn();
    const onCard = vi.fn();
    render(<div onClick={onCard}><FaturaItemMobileCard item={item} statusLabel="Em fatura" onAbrir={onAbrir} /></div>);
    fireEvent.click(screen.getByRole('button', { name: 'Mais ações' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Abrir lançamento/ }));
    expect(onAbrir).toHaveBeenCalled();
    expect(onCard).not.toHaveBeenCalled();
  });

  it('tipo do item', () => {
    expect(tipoFaturaItem({ ehEstorno: true, statusCodigo: 'X', quantidadeParcelas: 1 })).toBe('Estorno');
    expect(tipoFaturaItem({ ehEstorno: false, statusCodigo: 'CANCELADA', quantidadeParcelas: 1 })).toBe('Cancelada');
    expect(tipoFaturaItem({ ehEstorno: false, statusCodigo: 'EM_FATURA', quantidadeParcelas: 1 })).toBe('Avulsa');
  });
});
