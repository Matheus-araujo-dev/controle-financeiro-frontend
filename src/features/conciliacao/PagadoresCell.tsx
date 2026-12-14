import { ComboBox, type ComboBoxOption } from '../../components/forms/ComboBox';
import { CurrencyInput } from '../../shared/CurrencyInput';
import { formatCurrencyBRL } from '../../shared/currency';

type Props = {
  pagadorId: string;
  adicionaisIds: string[];
  valores: number[];
  total: number;
  options: ComboBoxOption[];
  disabled: boolean;
  onChange: (patch: { pagadorId?: string; pagadoresAdicionaisIds?: string[]; pagadoresValores?: number[] }) => void;
  onAddNew?: () => void;
};

export function PagadoresCell({ pagadorId, adicionaisIds, valores, total, options, disabled, onChange, onAddNew }: Props) {
  const allIds = [pagadorId, ...adicionaisIds].filter(Boolean);
  const count = allIds.length;
  const available = options.filter(o => !allIds.includes(o.value));

  function getValor(i: number): number {
    if (valores.length === count) return valores[i];
    return count > 0 ? Math.round((total / count) * 100) / 100 : 0;
  }

  function handleAdd(id: string) {
    if (!id) return;
    if (!pagadorId) {
      onChange({ pagadorId: id, pagadoresValores: [] });
    } else {
      onChange({ pagadoresAdicionaisIds: [...adicionaisIds, id], pagadoresValores: [] });
    }
  }

  function handleRemove(id: string) {
    if (id === pagadorId) {
      const [next, ...rest] = adicionaisIds;
      onChange({ pagadorId: next ?? '', pagadoresAdicionaisIds: rest, pagadoresValores: [] });
    } else {
      onChange({ pagadoresAdicionaisIds: adicionaisIds.filter(x => x !== id), pagadoresValores: [] });
    }
  }

  function handleValorChange(index: number, newVal: number) {
    const remainder = Math.max(0, total - newVal);
    const others = allIds.length - 1;
    const perOther = others > 0 ? Math.round((remainder / others) * 100) / 100 : 0;
    const novos = allIds.map((_, i) => i === index ? newVal : perOther);
    onChange({ pagadoresValores: novos });
  }

  return (
    <div className="min-w-0 space-y-2">
      {!disabled && (
        <ComboBox compact aria-label="Adicionar pagador" value="" options={available}
          placeholder="Adicionar..." disabled={disabled} onChange={handleAdd} onAddNew={onAddNew} addNewLabel="Novo pagador" />
      )}
      {allIds.map((id, i) => {
        const label = options.find(o => o.value === id)?.label ?? id;
        return (
          <div key={id} className="flex min-h-11 items-center gap-2 rounded-xl bg-surface-container px-3 py-1 ring-1 ring-on-surface/5">
            <span aria-hidden="true" className="material-symbols-outlined text-base text-on-surface-variant">person</span>
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{label}</span>
            {count > 1 && (
              <CurrencyInput aria-label={`Valor de ${typeof label === 'string' ? label : 'pagador'}`} commitOn="blur"
                className="h-9 w-28 shrink-0 rounded-lg bg-surface-container-high px-2 text-right text-xs font-medium tabular-nums text-on-surface outline-none ring-1 ring-on-surface/10 focus:ring-2 focus:ring-primary/40 disabled:opacity-60"
                value={getValor(i)} disabled={disabled} onChange={v => handleValorChange(i, v ?? 0)} />
            )}
            {!disabled && count > 0 && (
              <button type="button" aria-label={`Remover ${label}`} onClick={() => handleRemove(id)}
                className="-mr-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-on-surface-variant hover:bg-error/10 hover:text-error">
                <span aria-hidden="true" className="material-symbols-outlined text-lg">close</span>
              </button>
            )}
          </div>
        );
      })}
      {count > 1 && (
        <p className="text-[11px] text-on-surface-variant">
          Total: {formatCurrencyBRL(allIds.reduce((s, _, i) => s + getValor(i), 0))}
          {Math.abs(allIds.reduce((s, _, i) => s + getValor(i), 0) - total) < 0.02 ? ' ✓' : ` (esperado: ${formatCurrencyBRL(total)})`}
        </p>
      )}
    </div>
  );
}
