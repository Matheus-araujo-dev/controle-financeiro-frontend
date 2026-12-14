import { useCallback, useEffect, useState } from 'react';
import { formatCurrencyBRL, formatCurrencyEditable, parseEditableCurrencyInput, roundCurrency } from './currency';
import { handleDecimalPaste, keepOnlyDecimalCharacters, preventScientificNotation } from './number-input';

type CurrencyInputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value?: number | null;
  onChange?: (value: number | null) => void;
  /**
   * `change` (padrão): avisa a cada digitação. `blur`: só ao sair do campo — para valores que
   * disparam redistribuição (divisão entre pagadores), evitando recalcular a cada tecla.
   */
  commitOn?: 'change' | 'blur';
  /** Aceita valor negativo (ex.: saldo inicial de conta no cheque especial). Padrão: não. */
  allowNegative?: boolean;
  ref?: React.Ref<HTMLInputElement>;
};

function formatDisplayValue(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '';
  }

  return formatCurrencyBRL(value);
}

/** O valor guardado é sempre o exibido: 2 casas (R2-FE-47). "10,999" vale 11,00, não 10,999. */
function parseValue(text: string, allowNegative: boolean) {
  const parsed = parseEditableCurrencyInput(allowNegative ? text : text.replace(/-/g, ''));
  if (parsed === null) return null;
  const rounded = roundCurrency(Math.abs(parsed));
  return parsed < 0 && rounded !== 0 ? -rounded : rounded;
}

function sanitize(text: string, allowNegative: boolean) {
  const digits = keepOnlyDecimalCharacters(text);
  return allowNegative && text.trimStart().startsWith('-') ? `-${digits}` : digits;
}

export function CurrencyInput({ value, onChange, onBlur, onFocus, commitOn = 'change', allowNegative = false, ...props }: CurrencyInputProps) {
  const [isFocused, setIsFocused] = useState(false);
  const [displayValue, setDisplayValue] = useState(() => formatDisplayValue(value));

  useEffect(() => {
    if (!isFocused) {
      setDisplayValue(formatDisplayValue(value));
    }
  }, [isFocused, value]);

  const handleFocus = useCallback(
    (event: React.FocusEvent<HTMLInputElement>) => {
      setIsFocused(true);
      setDisplayValue(value ? formatCurrencyEditable(value) : '');
      onFocus?.(event);
    },
    [value, onFocus]
  );

  const handleChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const nextDisplayValue = sanitize(event.target.value, allowNegative);
      setDisplayValue(nextDisplayValue);
      if (commitOn === 'change') onChange?.(parseValue(nextDisplayValue, allowNegative));
    },
    [allowNegative, commitOn, onChange]
  );

  const handleBlur = useCallback(
    (event: React.FocusEvent<HTMLInputElement>) => {
      const parsedValue = parseValue(displayValue, allowNegative);
      setIsFocused(false);
      setDisplayValue(formatDisplayValue(parsedValue));
      onChange?.(parsedValue);
      onBlur?.(event);
    },
    [allowNegative, displayValue, onChange, onBlur]
  );

  return (
    <input
      {...props}
      inputMode="decimal"
      onKeyDown={(event) => {
        // O sinal só é aceito no começo e quando o campo permite negativo.
        if (allowNegative && event.key === '-' && event.currentTarget.selectionStart === 0 && !displayValue.includes('-')) return;
        preventScientificNotation(event);
      }}
      onPaste={(event) => {
        if (allowNegative && /^-?[\d,.]+$/.test(event.clipboardData.getData('text').trim())) return;
        handleDecimalPaste(event);
      }}
      value={displayValue}
      onFocus={handleFocus}
      onChange={handleChange}
      onBlur={handleBlur}
    />
  );
}
