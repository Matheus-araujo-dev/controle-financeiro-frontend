import { isCartaoTipo } from './forma-pagamento';

describe('isCartaoTipo (BUG-26)', () => {
  it('crédito e débito são cartão; demais tipos não', () => {
    expect(isCartaoTipo('Credito')).toBe(true);
    expect(isCartaoTipo('Debito')).toBe(true);
    for (const tipo of ['Pix', 'Dinheiro', 'Boleto', 'Transferencia', 'Outro'] as const) {
      expect(isCartaoTipo(tipo)).toBe(false);
    }
  });
});
