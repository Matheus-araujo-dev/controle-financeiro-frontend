import { calcularParcela, simular, type SimulationInput } from './usePurchaseSimulator';

const baseInput: SimulationInput = {
  valor: 1200,
  parcelas: 12,
  taxaJuros: 0,
  saldoAtual: 5000,
  receitaMensal: 8000,
  despesaMensal: 5000,
};

describe('calcularParcela', () => {
  it('divides evenly when no interest', () => {
    expect(calcularParcela(1200, 12, 0)).toBe(100);
  });

  it('applies Price formula with interest', () => {
    const parcela = calcularParcela(1000, 10, 0.02);
    expect(parcela).toBeCloseTo(111.33, 1);
  });
});

describe('simular', () => {
  it('returns zero interest for a vista and parcelado when rate is 0', () => {
    const result = simular(baseInput);
    expect(result.aVista.custoJuros).toBe(0);
    expect(result.parcelado.custoJuros).toBe(0);
    expect(result.economia).toBe(0);
  });

  it('calculates interest cost correctly', () => {
    const result = simular({ ...baseInput, taxaJuros: 2 });
    expect(result.parcelado.custoJuros).toBeGreaterThan(0);
    expect(result.economia).toBeGreaterThan(0);
    expect(result.parcelado.valorTotal).toBeGreaterThan(baseInput.valor);
  });

  it('recommends a_vista when saldo covers the purchase and keeps the reserve', () => {
    const result = simular({ ...baseInput, valor: 500, saldoAtual: 20000 });
    expect(result.recomendacao).toBe('a_vista');
  });

  it('recommends parcelado when saldo is insufficient', () => {
    const result = simular({ ...baseInput, saldoAtual: 500 });
    expect(result.recomendacao).toBe('parcelado');
  });

  it('recommends nenhuma when both options exceed 70%', () => {
    const result = simular({
      ...baseInput,
      valor: 10000,
      saldoAtual: 0,
      receitaMensal: 1000,
      despesaMensal: 800,
    });
    expect(result.recomendacao).toBe('nenhuma');
  });

  it('alerts when a vista exceeds saldo', () => {
    const result = simular({ ...baseInput, valor: 6000 });
    expect(result.alertas).toContain('O valor à vista supera o saldo atual.');
  });

  it('alerts when parcela exceeds 30% of income', () => {
    const result = simular({ ...baseInput, valor: 6000, parcelas: 2 });
    expect(result.alertas).toContain('A parcela compromete mais de 30% da receita mensal.');
  });

  it('alerts when interest exceeds 20% of original value', () => {
    const result = simular({ ...baseInput, taxaJuros: 5 });
    expect(result.alertas).toContain('Os juros somam mais de 20% do valor original.');
  });

  it('calculates percentual renda correctly', () => {
    const result = simular(baseInput);
    expect(result.aVista.percentualRenda).toBe((1200 / 8000) * 100);
    expect(result.parcelado.percentualRenda).toBe((100 / 8000) * 100);
  });

  it('calculates comprometimento correctly', () => {
    const result = simular(baseInput);
    // À vista sai do saldo: não vira despesa mensal (BUG-34).
    expect(result.aVista.comprometimentoAposCompra).toBe((5000 / 8000) * 100);
    expect(result.parcelado.comprometimentoAposCompra).toBe(((5000 + 100) / 8000) * 100);
  });

  it('does not recommend a purchase when income data is unavailable', () => {
    const result = simular({ ...baseInput, receitaMensal: 0 });
    expect(result.aVista.percentualRenda).toBe(0);
    expect(result.parcelado.comprometimentoAposCompra).toBe(0);
    expect(result.recomendacao).toBe('nenhuma');
    expect(result.alertas).toContain('Dados de receita insuficientes para recomendar a compra.');
  });

  it('compra à vista com saldo folgado não recomenda parcelar com juros (BUG-34)', () => {
    const result = simular({
      valor: 5000,
      parcelas: 12,
      taxaJuros: 1.99,
      saldoAtual: 50000,
      receitaMensal: 8000,
      despesaMensal: 5000,
    });
    expect(result.recomendacao).toBe('a_vista');
    expect(result.aVista.comprometimentoAposCompra).toBe((5000 / 8000) * 100);
    expect(result.saldoAposCompraAVista).toBe(45000);
  });

  it('recomenda parcelar quando pagar à vista compromete a reserva', () => {
    // Sobram 500 após a compra, menos de um mês de despesas (5000).
    const result = simular({ ...baseInput, valor: 4500, taxaJuros: 1 });
    expect(result.recomendacao).toBe('parcelado');
    expect(result.alertas).toContain('Pagar à vista deixa no saldo menos que um mês de despesas.');
  });

  it('com reserva comprometida e parcela pesada demais, recomenda à vista se o saldo cobre', () => {
    const result = simular({ ...baseInput, valor: 4500, parcelas: 2, taxaJuros: 0, receitaMensal: 6000 });
    expect(result.recomendacao).toBe('a_vista');
  });

  it('meses para recuperar não se aplica ao parcelado', () => {
    const result = simular(baseInput);
    expect(result.aVista.mesesParaRecuperar).toBe(1);
    expect(result.parcelado.mesesParaRecuperar).toBeNull();
  });

  it('handles zero disponivel for mesesParaRecuperar', () => {
    const result = simular({ ...baseInput, receitaMensal: 5000, despesaMensal: 5000 });
    expect(result.aVista.mesesParaRecuperar).toBe(Infinity);
  });
});
