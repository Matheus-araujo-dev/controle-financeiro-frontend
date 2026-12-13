import { enumLabel, NATUREZA_MOVIMENTACAO_LABELS, TIPO_FORMA_PAGAMENTO_LABELS, TIPO_PESSOA_LABELS } from './enum-labels';

describe('rótulos de enums da API (UX-W-27)', () => {
  it('traduz valores crus com acento', () => {
    expect(enumLabel(TIPO_PESSOA_LABELS, 'Fisica')).toBe('Física');
    expect(enumLabel(TIPO_FORMA_PAGAMENTO_LABELS, 'Transferencia')).toBe('Transferência');
    expect(enumLabel(TIPO_FORMA_PAGAMENTO_LABELS, 'Debito')).toBe('Débito');
    expect(enumLabel(NATUREZA_MOVIMENTACAO_LABELS, 'Economica')).toBe('Econômica');
  });

  it('valor desconhecido aparece como veio; vazio vira traço', () => {
    expect(enumLabel(TIPO_PESSOA_LABELS, 'Nova')).toBe('Nova');
    expect(enumLabel(TIPO_PESSOA_LABELS, null)).toBe('—');
  });
});
