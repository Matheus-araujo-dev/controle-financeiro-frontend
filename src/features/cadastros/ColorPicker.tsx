const PRESET_COLORS = [
  { value: '#2bf58e', label: 'Esmeralda' },
  { value: '#22c55e', label: 'Verde' },
  { value: '#84cc16', label: 'Lima' },
  { value: '#eab308', label: 'Âmbar' },
  { value: '#f97316', label: 'Laranja' },
  { value: '#ef4444', label: 'Vermelho' },
  { value: '#ec4899', label: 'Rosa' },
  { value: '#8b5cf6', label: 'Roxo' },
  { value: '#3b82f6', label: 'Azul' },
  { value: '#06b6d4', label: 'Ciano' },
  { value: '#78716c', label: 'Pedra' },
  { value: '#6b7280', label: 'Cinza' },
];

type ColorPickerProps = {
  value: string | null | undefined;
  onChange: (value: string) => void;
};

/** Cores pré-definidas como botões alternáveis (UX-W-27): rótulo acessível, estado e opção "Sem cor". */
export function ColorPicker({ value, onChange }: ColorPickerProps) {
  return (
    <div role="group" aria-label="Cor" className="flex flex-wrap gap-2">
      {PRESET_COLORS.map((color) => {
        const selected = value === color.value;
        return (
          <button
            key={color.value}
            type="button"
            title={color.label}
            aria-label={color.label}
            aria-pressed={selected}
            onClick={() => onChange(selected ? '' : color.value)}
            className="grid h-11 w-11 place-items-center rounded-full"
          >
            <span
              aria-hidden="true"
              className={[
                'h-8 w-8 rounded-full border-2 transition-transform',
                selected ? 'scale-110 border-on-surface ring-2 ring-surface' : 'border-transparent hover:scale-105',
              ].join(' ')}
              style={{ backgroundColor: color.value }}
            />
          </button>
        );
      })}
      {value ? (
        <button
          type="button"
          onClick={() => onChange('')}
          className="tap-44 rounded-full px-3 text-sm font-medium text-on-surface-variant hover:text-on-surface"
        >
          Sem cor
        </button>
      ) : null}
    </div>
  );
}
