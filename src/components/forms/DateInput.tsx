import { createPortal } from 'react-dom';
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { usePopoverPosition } from '../../hooks/usePopoverPosition';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { formatDateBR, formatMonthYearBR, toMonthInputValue, todayIso } from '../../shared/date';

export type DateInputMode = 'date' | 'month';

export type DateInputProps = {
  value?: string;
  onChange?: (value: string) => void;
  disabled?: boolean;
  mode?: DateInputMode;
  placeholder?: string;
  className?: string;
  /** Rótulo acessível. Prefira `aria-label` (mesma convenção do ComboBox); `ariaLabel` segue aceito. */
  'aria-label'?: string;
  /** @deprecated use `aria-label`. */
  ariaLabel?: string;
  /** `id`/`name` do campo de texto, para associar `<label htmlFor>` e formulários nativos (CC-03). */
  id?: string;
  name?: string;
  onBlur?: () => void;
  /** Reduz a altura para h-control (44 px, filtros) em vez de min-h-control-lg (52 px, formulários). */
  compact?: boolean;
  /** Limites (yyyy-mm-dd) do modo `date`: dias fora ficam desabilitados no calendário e no seletor nativo. */
  min?: string;
  max?: string;
  /** Avisado quando uma data digitada é recusada por estar fora de `min`/`max` (para a tela explicar). */
  onOutOfRange?: (iso: string) => void;
};

const monthLabels = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const weekdayLabels = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

function parseIsoDate(value?: string) {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || !month || !day) return null;

  const date = new Date(year, month - 1, day);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

function parseIsoMonth(value?: string) {
  if (!value) return null;

  const normalized = toMonthInputValue(value);
  const match = /^(\d{4})-(\d{2})$/.exec(normalized);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  if (!year || !month) return null;

  return { year, month };
}

function formatDisplayValue(mode: DateInputMode, value?: string) {
  if (!value) return '';
  return mode === 'date' ? formatDateBR(value) : formatMonthYearBR(value);
}

function monthDays(year: number, month: number) {
  const first = new Date(year, month - 1, 1);
  const firstDay = first.getDay();
  const daysInMonth = new Date(year, month, 0).getDate();
  const prevMonthDays = new Date(year, month - 1, 0).getDate();
  const prev = month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
  const next = month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };
  const cells: Array<{ year: number; month: number; day: number; inMonth: boolean }> = [];

  for (let index = firstDay - 1; index >= 0; index -= 1) {
    cells.push({ ...prev, day: prevMonthDays - index, inMonth: false });
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({ year, month, day, inMonth: true });
  }

  const nextDays = 42 - cells.length;
  for (let day = 1; day <= nextDays; day += 1) {
    cells.push({ ...next, day, inMonth: false });
  }

  return cells;
}

function maskDate(raw: string, mode: DateInputMode): string {
  const digits = raw.replace(/\D/g, '');
  if (mode === 'date') {
    // dd/mm/aaaa
    if (digits.length <= 2) return digits;
    if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
    return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4, 8)}`;
  }
  // mm/aaaa
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2, 6)}`;
}

const MIN_YEAR = 1900;

function parseMaskedToIso(masked: string, mode: DateInputMode): string | null {
  if (mode === 'date') {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(masked);
    if (!m) return null;
    const [, dd, mm, yyyy] = m;
    // Ano digitado pela metade ("0026") não é data válida (R2-FE-49).
    if (Number(yyyy) < MIN_YEAR) return null;
    const d = new Date(Number(yyyy), Number(mm) - 1, Number(dd));
    if (Number.isNaN(d.getTime()) || d.getMonth() + 1 !== Number(mm)) return null;
    return `${yyyy}-${mm}-${dd}`;
  }
  const m = /^(\d{2})\/(\d{4})$/.exec(masked);
  if (!m) return null;
  const [, mm, yyyy] = m;
  if (Number(mm) < 1 || Number(mm) > 12 || Number(yyyy) < MIN_YEAR) return null;
  return `${yyyy}-${mm}`;
}

