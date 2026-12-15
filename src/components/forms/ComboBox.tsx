import { createPortal } from 'react-dom';
import {
  Children,
  isValidElement,
  type ReactElement,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState
} from 'react';
import { usePopoverPosition } from '../../hooks/usePopoverPosition';
import { COMPACT_VIEWPORT_QUERY, useMediaQuery } from '../../hooks/useMediaQuery';
import { useVisualViewport } from '../../hooks/useVisualViewport';
import { normalizeSearchText } from '../../shared/format';

export type ComboBoxOption = {
  label: ReactNode;
  value: string;
  disabled?: boolean;
  /** Text shown in the input after selection; defaults to getTextFromNode(label). */
  displayText?: string;
  /**
   * Complemento curto exibido à direita do valor escolhido, em tom secundário e sem cortar (ex.: o
   * código da conta gerencial). O nome em `displayText` é que ganha reticências quando falta espaço.
   */
  displayHint?: string;
  /** Só aparece quando há texto na busca (ex.: pessoa avulsa) — sem busca fica fora da lista, salvo se selecionada. */
  searchOnly?: boolean;
};

type LegacyOptionProps = {
  value?: string | number | null;
  children?: ReactNode;
  disabled?: boolean;
};

export type ComboBoxProps = {
  'aria-label'?: string;
  id?: string;
  name?: string;
  value?: string | null;
  options?: ComboBoxOption[];
  placeholder?: string;
  disabled?: boolean;
  onChange?: (value: string) => void;
  onBlur?: () => void;
  onAddNew?: () => void;
  addNewLabel?: string;
  children?: ReactNode;
  className?: string;
  /** Reduz a altura para h-control (44 px, filtros) em vez de h-control-lg (52 px, formulários). */
  compact?: boolean;
  /** Limita opções exibidas sem pesquisa ativa; digitando mostra todos os matches. */
  maxVisible?: number;
  /** Campo opcional: botão × e "apagar o texto" voltam para nenhum valor (`onChange('')`) — UX-W-12. */
  clearable?: boolean;
  /**
   * Com texto digitado sem opção de mesmo nome, oferece usar o texto como valor novo (ex.: "Usar
   * 'Padaria' como pessoa avulsa"). O chamador cria/reaproveita o registro e seleciona o id.
   */
  onCreateFromSearch?: (text: string) => void;
  createFromSearchLabel?: (text: string) => string;
};

function getTextFromNode(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }

  if (Array.isArray(node)) {
    return node.map(getTextFromNode).join('');
  }

  if (isValidElement(node)) {
    return getTextFromNode((node as ReactElement<{ children?: ReactNode }>).props.children);
  }

  return '';
}

function readLegacyOptions(children: ReactNode) {
  let placeholder: string | undefined;
  const options: ComboBoxOption[] = [];

  Children.forEach(children, (child) => {
    if (!isValidElement(child)) {
      return;
    }

    const option = child as ReactElement<LegacyOptionProps>;
    const value = option.props.value == null ? '' : String(option.props.value);
    const label = option.props.children;

    if (!value) {
      placeholder = getTextFromNode(label);
      return;
    }

    options.push({
      value,
      label,
      disabled: option.props.disabled
    });
  });

  return { options, placeholder };
}

function findNextEnabled(options: ComboBoxOption[], from: number, step: 1 | -1): number {
  const len = options.length;
  for (let i = 1; i <= len; i++) {
    const idx = ((from + step * i) % len + len) % len;
    if (!options[idx].disabled) return idx;
  }
  return -1;
}

