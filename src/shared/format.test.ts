import { formatCompactCurrency, formatPercent, formatSignedPercent, pluralize } from './format';

describe('format (UX-W-27)', () => {
  it('pluraliza com o número na frente', () => {
    expect(pluralize(0, 'item', 'itens')).toBe('0 itens');
    expect(pluralize(1, 'item', 'itens')).toBe('1 item');
    expect(pluralize(3, 'categoria estourou', 'categorias estouraram')).toBe('3 categorias estouraram');
  });

  it('percentual no formato pt-BR', () => {
    expect(formatPercent(157)).toBe('157,0%');
    expect(formatPercent(12.345, 2)).toBe('12,35%');
    expect(formatPercent(null)).toBe('—');
  });

  it('percentual com sinal', () => {
    expect(formatSignedPercent(0)).toBe('0,00%');
    expect(formatSignedPercent(1.5)).toBe('+1,50%');
    expect(formatSignedPercent(-2)).toBe('-2,00%');
  });
});

describe('formatCompactCurrency (UX-W-10)', () => {
  it('não arredonda valores abaixo de mil para "R$0k"', () => {
    expect(formatCompactCurrency(850)).toBe('R$ 850');
    expect(formatCompactCurrency(0)).toBe('R$ 0');
  });

  it('usa a notação compacta pt-BR acima de mil', () => {
    expect(formatCompactCurrency(12500)).toBe('R$ 12,5 mil');
    expect(formatCompactCurrency(-2000000)).toMatch(/^-R\$ 2 mi$/);
  });
});

describe('formatForeignCurrency (UX-W-28)', () => {
  it('formata na moeda de origem, não em R$', async () => {
    const { formatForeignCurrency } = await import('./format');
    expect(formatForeignCurrency(12.5, 'USD')).toMatch(/US\$\s?12,50/);
    expect(formatForeignCurrency(10, 'EUR')).toMatch(/€\s?10,00/);
  });

  it('código desconhecido mostra o número com o código', async () => {
    const { formatForeignCurrency } = await import('./format');
    expect(formatForeignCurrency(3, 'XYZ1')).toBe('3,00 XYZ1');
  });
});

describe('formatDateTimeBrasilia (UX-W-28)', () => {
  it('mostra no fuso de Brasília e indica o fuso', async () => {
    const { formatDateTimeBrasilia } = await import('./format');
    expect(formatDateTimeBrasilia('2026-12-09T12:00:00Z')).toBe('09/12/2026, 09:00 (horário de Brasília)');
    expect(formatDateTimeBrasilia(null)).toBe('—');
  });
});
