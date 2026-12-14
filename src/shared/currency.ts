export function formatCurrencyBRL(value: number | null | undefined) {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return '-';
  }

  return value
    .toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL'
    })
    .replace(/\s+/g, '');
}

export function formatCurrencyInput(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === '') {
    return '';
  }

  const parsedValue = typeof value === 'number' ? value : parseCurrencyInput(value);
  return parsedValue === null ? '' : formatCurrencyBRL(parsedValue);
}

export function formatCurrencyEditable(value: string | number | null | undefined) {
  const parsedValue = typeof value === 'number' ? value : parseCurrencyInput(value);

  if (parsedValue === null) {
    return '';
  }

  const fixedValue = parsedValue.toFixed(2);
  const [integerPart, decimalPart] = fixedValue.split('.');
  return decimalPart === '00' ? integerPart : `${integerPart},${decimalPart}`;
}

export function parseCurrencyInput(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  if (typeof value === 'number') {
    return Number.isNaN(value) ? null : value;
  }

  const sanitizedValue = value
    .replace(/[R$\s]/g, '')
    .replace(/\./g, '')
    .replace(',', '.')
    .trim();

  if (sanitizedValue === '') {
    return null;
  }

  const parsedValue = Number(sanitizedValue);
  return Number.isNaN(parsedValue) ? null : parsedValue;
}

const THOUSANDS_ONLY_PATTERN = /^-?\d{1,3}(\.\d{3})+$/;

export function parseEditableCurrencyInput(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  if (typeof value === 'number') {
    return Number.isNaN(value) ? null : value;
  }

  const sanitizedValue = value.replace(/[^\d,.-]/g, '').trim();

  if (sanitizedValue === '') {
    return null;
  }

  // Com vírgula, ela é o separador decimal e pontos são milhar ("1.500,00").
  // Sem vírgula, pontos em grupos exatos de 3 dígitos também são milhar
  // ("1.500", "1.234.567"); caso contrário o ponto é decimal ("12.5", "1234.56").
  let normalizedValue = sanitizedValue;
  if (sanitizedValue.includes(',')) {
    normalizedValue = sanitizedValue.replace(/\./g, '').replace(',', '.');
  } else if (THOUSANDS_ONLY_PATTERN.test(sanitizedValue)) {
    normalizedValue = sanitizedValue.replace(/\./g, '');
  }

  const parsedValue = Number(normalizedValue);
  return Number.isNaN(parsedValue) ? null : parsedValue;
}

export function parseCurrencyInputNumber(value: string | number | null | undefined) {
  return parseCurrencyInput(value) ?? Number.NaN;
}

/** Arredonda para 2 casas (centavos), corrigindo erros de ponto flutuante como 100.02000000000001. */
export function roundCurrency(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Converte reais em centavos inteiros — compare valores monetários sempre em centavos. */
export function toCentavos(value: number) {
  return Math.round(roundCurrency(value) * 100);
}

/** Divide `total` em `count` partes em centavos inteiros; o resto fica na última parte. */
export function splitCurrencyEvenly(total: number, count: number): number[] {
  if (count <= 0) return [];
  const totalCentavos = toCentavos(total);
  const base = Math.trunc(totalCentavos / count);
  const parts = Array.from({ length: count }, () => base);
  parts[count - 1] = totalCentavos - base * (count - 1);
  return parts.map((centavos) => centavos / 100);
}

/**
 * Fixa a parte `changedIndex` em `newValue` e distribui o que sobra de `total` entre as demais
 * (em centavos, resto na última). Nunca distribui valor negativo.
 *
 * Com `locks` (R2-FE-45), as partes já editadas pelo usuário (`locks.locked`) mantêm o valor
 * atual (`locks.current`) e só as ainda não editadas recebem o restante; assim 50/30/20 é
 * possível. Se todas estiverem travadas, nada é redistribuído e a diferença fica visível na tela.
 */
export function redistributeCurrency(
  total: number,
  count: number,
  changedIndex: number,
  newValue: number,
  locks?: { current: readonly number[]; locked: ReadonlySet<number> }
): number[] {
  const fixed = roundCurrency(Math.max(0, newValue));
  if (!locks) {
    const others = splitCurrencyEvenly(Math.max(0, roundCurrency(total - fixed)), count - 1);
    return Array.from({ length: count }, (_, i) => (i === changedIndex ? fixed : others.shift() ?? 0));
  }
  const isLocked = (i: number) => i !== changedIndex && locks.locked.has(i) && locks.current.length === count;
  const lockedSum = sumCurrency(Array.from({ length: count }, (_, i) => (isLocked(i) ? locks.current[i] ?? 0 : 0)));
  const freeCount = Array.from({ length: count }, (_, i) => i).filter((i) => i !== changedIndex && !isLocked(i)).length;
  const free = splitCurrencyEvenly(Math.max(0, roundCurrency(total - fixed - lockedSum)), freeCount);
  return Array.from({ length: count }, (_, i) => {
    if (i === changedIndex) return fixed;
    if (isLocked(i)) return roundCurrency(locks.current[i] ?? 0);
    return free.shift() ?? 0;
  });
}

/** Soma valores monetários em centavos (sem acumular erro de float). */
export function sumCurrency(values: number[]) {
  return values.reduce((sum, value) => sum + toCentavos(value), 0) / 100;
}
