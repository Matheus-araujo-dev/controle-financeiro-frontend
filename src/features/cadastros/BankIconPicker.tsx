type IconOption = { value: string; label: string };

const ICONS: IconOption[] = [
  { value: 'account_balance', label: 'Banco' },
  { value: 'savings', label: 'Poupança' },
  { value: 'wallet', label: 'Carteira' },
  { value: 'credit_card', label: 'Cartão' },
  { value: 'payments', label: 'Pagamento' },
  { value: 'account_balance_wallet', label: 'Conta digital' },
  { value: 'currency_exchange', label: 'Câmbio' },
  { value: 'local_atm', label: 'ATM' },
  { value: 'attach_money', label: 'Dinheiro' },
  { value: 'monetization_on', label: 'Investimento' }
];

type BankIconPickerProps = {
  value: string | null | undefined;
  onChange: (value: string) => void;
};

export function BankIconPicker({ value, onChange }: BankIconPickerProps) {
  return (
    <div role="group" aria-label="Ícone" className="flex flex-wrap gap-2">
      {ICONS.map((icon) => {
        const selected = value === icon.value;
        return (
          <button
            key={icon.value}
            type="button"
            title={icon.label}
            aria-label={icon.label}
            aria-pressed={selected}
            onClick={() => onChange(selected ? '' : icon.value)}
            className={[
              'flex h-11 w-11 items-center justify-center rounded-lg border transition-colors',
              selected
                ? 'border-primary bg-primary/15 text-primary'
                : 'border-on-surface/10 bg-surface-container text-on-surface-variant hover:border-primary/50 hover:text-on-surface'
            ].join(' ')}
          >
            <span
              aria-hidden="true"
              className="material-symbols-outlined text-xl"
              style={{ fontVariationSettings: selected ? "'FILL' 1" : "'FILL' 0" }}
            >
              {icon.value}
            </span>
          </button>
        );
      })}
      {value ? (
        <button
          type="button"
          onClick={() => onChange('')}
          className="tap-44 rounded-lg px-3 text-sm font-medium text-on-surface-variant hover:text-on-surface"
        >
          Sem ícone
        </button>
      ) : null}
    </div>
  );
}
