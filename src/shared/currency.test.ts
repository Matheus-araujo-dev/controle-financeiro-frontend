import {
  redistributeCurrency,
  roundCurrency,
  splitCurrencyEvenly,
  sumCurrency,
  toCentavos,
  formatCurrencyBRL,
  formatCurrencyEditable,
  formatCurrencyInput,
  parseCurrencyInput,
  parseCurrencyInputNumber,
  parseEditableCurrencyInput,
} from './currency';

describe('formatCurrencyBRL', () => {
  it('formats values as BRL without whitespace between symbol and amount', () => {
    expect(formatCurrencyBRL(1000)).toBe('R$1.000,00');
    expect(formatCurrencyBRL(95.5)).toBe('R$95,50');
  });

  it('formats zero correctly', () => {
    expect(formatCurrencyBRL(0)).toContain('0,00');
  });

  it('returns "-" for null', () => {
    expect(formatCurrencyBRL(null)).toBe('-');
  });

  it('returns "-" for undefined', () => {
    expect(formatCurrencyBRL(undefined)).toBe('-');
  });

  it('returns "-" for NaN', () => {
    expect(formatCurrencyBRL(NaN)).toBe('-');
  });
});

describe('parseCurrencyInput', () => {
  it('parses formatted BRL values back to numbers', () => {
    expect(parseCurrencyInput('R$1.000,00')).toBe(1000);
    expect(parseCurrencyInput('1.250,35')).toBe(1250.35);
  });

  it('returns null for empty / null / undefined', () => {
    expect(parseCurrencyInput('')).toBeNull();
    expect(parseCurrencyInput(null)).toBeNull();
    expect(parseCurrencyInput(undefined)).toBeNull();
  });

  it('returns null for NaN number', () => {
    expect(parseCurrencyInput(NaN)).toBeNull();
  });

  it('returns the number as-is when already a number', () => {
    expect(parseCurrencyInput(123.45)).toBe(123.45);
  });

  it('returns null for non-numeric string', () => {
    expect(parseCurrencyInput('abc')).toBeNull();
  });

  it('handles negative values in string', () => {
    expect(parseCurrencyInput('-50')).toBe(-50);
  });
});

describe('parseEditableCurrencyInput', () => {
  it('formats and parses editable currency values without thousands grouping', () => {
    expect(parseEditableCurrencyInput('3459')).toBe(3459);
    expect(parseEditableCurrencyInput('3.459,75')).toBe(3459.75);
  });

  it('returns null for null / undefined / empty', () => {
    expect(parseEditableCurrencyInput(null)).toBeNull();
    expect(parseEditableCurrencyInput(undefined)).toBeNull();
    expect(parseEditableCurrencyInput('')).toBeNull();
  });

  it('returns null for NaN', () => {
    expect(parseEditableCurrencyInput(NaN)).toBeNull();
  });

  it('returns number as-is', () => {
    expect(parseEditableCurrencyInput(42.5)).toBe(42.5);
  });

  it('parses dot-decimal format', () => {
    expect(parseEditableCurrencyInput('1234.56')).toBe(1234.56);
  });

  it('sem vírgula, trata pontos em grupos de 3 dígitos como milhar (BUG-38)', () => {
    expect(parseEditableCurrencyInput('1.500')).toBe(1500);
    expect(parseEditableCurrencyInput('1.234.567')).toBe(1234567);
    expect(parseEditableCurrencyInput('R$ 12.000')).toBe(12000);
  });

  it('sem vírgula, mantém ponto como decimal quando não é agrupamento de milhar', () => {
    expect(parseEditableCurrencyInput('12.5')).toBe(12.5);
    expect(parseEditableCurrencyInput('10.50')).toBe(10.5);
    expect(parseEditableCurrencyInput('1234.567')).toBe(1234.567);
  });

  it('com vírgula, ponto é sempre milhar', () => {
    expect(parseEditableCurrencyInput('1.500,00')).toBe(1500);
    expect(parseEditableCurrencyInput('1.234.567,89')).toBe(1234567.89);
  });

  it('formato com mais de um separador decimal é inválido', () => {
    expect(parseEditableCurrencyInput('1,5,0')).toBeNull();
    expect(parseEditableCurrencyInput('12.34.5')).toBeNull();
  });

  it('returns null for invalid string', () => {
    expect(parseEditableCurrencyInput('abc')).toBeNull();
  });
});

