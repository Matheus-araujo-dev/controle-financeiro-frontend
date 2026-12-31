// Paleta oficial: preto, branco, cinza, amarelo e dourado.
const PRESET_COLORS = [
  { value: '#e8b923', label: 'Dourado' },
  { value: '#f5dc8c', label: 'Dourado claro' },
  { value: '#b8860b', label: 'Ouro velho' },
  { value: '#856400', label: 'Dourado escuro' },
  { value: '#ffd966', label: 'Amarelo' },
  { value: '#fff0b8', label: 'Creme' },
  { value: '#5c4700', label: 'Bronze' },
  { value: '#f5f5f5', label: 'Branco' },
  { value: '#c4c4c4', label: 'Cinza claro' },
  { value: '#8c8c8c', label: 'Cinza' },
  { value: '#5f5f5f', label: 'Cinza escuro' },
  { value: '#3a3a3a', label: 'Grafite' },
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
