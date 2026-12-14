import { resolveRowActions, type FinancialRecord } from './account-row-actions';

const base: FinancialRecord = { id: '1', statusCodigo: 'PENDENTE', valorLiquido: 100 };

describe('resolveRowActions', () => {
  it('conta comum em aberto pode ser liquidada', () => {
    expect(resolveRowActions(base, true)).toMatchObject({ canLiquidate: true, paidByInvoice: false, canEstornar: false });
    expect(resolveRowActions({ ...base, statusCodigo: 'VENCIDA' }, true).canLiquidate).toBe(true);
    expect(resolveRowActions({ ...base, statusCodigo: 'PARCIAL' }, true)).toMatchObject({ canLiquidate: true, canEstornar: true, isParcial: true });
  });

  it('compra no cartão não é liquidada direto e aponta para a fatura dela', () => {
    const compra = { ...base, cartaoId: 'c1', faturaCartaoId: 'f9', ehContaDaFatura: false };
    expect(resolveRowActions(compra, true)).toMatchObject({ canLiquidate: false, paidByInvoice: true, faturaPath: '/faturas/f9' });
    expect(resolveRowActions({ ...compra, statusCodigo: 'EM_FATURA' }, true)).toMatchObject({ canLiquidate: false, paidByInvoice: true });
    expect(resolveRowActions({ ...compra, faturaCartaoId: null }, true).faturaPath).toBe('/faturas');
  });

  it('conta consolidada da fatura volta a ter a ação de pagar', () => {
    const fatura = { ...base, cartaoId: null, faturaCartaoId: 'f9', ehContaDaFatura: true };
    expect(resolveRowActions(fatura, true)).toMatchObject({ canLiquidate: true, paidByInvoice: false });
  });

  it('a forma de pagamento não decide mais nada: sem cartaoId a conta é liquidável', () => {
    expect(resolveRowActions({ ...base, formaPagamentoId: 'forma-de-cartao', cartaoId: null }, true).canLiquidate).toBe(true);
  });

  it('contas a receber nunca apontam para fatura', () => {
    expect(resolveRowActions({ ...base, cartaoId: 'c1' }, false)).toMatchObject({ canLiquidate: true, paidByInvoice: false });
  });

  it('liquidada, cancelada, em fatura e futura não são liquidáveis', () => {
    expect(resolveRowActions({ ...base, statusCodigo: 'LIQUIDADA' }, true)).toMatchObject({ canLiquidate: false, canEstornar: true, isLiquidated: true });
    expect(resolveRowActions({ ...base, statusCodigo: 'CANCELADA', cartaoId: 'c1' }, true)).toMatchObject({ canLiquidate: false, paidByInvoice: false });
    expect(resolveRowActions({ ...base, statusCodigo: 'EM_FATURA' }, true).canLiquidate).toBe(false);
    expect(resolveRowActions({ ...base, statusCodigo: 'FUTURO' }, true).canLiquidate).toBe(false);
  });
});