export function ComboBox({
  'aria-label': ariaLabel,
  id,
  name,
  value,
  options,
  placeholder,
  disabled = false,
  onChange,
  onBlur,
  onAddNew,
  addNewLabel = 'Adicionar novo',
  children,
  className,
  compact = false,
  maxVisible,
  clearable = false,
  onCreateFromSearch,
  createFromSearchLabel = (text) => `Usar "${text}"`
}: ComboBoxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  // Só "apagar o texto" (digitado pela pessoa) limpa a seleção; abrir e fechar não.
  const typedRef = useRef(false);
  const listboxId = useId();
  const optionIdPrefix = useId();
  // PROD-10: no celular a lista abre num sheet (sem teclado cobrindo as opções).
  const sheetMode = useMediaQuery(COMPACT_VIEWPORT_QUERY);
  // Com o teclado aberto (Android Chrome não redimensiona o layout), o sheet acompanha a área
  // realmente visível: a busca e os resultados ficam logo acima do teclado, nunca atrás dele.
  const viewportBox = useVisualViewport(open && sheetMode);

  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const parsed = useMemo(() => readLegacyOptions(children), [children]);
  const normalizedOptions = options ?? parsed.options;
  const resolvedPlaceholder = placeholder ?? parsed.placeholder ?? 'Selecione...';
  const selectedOption = normalizedOptions.find((option) => option.value === value);
  const selectedLabel = selectedOption?.displayText ?? getTextFromNode(selectedOption?.label);
  const selectedHint = selectedOption?.displayHint;
  const hasAddNewAction = Boolean(onAddNew);

  const filteredOptions = useMemo(() => {
    const search = normalizeSearchText(query.trim());
    if (!open) return normalizedOptions;
    if (search === '') {
      const visiveis = normalizedOptions.filter((option) => !option.searchOnly || option.value === value);
      return maxVisible ? visiveis.slice(0, maxVisible) : visiveis;
    }
    return normalizedOptions.filter((option) => normalizeSearchText(getTextFromNode(option.label)).includes(search));
  }, [normalizedOptions, open, query, maxVisible, value]);

  const typedText = query.trim();
  const canCreateFromSearch = Boolean(onCreateFromSearch) && open && typedText !== '' && typedText !== selectedLabel &&
    !normalizedOptions.some(
      (option) => normalizeSearchText(option.displayText ?? getTextFromNode(option.label)) === normalizeSearchText(typedText)
    );

  const hiddenCount = open && !query.trim() && maxVisible && normalizedOptions.length > maxVisible
    ? normalizedOptions.length - maxVisible
    : 0;

  // Reset highlight when dropdown closes or query changes
  useEffect(() => {
    setHighlightedIndex(-1);
  }, [open, query]);

  // Auto-scroll highlighted item into view
  useEffect(() => {
    if (highlightedIndex < 0 || !listRef.current) return;
    const el = listRef.current.children[highlightedIndex] as HTMLElement | undefined;
    el?.scrollIntoView?.({ block: 'nearest' });
  }, [highlightedIndex]);

  useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !dropdownRef.current?.contains(target)) {
        closeRef.current();
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, []);

  useEffect(() => {
    if (!open) {
      setQuery(selectedLabel);
    }
  }, [open, selectedLabel]);

  useEffect(() => {
    if (!open || !sheetMode) return undefined;
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.stopImmediatePropagation();
        closeRef.current();
      }
    }
    document.addEventListener('keydown', handleKey, true);
    return () => document.removeEventListener('keydown', handleKey, true);
  }, [open, sheetMode]);

  const optionCount = normalizedOptions.length + (onAddNew ? 1 : 0);
  const dropdownStyle = usePopoverPosition(open && !sheetMode, rootRef, (rect, _width, viewportHeight) => {
    const gap = 6;
    const estimatedHeight = Math.min(optionCount * 44 + 24, 260);
    const showAbove = rect.bottom + estimatedHeight + gap > viewportHeight && rect.top > estimatedHeight + gap;
    return showAbove
      ? { position: 'fixed', bottom: viewportHeight - rect.top + gap, top: 'auto', left: rect.left, width: rect.width, zIndex: 9999 }
      : { position: 'fixed', top: rect.bottom + gap, bottom: 'auto', left: rect.left, width: rect.width, zIndex: 9999 };
  });

  /** Fecha a lista; se a pessoa apagou o texto de um campo opcional, volta para "nenhum". */
  function close() {
    if (clearable && typedRef.current && query.trim() === '' && value) {
      onChange?.('');
      setQuery('');
    } else {
      setQuery(selectedLabel);
    }
    typedRef.current = false;
    setOpen(false);
  }
  const closeRef = useRef(close);
  closeRef.current = close;

  function openList() {
    if (disabled) return;
    typedRef.current = false;
    setOpen(true);
    setQuery('');
  }

  function selectOption(option: ComboBoxOption, fromKeyboard = false) {
    if (option.disabled) {
      return;
    }

    onChange?.(option.value);
    setQuery(option.displayText ?? getTextFromNode(option.label));
    typedRef.current = false;
    setOpen(false);
    // Ao selecionar via teclado, mantém foco no input para o Tab seguinte funcionar
    if (!fromKeyboard) inputRef.current?.blur();
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      if (open) {
        // Impede que o handler de documento do modal (QuickLaunchModal) também capture este Escape
        event.nativeEvent.stopImmediatePropagation();
      }
      close();
      return;
    }

    if (event.key === 'Tab') {
      close();
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) {
        openList();
        return;
      }
      const next = findNextEnabled(filteredOptions, highlightedIndex, 1);
      if (next >= 0) setHighlightedIndex(next);
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) return;
      const prev = findNextEnabled(filteredOptions, highlightedIndex < 0 ? filteredOptions.length : highlightedIndex, -1);
      if (prev >= 0) setHighlightedIndex(prev);
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      if (!open) return;
      const target =
        highlightedIndex >= 0
          ? filteredOptions[highlightedIndex]
          : filteredOptions.find((o) => !o.disabled);
      if (target) selectOption(target, true);
      return;
    }
  }

  const activeDescendant = open && highlightedIndex >= 0 ? `${optionIdPrefix}-${highlightedIndex}` : undefined;

  const optionList = filteredOptions.length === 0 && !onAddNew && !canCreateFromSearch ? (
    <div className="px-4 py-3 text-sm font-medium text-on-surface-variant">Nenhuma opção disponível</div>
  ) : (
    <div
      ref={listRef}
      id={listboxId}
      role="listbox"
      aria-label={ariaLabel}
      className={sheetMode ? 'flex-1 overflow-y-auto overscroll-contain p-2' : 'max-h-60 overflow-auto p-2'}
    >
      {filteredOptions.map((option, index) => {
        const isSelected = option.value === value;
        const isHighlighted = index === highlightedIndex;
        return (
          <div
            key={option.value}
            id={`${optionIdPrefix}-${index}`}
            role="option"
            aria-selected={isSelected}
            aria-disabled={option.disabled || undefined}
            onMouseDown={(event) => event.preventDefault()}
            onMouseEnter={() => setHighlightedIndex(index)}
            onMouseLeave={() => setHighlightedIndex(-1)}
            onClick={() => selectOption(option)}
            className={`flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 text-left text-sm font-bold transition-colors ${
              sheetMode ? 'min-h-12' : 'min-h-9 py-2'
            } ${option.disabled ? 'cursor-not-allowed opacity-50' : ''} ${
              isSelected
                ? 'bg-primary/20 text-primary'
                : isHighlighted
                  ? 'bg-primary/15 text-primary'
                  : 'text-on-surface hover:bg-primary/15 hover:text-primary'
            }`}
          >
            <span className="min-w-0 flex-1">{option.label}</span>
            {isSelected && sheetMode ? (
              <span aria-hidden="true" className="material-symbols-outlined text-lg">check</span>
            ) : null}
          </div>
        );
      })}
    </div>
  );

  const extras = (
    <>
      {hiddenCount > 0 ? (
        <p className="px-4 py-2 text-[11px] text-on-surface-variant/60">
          + {hiddenCount} itens — digite para filtrar
        </p>
      ) : null}
      {canCreateFromSearch ? (
        <button
          type="button"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => { onCreateFromSearch?.(typedText); typedRef.current = false; setOpen(false); }}
          className="flex min-h-11 w-full shrink-0 items-center gap-2 border-t border-on-surface/6 px-4 py-2.5 text-left text-sm font-bold text-primary transition-colors hover:bg-primary/10"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-base">person_add</span>
          {createFromSearchLabel(typedText)}
        </button>
      ) : null}
      {onAddNew ? (
        <button
          type="button"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => { onAddNew(); typedRef.current = false; setOpen(false); }}
          className="flex min-h-11 w-full shrink-0 items-center gap-2 border-t border-on-surface/6 px-4 py-2.5 text-left text-sm font-bold text-primary transition-colors hover:bg-primary/10"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-base">add_circle</span>
          {addNewLabel}
        </button>
      ) : null}
    </>
  );

  const dropdown = open && !disabled && !sheetMode ? createPortal(
    <div
      ref={dropdownRef}
      style={dropdownStyle}
      className="overflow-hidden rounded-xl border border-on-surface/10 bg-surface-container-high shadow-2xl"
    >
      {optionList}
      {extras}
    </div>,
    document.body
  ) : null;

  const sheet = open && !disabled && sheetMode ? createPortal(
    <div
      ref={dropdownRef}
      className="fixed inset-x-0 top-0 z-[9999] h-dvh"
      style={viewportBox ? { top: viewportBox.top, height: viewportBox.height } : undefined}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel ?? resolvedPlaceholder}
    >
      <div aria-hidden="true" className="absolute inset-0 bg-black/60" onClick={close} />
      <div className="absolute inset-x-0 bottom-0 flex max-h-[85%] flex-col rounded-t-3xl border-t border-on-surface/10 bg-surface-container-high pb-safe-2 shadow-2xl">
        <div className="flex shrink-0 items-center gap-2 border-b border-on-surface/6 px-4 py-2">
          <p className="m-0 min-w-0 flex-1 truncate text-sm font-bold text-on-surface">{ariaLabel ?? resolvedPlaceholder}</p>
          <button
            type="button"
            onClick={close}
            aria-label="Fechar lista"
            className="flex h-11 w-11 items-center justify-center rounded-full text-on-surface-variant hover:bg-on-surface/5"
          >
            <span aria-hidden="true" className="material-symbols-outlined">close</span>
          </button>
        </div>
        {normalizedOptions.length > 7 ? (
          <div className="shrink-0 px-4 pt-3">
            <input
              type="search"
              aria-label={`Buscar ${ariaLabel ?? ''}`.trim()}
              placeholder="Buscar…"
              enterKeyHint="search"
              autoComplete="off"
              value={query}
              onChange={(event) => { typedRef.current = true; setQuery(event.target.value); }}
              onKeyDown={handleKeyDown}
              className="h-11 w-full rounded-xl bg-surface-container px-4 text-base text-on-surface outline-none ring-1 ring-on-surface/5 focus:ring-2 focus:ring-primary/40"
            />
          </div>
        ) : null}
        {optionList}
        {extras}
      </div>
    </div>,
    document.body
  ) : null;

  const showClear = clearable && !disabled && Boolean(value);
  // No celular o campo nunca vira busca (é só leitura): o complemento fica sempre visível.
  const showHint = Boolean(selectedHint) && (!open || sheetMode);

  return (
    <div ref={rootRef} className={`relative w-full ${className ?? ''}`}>
      <input type="hidden" name={name} value={value ?? ''} />
      <div
        className={`flex items-stretch overflow-hidden rounded-xl bg-surface-container ring-1 ring-on-surface/5 transition-all ${compact ? 'h-control' : 'h-control-lg'} ${
          open ? 'ring-2 ring-primary/40' : ''
        } ${disabled ? 'opacity-60' : ''}`}
      >
        <input
          ref={inputRef}
          id={id}
          type="text"
          aria-label={ariaLabel}
          role="combobox"
          aria-expanded={open}
          aria-controls={open ? listboxId : undefined}
          aria-activedescendant={activeDescendant}
          aria-autocomplete="list"
          aria-haspopup={sheetMode ? 'dialog' : 'listbox'}
          autoComplete="off"
          disabled={disabled}
          readOnly={sheetMode}
          inputMode={sheetMode ? 'none' : undefined}
          placeholder={resolvedPlaceholder}
          value={open && !sheetMode ? query : selectedLabel}
          title={!open && selectedLabel ? selectedLabel : undefined}
          onFocus={() => { if (!sheetMode) openList(); }}
          onClick={() => { if (sheetMode && !open) openList(); }}
          onBlur={onBlur}
          onChange={(event) => {
            if (disabled) return;
            typedRef.current = true;
            setQuery(event.target.value);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          className={`min-w-0 flex-1 text-ellipsis bg-transparent pl-4 pr-1 text-left font-medium text-on-surface outline-none placeholder:text-outline/50 disabled:cursor-not-allowed ${
            compact ? 'text-sm' : ''
          }`}
        />
        {showHint ? (
          <span className="flex shrink-0 items-center pl-1 text-xs font-medium tabular-nums text-on-surface-variant">{selectedHint}</span>
        ) : null}
        {showClear ? (
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => { onChange?.(''); setQuery(''); typedRef.current = false; setOpen(false); }}
            aria-label={`Limpar ${ariaLabel ?? 'seleção'}`}
            className="z-[1] flex h-9 w-9 shrink-0 items-center justify-center self-center rounded-full text-on-surface-variant hover:bg-on-surface/8 hover:text-on-surface"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-base">close</span>
          </button>
        ) : null}
        <span
          aria-hidden="true"
          className={`material-symbols-outlined pointer-events-none flex shrink-0 items-center pl-1 text-base text-on-surface-variant ${hasAddNewAction ? 'pr-2' : 'pr-4'}`}
        >
          expand_more
        </span>
        {onAddNew && (
          <button
            type="button"
            disabled={disabled}
            onClick={onAddNew}
            aria-label={addNewLabel}
            className="flex w-11 shrink-0 items-center justify-center border-l border-on-surface/5 bg-surface-container text-primary transition-all hover:bg-primary/15 hover:text-primary disabled:cursor-not-allowed"
          >
            <span aria-hidden="true" className="material-symbols-outlined block text-xl leading-none">
              add
            </span>
          </button>
        )}
      </div>
      {dropdown}
      {sheet}
    </div>
  );
}
