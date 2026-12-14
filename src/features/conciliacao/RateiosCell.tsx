import { InputNumber } from 'antd';
import { ComboBox, type ComboBoxOption } from '../../components/forms/ComboBox';
import { Button } from '../../components/ui/Button';
import { formatCurrencyBRL } from '../../shared/currency';
import type { RascunhoLancamento } from './conciliacao-fatura-form';

export function RateiosCell({
  value,
  total,
  options,
  disabled,
  onChange,
  onAddContaGerencial
}: {
  value: RascunhoLancamento['rateios'];
  total: number;
  options: ComboBoxOption[];
  disabled: boolean;
  onChange: (value: RascunhoLancamento['rateios']) => void;
  onAddContaGerencial?: () => void;
}) {
  return (
    <div className="min-w-0 space-y-2">
      {value.map((r, index) => (
        <div key={index} className="flex gap-1">
          <div className="min-w-0 flex-1">
            <ComboBox
              compact
              aria-label={`Categoria do rateio ${index + 1}`}
              disabled={disabled}
              options={options}
              value={r.contaGerencialId}
              onChange={(id) => onChange(value.map((x, i) => (i === index ? { ...x, contaGerencialId: id } : x)))}
              onAddNew={onAddContaGerencial}
              addNewLabel="Nova conta gerencial"
            />
          </div>
          <InputNumber
            className="w-24 shrink-0"
            aria-label={`Valor do rateio ${index + 1}`}
            disabled={disabled}
            value={r.valor}
            precision={2}
            decimalSeparator=","
            onChange={(v) => onChange(value.map((x, i) => (i === index ? { ...x, valor: Number(v ?? 0) } : x)))}
          />
          {value.length > 1 && (
            <Button size="sm" variant="ghost" disabled={disabled} onClick={() => onChange(value.filter((_, i) => i !== index))}>
              ×
            </Button>
          )}
        </div>
      ))}
      <div className="flex items-center gap-2 text-xs">
        <span>Total: {formatCurrencyBRL(total)}</span>
        {!disabled && (
          <Button size="sm" variant="ghost" onClick={() => onChange([...value, { contaGerencialId: '', valor: 0 }])}>
            + Rateio
          </Button>
        )}
      </div>
    </div>
  );
}
