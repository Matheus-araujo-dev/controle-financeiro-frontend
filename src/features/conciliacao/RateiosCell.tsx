import { ComboBox, type ComboBoxOption } from '../../components/forms/ComboBox';
import { formInlineFieldClass } from '../../components/forms/FormPrimitives';
import { CurrencyInput } from '../../shared/CurrencyInput';
import { formatCurrencyBRL } from '../../shared/currency';
import { centavos, type RascunhoLancamento } from './conciliacao-fatura-form';

/**
 * Conta gerencial do lançamento e, quando dividido, o valor de cada parte. Com uma conta só o valor é o
 * total do item e não aparece (não há o que editar); ao dividir, cada parte ganha a própria linha de valor
 * abaixo da conta, com a mesma altura e aparência dos demais campos — cabe na largura do celular.
 */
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
  const dividido = value.length > 1;
  const soma = value.reduce((s, r) => s + centavos(r.valor), 0) / 100;
  const fecha = centavos(soma) === centavos(total);
  const atualizar = (index: number, patch: Partial<RascunhoLancamento['rateios'][number]>) =>
    onChange(value.map((x, i) => (i === index ? { ...x, ...patch } : x)));

  return (
    <div className="min-w-0 space-y-2">
      {value.map((r, index) => (
        <div key={index} className={dividido ? 'space-y-2 rounded-xl border border-on-surface/8 p-2' : undefined}>
          <ComboBox
            compact
            aria-label={`Categoria do rateio ${index + 1}`}
            disabled={disabled}
            options={options}
            value={r.contaGerencialId}
            onChange={(id) => atualizar(index, { contaGerencialId: id })}
            onAddNew={onAddContaGerencial}
            addNewLabel="Nova conta gerencial"
          />
          {dividido && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-on-surface-variant">Valor</span>
              <CurrencyInput
                className={`${formInlineFieldClass} flex-1 text-right tabular-nums`}
                aria-label={`Valor do rateio ${index + 1}`}
                disabled={disabled}
                value={r.valor}
                allowNegative={total < 0}
                onChange={(v) => atualizar(index, { valor: v ?? 0 })}
              />
              {!disabled && (
                <button
                  type="button"
                  aria-label={`Remover rateio ${index + 1}`}
                  onClick={() => onChange(value.filter((_, i) => i !== index))}
                  className="flex h-control w-11 shrink-0 items-center justify-center rounded-xl text-on-surface-variant ring-1 ring-on-surface/5 transition-colors hover:bg-error/10 hover:text-error"
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-lg">delete</span>
                </button>
              )}
            </div>
          )}
        </div>
      ))}
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 text-xs text-on-surface-variant">
        {dividido ? (
          <span className={fecha ? '' : 'font-semibold text-warning'}>
            Soma {formatCurrencyBRL(soma)} de {formatCurrencyBRL(total)}
          </span>
        ) : (
          <span>Total: {formatCurrencyBRL(total)}</span>
        )}
        {!disabled && (
          <button
            type="button"
            onClick={() => onChange([...value, { contaGerencialId: '', valor: 0 }])}
            className="flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-primary hover:bg-primary/10"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-base">add</span>
            Dividir em outra conta
          </button>
        )}
      </div>
    </div>
  );
}