export function DateInput({
  value,
  onChange,
  disabled = false,
  mode = 'date',
  placeholder = mode === 'date' ? 'dd/mm/aaaa' : 'mm/aaaa',
  className = '',
  ariaLabel: legacyAriaLabel,
  'aria-label': ariaLabelProp,
  id,
  name,
  onBlur,
  compact = false,
  min,
  max,
  onOutOfRange
}: DateInputProps) {
  const ariaLabel = ariaLabelProp ?? legacyAriaLabel;
  // PROD-10: em tela de toque, o seletor de data do sistema (roda, teclado numérico) é mais
  // rápido e acessível que o calendário próprio com `inputMode="none"`.
  const nativePicker = useMediaQuery('(pointer: coarse)') && mode === 'date';
  const rootRef = useRef<HTMLDivElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // Evita que o foco programático (após seleção por clique) reabra o calendário
  const suppressNextOpen = useRef(false);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState<string | null>(null);
  const [viewYear, setViewYear] = useState(() => {
    const month = parseIsoMonth(value);
    const date = parseIsoDate(value);
    return month?.year ?? date?.getFullYear() ?? new Date().getFullYear();
  });
  const [viewMonth, setViewMonth] = useState(() => {
    const month = parseIsoMonth(value);
    const date = parseIsoDate(value);
    return month?.month ?? (date?.getMonth() ?? new Date().getMonth()) + 1;
  });

  const selectedDate = useMemo(() => parseIsoDate(value), [value]);
  const selectedMonth = useMemo(() => parseIsoMonth(value), [value]);
  const monthCells = useMemo(() => (mode === 'date' ? monthDays(viewYear, viewMonth) : []), [mode, viewMonth, viewYear]);

  useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !popupRef.current?.contains(target)) {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, []);

  const popupStyle = usePopoverPosition(open && !disabled, rootRef, (rect, viewportWidth, viewportHeight) => {
    const estimatedHeight = mode === 'date' ? 362 : 246;
    const estimatedWidth = Math.max(280, Math.min(rect.width, viewportWidth - 16));
    const gap = 8;
    const showAbove = rect.bottom + estimatedHeight + gap > viewportHeight && rect.top > estimatedHeight + gap;
    const top = showAbove ? rect.top - estimatedHeight - gap : rect.bottom + gap;
    const left = Math.min(Math.max(8, rect.left), Math.max(8, viewportWidth - estimatedWidth - 8));
    return { position: 'fixed', top, left, width: estimatedWidth };
  });

  useEffect(() => {
    if (!open) return;

    const current =
      mode === 'date'
        ? selectedDate
        : selectedMonth
          ? new Date(selectedMonth.year, selectedMonth.month - 1, 1)
          : null;

    if (current) {
      setViewYear(current.getFullYear());
      setViewMonth(current.getMonth() + 1);
    }
  }, [mode, open, selectedDate, selectedMonth]);

  function close() {
    setOpen(false);
  }

  function selectDate(year: number, month: number, day: number) {
    const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    onChange?.(iso);
    close();
    // Restaura foco ao input após remoção do portal do calendário (evita que o foco vá pro body)
    suppressNextOpen.current = true;
    inputRef.current?.focus();
  }

  // Dia que deve receber o foco depois que a grade for redesenhada (navegação por setas).
  const pendingFocusIso = useRef<string | null>(null);
  useEffect(() => {
    const iso = pendingFocusIso.current;
    if (!iso || !open) return;
    pendingFocusIso.current = null;
    popupRef.current?.querySelector<HTMLButtonElement>(`button[data-day="${iso}"]`)?.focus();
  });

  function focusDay(iso: string) {
    const [year, month] = iso.split('-').map(Number);
    pendingFocusIso.current = iso;
    if (year !== viewYear || month !== viewMonth) {
      setViewYear(year);
      setViewMonth(month);
    } else {
      const botao = popupRef.current?.querySelector<HTMLButtonElement>(`button[data-day="${iso}"]`);
      if (botao) {
        pendingFocusIso.current = null;
        botao.focus();
      }
    }
  }

  /** Setas, Home/End e PageUp/PageDown percorrem os dias; Esc devolve o foco ao campo (R2-FE-49). */
  function handleGridKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const origem = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-day]')?.dataset.day;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.nativeEvent.stopImmediatePropagation();
      close();
      suppressNextOpen.current = true;
      inputRef.current?.focus();
      return;
    }
    if (!origem) return;
    const [year, month, day] = origem.split('-').map(Number);
    const alvo = new Date(year, month - 1, day);
    switch (event.key) {
      case 'ArrowLeft': alvo.setDate(day - 1); break;
      case 'ArrowRight': alvo.setDate(day + 1); break;
      case 'ArrowUp': alvo.setDate(day - 7); break;
      case 'ArrowDown': alvo.setDate(day + 7); break;
      case 'Home': alvo.setDate(day - alvo.getDay()); break;
      case 'End': alvo.setDate(day + (6 - alvo.getDay())); break;
      case 'PageUp':
      case 'PageDown': {
        const delta = event.key === 'PageUp' ? -1 : 1;
        const ultimoDia = new Date(year, month - 1 + delta + 1, 0).getDate();
        alvo.setFullYear(year, month - 1 + delta, Math.min(day, ultimoDia));
        break;
      }
      default: return;
    }
    event.preventDefault();
    const iso = `${alvo.getFullYear()}-${String(alvo.getMonth() + 1).padStart(2, '0')}-${String(alvo.getDate()).padStart(2, '0')}`;
    if (alvo.getFullYear() < 1900 || (min && iso < min) || (max && iso > max)) return;
    focusDay(iso);
  }

  function selectMonth(year: number, month: number) {
    const iso = `${year}-${String(month).padStart(2, '0')}`;
    onChange?.(iso);
    close();
    suppressNextOpen.current = true;
    inputRef.current?.focus();
  }

  const hoje = todayIso();
  const popup = open && !disabled ? (
    <div
      ref={popupRef}
      // Sair do calendário com Tab fecha o popup, como já acontece ao sair do campo.
      onBlur={(event) => {
        const next = event.relatedTarget as Node | null;
        if (next && !popupRef.current?.contains(next) && !rootRef.current?.contains(next)) setOpen(false);
      }}
      style={popupStyle}
      className={`z-[9999] overflow-hidden rounded-xl border border-on-surface/10 bg-surface-container-high shadow-2xl ${
        mode === 'month' ? 'min-w-[280px]' : ''
      }`}
    >
      {mode === 'date' ? (
        <div className="p-3">
          <div className="mb-3 flex items-center justify-between gap-2">
            <button
              type="button"
              className="grid h-11 w-11 place-items-center rounded-lg text-on-surface-variant transition-colors hover:bg-primary/15 hover:text-primary"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                const next = new Date(viewYear, viewMonth - 2, 1);
                setViewYear(next.getFullYear());
                setViewMonth(next.getMonth() + 1);
              }}
              aria-label="Mês anterior"
            >
              <span className="material-symbols-outlined text-lg">keyboard_arrow_left</span>
            </button>
            <span className="text-sm font-bold text-on-surface">
              {new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date(viewYear, viewMonth - 1, 1))}
            </span>
            <button
              type="button"
              className="grid h-11 w-11 place-items-center rounded-lg text-on-surface-variant transition-colors hover:bg-primary/15 hover:text-primary"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                const next = new Date(viewYear, viewMonth, 1);
                setViewYear(next.getFullYear());
                setViewMonth(next.getMonth() + 1);
              }}
              aria-label="Próximo mês"
            >
              <span className="material-symbols-outlined text-lg">keyboard_arrow_right</span>
            </button>
          </div>

          <div className="mb-2 grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
            {weekdayLabels.map((label, index) => (
              <span key={`${label}-${index}`}>{label}</span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1" role="group" aria-label="Dias do mês" onKeyDown={handleGridKeyDown}>
            {monthCells.map((cell, index) => {
              const isSelected =
                cell.inMonth &&
                selectedDate &&
                selectedDate.getFullYear() === cell.year &&
                selectedDate.getMonth() + 1 === cell.month &&
                selectedDate.getDate() === cell.day;

              const cellIso = `${cell.year}-${String(cell.month).padStart(2, '0')}-${String(cell.day).padStart(2, '0')}`;
              const outOfRange = (!!min && cellIso < min) || (!!max && cellIso > max);

              return (
                <button
                  key={`${cell.day}-${index}`}
                  type="button"
                  aria-label={cellIso}
                  data-day={cell.inMonth ? cellIso : undefined}
                  aria-current={cellIso === hoje ? 'date' : undefined}
                  disabled={outOfRange}
                  onMouseDown={(e) => e.preventDefault()}
                  className={`h-8 rounded-lg disabled:cursor-not-allowed disabled:opacity-30 text-sm font-semibold transition-colors ${
                    cell.inMonth
                      ? isSelected
                        ? 'bg-primary/20 text-primary'
                        : 'text-on-surface hover:bg-primary/15 hover:text-primary'
                      : 'text-on-surface-variant/70 hover:bg-primary/10 hover:text-primary'
                  }`}
                  onClick={() => selectDate(cell.year, cell.month, cell.day)}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex items-center justify-between">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              className="text-sm font-medium text-primary transition-colors hover:text-primary-container"
              onClick={() => onChange?.('')}
            >
              Limpar
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              className="text-sm font-medium text-primary transition-colors hover:text-primary-container"
              onClick={() => {
                const [year, month, day] = todayIso().split('-').map(Number);
                selectDate(year, month, day);
              }}
            >
              Hoje
            </button>
          </div>
        </div>
      ) : (
        <div className="p-3">
          <div className="mb-3 flex items-center justify-between gap-2">
            <button
              type="button"
              className="grid h-11 w-11 place-items-center rounded-lg text-on-surface-variant transition-colors hover:bg-primary/15 hover:text-primary"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setViewYear((current) => current - 1)}
              aria-label="Ano anterior"
            >
              <span className="material-symbols-outlined text-lg">keyboard_arrow_left</span>
            </button>
            <span className="text-sm font-bold text-on-surface">{viewYear}</span>
            <button
              type="button"
              className="grid h-11 w-11 place-items-center rounded-lg text-on-surface-variant transition-colors hover:bg-primary/15 hover:text-primary"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setViewYear((current) => current + 1)}
              aria-label="Próximo ano"
            >
              <span className="material-symbols-outlined text-lg">keyboard_arrow_right</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {monthLabels.map((label, index) => {
              const monthNumber = index + 1;
              const isSelected = selectedMonth?.year === viewYear && selectedMonth?.month === monthNumber;

              return (
                <button
                  key={label}
                  type="button"
                  aria-label={`${label} ${viewYear}`}
                  onMouseDown={(e) => e.preventDefault()}
                  className={`flex h-11 w-full items-center justify-center rounded-lg px-3 text-sm font-semibold capitalize transition-colors ${
                    isSelected ? 'bg-primary/20 text-primary' : 'text-on-surface hover:bg-primary/15 hover:text-primary'
                  }`}
                  onClick={() => selectMonth(viewYear, monthNumber)}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex items-center justify-between">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              className="text-sm font-medium text-primary transition-colors hover:text-primary-container"
              onClick={() => onChange?.('')}
            >
              Limpar
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              className="text-sm font-medium text-primary transition-colors hover:text-primary-container"
              onClick={() => {
                const [year, month] = todayIso().split('-').map(Number);
                selectMonth(year, month);
              }}
            >
              Este mês
            </button>
          </div>
        </div>
      )}
    </div>
  ) : null;

  // Data digitada fora de min/max não é aceita, como já acontece no calendário (R2-FE-49).
  function typedWithinRange(iso: string | null) {
    if (!iso || mode !== 'date') return iso;
    if ((min && iso < min) || (max && iso > max)) {
      onOutOfRange?.(iso);
      return null;
    }
    return iso;
  }

  function handleTextChange(e: ChangeEvent<HTMLInputElement>) {
    const masked = maskDate(e.target.value, mode);
    setTyped(masked);
    const iso = typedWithinRange(parseMaskedToIso(masked, mode));
    if (iso) {
      onChange?.(iso);
      setTyped(null);
      setOpen(false);
    } else if (masked === '') {
      onChange?.('');
    }
  }

  function handleTextKeyDown(e: ReactKeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault(); // Evita submit do formulário pai ao confirmar data por teclado
      const iso = typedWithinRange(parseMaskedToIso(typed ?? '', mode));
      if (iso) { onChange?.(iso); setTyped(null); setOpen(false); }
    }
    if (e.key === 'ArrowDown' && mode === 'date' && !disabled) {
      // Seta para baixo leva o foco para a grade: dia selecionado, hoje ou o primeiro dia à vista.
      e.preventDefault();
      const prefixo = `${viewYear}-${String(viewMonth).padStart(2, '0')}-`;
      const valor = selectedDate ? value : undefined;
      const inicial = open
        ? [valor, todayIso()].find((iso) => iso?.startsWith(prefixo)) ?? `${prefixo}01`
        : valor || todayIso();
      if (!open) setOpen(true);
      focusDay(inicial);
    }
    if (e.key === 'Escape') {
      if (open) {
        e.preventDefault();
        // Impede que o handler de documento do modal capture este Escape
        e.nativeEvent.stopImmediatePropagation();
      }
      setTyped(null);
      setOpen(false);
    }
  }

  if (nativePicker) {
    return (
      <div className={`${className} relative flex w-full items-stretch overflow-hidden rounded-xl bg-surface-container ring-1 ring-on-surface/5 focus-within:ring-2 focus-within:ring-primary/40 ${compact ? 'h-control' : 'min-h-control-lg'} ${disabled ? 'opacity-60' : ''}`}>
        <input
          type="date"
          placeholder={placeholder}
          id={id}
          name={name}
          min={min}
          max={max}
          disabled={disabled}
          aria-label={ariaLabel}
          value={value ?? ''}
          onChange={(event) => onChange?.(event.target.value)}
          onBlur={onBlur}
          className={`min-w-0 flex-1 bg-transparent px-4 text-base font-medium text-on-surface outline-none disabled:cursor-not-allowed ${value ? '' : 'peer text-transparent focus:text-on-surface'}`}
        />
        {/* O seletor nativo vazio não mostra placeholder (no Android fica em branco). */}
        {!value && placeholder ? (
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-base font-medium text-outline/60 peer-focus:hidden">
            {placeholder}
          </span>
        ) : null}
      </div>
    );
  }

  const inputDisplayValue = typed !== null ? typed : (value ? formatDisplayValue(mode, value) : '');

  return (
    <div ref={rootRef} className="relative w-full">
      <div
        className={`${className} flex w-full items-stretch overflow-hidden rounded-xl bg-surface-container ring-1 ring-on-surface/5 transition-all ${compact ? 'h-control' : 'min-h-control-lg'} ${
          open ? 'ring-2 ring-primary/40' : 'hover:ring-on-surface/10'
        } ${disabled ? 'opacity-60' : ''}`}
      >
        <input
          ref={inputRef}
          type="text"
          inputMode="none"
          id={id}
          name={name}
          disabled={disabled}
          aria-label={ariaLabel}
          placeholder={placeholder}
          value={inputDisplayValue}
          onChange={handleTextChange}
          onKeyDown={handleTextKeyDown}
          // Texto parcial não altera o formulário: ao sair, volta a mostrar o valor real.
          onBlur={(event) => {
            setTyped(null);
            // Ao sair com Tab o calendário fecha; os botões do popup não tiram o foco do campo
            // (preventDefault no mousedown), então clicar neles não passa por aqui (R2-FE-49).
            const next = event.relatedTarget as Node | null;
            if (!next || (!popupRef.current?.contains(next) && !rootRef.current?.contains(next))) setOpen(false);
            onBlur?.();
          }}
          onFocus={() => {
            if (disabled) return;
            if (suppressNextOpen.current) { suppressNextOpen.current = false; return; }
            setOpen(true);
          }}
          className={`min-w-0 flex-1 bg-transparent px-4 font-medium text-on-surface outline-none placeholder:text-outline/50 disabled:cursor-not-allowed ${compact ? 'text-sm' : ''}`}
        />
        <button
          type="button"
          disabled={disabled}
          aria-label={`Abrir calendário${ariaLabel ? ` — ${ariaLabel}` : ''}`}
          aria-expanded={open}
          onClick={() => { if (!disabled) setOpen((c) => !c); }}
          className="flex w-11 shrink-0 items-center justify-center border-l border-on-surface/5 text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-primary disabled:cursor-not-allowed"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-base">
            {mode === 'date' ? 'calendar_month' : 'date_range'}
          </span>
        </button>
      </div>

      {popup ? createPortal(popup, document.body) : null}
    </div>
  );
}