describe('formatCurrencyEditable', () => {
  it('formats integer values without decimal part', () => {
    expect(formatCurrencyEditable(1000)).toBe('1000');
  });

  it('formats decimal values using comma separator', () => {
    expect(formatCurrencyEditable(95.5)).toBe('95,50');
  });

  it('returns empty for null / undefined', () => {
    expect(formatCurrencyEditable(null)).toBe('');
    expect(formatCurrencyEditable(undefined)).toBe('');
  });

  it('parses a formatted string before formatting', () => {
    expect(formatCurrencyEditable('1.234,56')).toBe('1234,56');
  });

  it('returns empty for invalid string', () => {
    expect(formatCurrencyEditable('abc')).toBe('');
  });
});

describe('formatCurrencyInput', () => {
  it('returns empty for null / undefined / empty', () => {
    expect(formatCurrencyInput(null)).toBe('');
    expect(formatCurrencyInput(undefined)).toBe('');
    expect(formatCurrencyInput('')).toBe('');
  });

  it('formats a number directly', () => {
    const result = formatCurrencyInput(100);
    expect(result).toContain('100,00');
  });

  it('parses and formats a string', () => {
    const result = formatCurrencyInput('1.234,56');
    expect(result).toContain('1.234,56');
  });

  it('returns empty for invalid string', () => {
    expect(formatCurrencyInput('abc')).toBe('');
  });
});

describe('parseCurrencyInputNumber', () => {
  it('returns the numeric value for a valid string', () => {
    expect(parseCurrencyInputNumber('100')).toBe(100);
  });

  it('returns NaN for invalid / null / undefined', () => {
    expect(parseCurrencyInputNumber('abc')).toBeNaN();
    expect(parseCurrencyInputNumber(null)).toBeNaN();
    expect(parseCurrencyInputNumber(undefined)).toBeNaN();
  });
});

describe('helpers de centavos (BUG-13, BUG-14, BUG-40)', () => {
  it('roundCurrency e toCentavos corrigem float', () => {
    expect(roundCurrency(16.67 * 6)).toBe(100.02);
    expect(roundCurrency(1.005)).toBe(1.01);
    expect(toCentavos(0.1 + 0.2)).toBe(30);
  });

  it('splitCurrencyEvenly fecha exatamente com o resto na última parte', () => {
    expect(splitCurrencyEvenly(100, 3)).toEqual([33.33, 33.33, 33.34]);
    expect(splitCurrencyEvenly(10, 4)).toEqual([2.5, 2.5, 2.5, 2.5]);
    expect(splitCurrencyEvenly(0.05, 2)).toEqual([0.02, 0.03]);
    expect(splitCurrencyEvenly(100, 0)).toEqual([]);
    expect(sumCurrency(splitCurrencyEvenly(1234.57, 7))).toBe(1234.57);
  });

  it('redistributeCurrency fixa uma parte e divide o resto entre as demais', () => {
    expect(redistributeCurrency(100, 3, 0, 33.33)).toEqual([33.33, 33.33, 33.34]);
    expect(redistributeCurrency(100, 3, 1, 50)).toEqual([25, 50, 25]);
    expect(redistributeCurrency(100, 2, 0, 150)).toEqual([150, 0]);
    expect(sumCurrency(redistributeCurrency(99.99, 4, 2, 10.01))).toBe(99.99);
  });

  describe('redistributeCurrency com partes travadas (R2-FE-45)', () => {
    it('mantém o valor já editado e distribui o resto só entre os não editados', () => {
      // 100 entre 3: o primeiro foi fixado em 50; ao editar o segundo para 30, o terceiro recebe 20.
      const primeiro = redistributeCurrency(100, 3, 0, 50, { current: [33.33, 33.33, 33.34], locked: new Set() });
      expect(primeiro).toEqual([50, 25, 25]);
      const segundo = redistributeCurrency(100, 3, 1, 30, { current: primeiro, locked: new Set([0]) });
      expect(segundo).toEqual([50, 30, 20]);
    });

    it('com todos travados não redistribui: a diferença fica para a tela mostrar', () => {
      expect(redistributeCurrency(100, 3, 2, 10, { current: [50, 30, 20], locked: new Set([0, 1]) })).toEqual([50, 30, 10]);
    });

    it('nunca distribui valor negativo quando os travados excedem o total', () => {
      expect(redistributeCurrency(100, 3, 1, 80, { current: [50, 25, 25], locked: new Set([0]) })).toEqual([50, 80, 0]);
    });
  });
});
