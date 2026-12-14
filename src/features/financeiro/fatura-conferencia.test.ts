import { describe, expect, it } from 'vitest';
import { formatCurrencyBRL } from '../../shared/currency';
import { conferenciaFatura, textoConferencia } from './fatura-conferencia';

describe('conferenciaFatura', () => {
  it('sem total do documento não há conferência', () => {
    expect(conferenciaFatura({ valorTotal: 100, valorConferido: 100, valorDocumento: null })).toBeNull();
    expect(conferenciaFatura({ valorTotal: 100 })).toBeNull();
  });

  it('documento igual ao lançado não mostra conferência', () => {
    expect(conferenciaFatura({ valorTotal: 50.1, valorConferido: 50.1, valorDocumento: 50.1 })).toBeNull();
  });

  it('mostra o que falta lançar em relação ao total do documento', () => {
    const conferencia = conferenciaFatura({ valorTotal: 4000, valorConferido: 1200.5, valorDocumento: 4000 });
    expect(conferencia).toEqual({ documento: 4000, conferido: 1200.5, diferenca: 2799.5 });
    expect(textoConferencia(conferencia!)).toBe(`conferido ${formatCurrencyBRL(1200.5)} de ${formatCurrencyBRL(4000)}`);
  });
});
