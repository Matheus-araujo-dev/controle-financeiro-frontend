import { SearchOutlined } from '@ant-design/icons';
import { FilterCard, type FilterChip, FilterField, FilterInputWrapper, MultiSelectFilter, filterInputClass } from '../../components/layout';
import { ComboBox } from '../../components/forms/ComboBox';
import { DateInput } from '../../components/forms/DateInput';
import { formatDateBR } from '../../shared/date';
import { handleDecimalPaste, keepOnlyDecimalCharacters, preventScientificNotation } from '../../shared/number-input';
import { ITENS_FILTROS_VAZIOS, contarFiltrosAtivos, type ItensFiltros, type SimNao } from './fatura-itens-query';

type Opcao = { label: string; value: string };

const OPCOES_REEMBOLSO = [
  { value: '', label: 'Todos' },
  { value: 'sim', label: 'Gerou reembolso' },
  { value: 'nao', label: 'Não gerou reembolso' }
];
const OPCOES_PARCELADO = [
  { value: '', label: 'Todos' },
  { value: 'sim', label: 'Parcelados' },
  { value: 'nao', label: 'À vista' }
];
const OPCOES_RECORRENTE = [
  { value: '', label: 'Todas' },
  { value: 'sim', label: 'Somente recorrentes' },
  { value: 'nao', label: 'Não recorrentes' }
];

function rotulos(ids: string[], opcoes: Opcao[]) {
  return ids.map((id) => opcoes.find((o) => o.value === id)?.label ?? id).join(', ');
}

/**
 * Painel de filtros dos itens da fatura, no mesmo padrão das demais listas (FilterCard: busca sempre
 * visível, "Mais filtros" no desktop, bottom sheet no celular e chips removíveis).
 */
export function FaturaItensFiltros({
  filtros,
  onChange,
  recebedorOptions,
  pagadorOptions
}: {
  filtros: ItensFiltros;
  onChange: (mudancas: Partial<ItensFiltros>) => void;
  recebedorOptions: Opcao[];
  pagadorOptions: Opcao[];
}) {
  const ativos = contarFiltrosAtivos(filtros);
  const chips: FilterChip[] = [];
  if (filtros.descricao.trim()) chips.push({ key: 'descricao', label: `Descrição: ${filtros.descricao.trim()}`, onRemove: () => onChange({ descricao: '' }) });
  if (filtros.recebedorIds.length) chips.push({ key: 'recebedor', label: `Recebedor: ${rotulos(filtros.recebedorIds, recebedorOptions)}`, onRemove: () => onChange({ recebedorIds: [] }) });
  if (filtros.pagadorIds.length) chips.push({ key: 'pagador', label: `Pagador: ${rotulos(filtros.pagadorIds, pagadorOptions)}`, onRemove: () => onChange({ pagadorIds: [] }) });
  if (filtros.dataInicial || filtros.dataFinal) {
    chips.push({
      key: 'data',
      label: `Compra: ${filtros.dataInicial ? formatDateBR(filtros.dataInicial) : '…'} – ${filtros.dataFinal ? formatDateBR(filtros.dataFinal) : '…'}`,
      onRemove: () => onChange({ dataInicial: '', dataFinal: '' })
    });
  }
  if (filtros.valorMinimo || filtros.valorMaximo) {
    chips.push({
      key: 'valor',
      label: `Valor: ${filtros.valorMinimo || '…'} – ${filtros.valorMaximo || '…'}`,
      onRemove: () => onChange({ valorMinimo: '', valorMaximo: '' })
    });
  }
  const simNaoChip = (key: 'gerouReembolso' | 'parcelado' | 'recorrente', opcoes: Opcao[]) => {
    if (filtros[key]) chips.push({ key, label: opcoes.find((o) => o.value === filtros[key])!.label, onRemove: () => onChange({ [key]: '' }) });
  };
  simNaoChip('gerouReembolso', OPCOES_REEMBOLSO);
  simNaoChip('parcelado', OPCOES_PARCELADO);
  simNaoChip('recorrente', OPCOES_RECORRENTE);

  return (
    <FilterCard
      className="mb-3"
      onClear={ativos > 0 ? () => onChange(ITENS_FILTROS_VAZIOS) : undefined}
      activeCount={ativos}
      chips={chips}
      primary={
        <FilterInputWrapper icon={<SearchOutlined aria-hidden />}>
          <input
            type="search"
            aria-label="Descrição"
            className={filterInputClass}
            placeholder="Buscar pela descrição"
            value={filtros.descricao}
            onChange={(event) => onChange({ descricao: event.target.value })}
          />
        </FilterInputWrapper>
      }
    >
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        <FilterField label="Recebedor">
          <MultiSelectFilter ariaLabel="Recebedor" placeholder="Todos" options={recebedorOptions} value={filtros.recebedorIds} onChange={(v) => onChange({ recebedorIds: v })} searchable />
        </FilterField>
        <FilterField label="Pagador">
          <MultiSelectFilter ariaLabel="Pagador" placeholder="Todos" options={pagadorOptions} value={filtros.pagadorIds} onChange={(v) => onChange({ pagadorIds: v })} searchable />
        </FilterField>
        <FilterField label="Data da compra">
          <div className="flex items-center gap-2">
            <DateInput ariaLabel="Data inicial" value={filtros.dataInicial} onChange={(v) => onChange({ dataInicial: v || '' })} />
            <span className="text-xs text-on-surface-variant">a</span>
            <DateInput ariaLabel="Data final" value={filtros.dataFinal} onChange={(v) => onChange({ dataFinal: v || '' })} />
          </div>
        </FilterField>
        <FilterField label="Valor">
          <div className="flex items-center gap-2">
            <FilterInputWrapper>
              <input
                aria-label="Valor mínimo"
                className={filterInputClass}
                inputMode="decimal"
                placeholder="Mín."
                value={filtros.valorMinimo}
                onKeyDown={preventScientificNotation}
                onPaste={handleDecimalPaste}
                onChange={(event) => onChange({ valorMinimo: keepOnlyDecimalCharacters(event.target.value) })}
              />
            </FilterInputWrapper>
            <span className="text-xs text-on-surface-variant">a</span>
            <FilterInputWrapper>
              <input
                aria-label="Valor máximo"
                className={filterInputClass}
                inputMode="decimal"
                placeholder="Máx."
                value={filtros.valorMaximo}
                onKeyDown={preventScientificNotation}
                onPaste={handleDecimalPaste}
                onChange={(event) => onChange({ valorMaximo: keepOnlyDecimalCharacters(event.target.value) })}
              />
            </FilterInputWrapper>
          </div>
        </FilterField>
        <FilterField label="Reembolso">
          <ComboBox compact aria-label="Reembolso" value={filtros.gerouReembolso} options={OPCOES_REEMBOLSO} onChange={(v) => onChange({ gerouReembolso: v as SimNao })} />
        </FilterField>
        <FilterField label="Parcelamento">
          <ComboBox compact aria-label="Parcelamento" value={filtros.parcelado} options={OPCOES_PARCELADO} onChange={(v) => onChange({ parcelado: v as SimNao })} />
        </FilterField>
        <FilterField label="Recorrência">
          <ComboBox compact aria-label="Recorrência" value={filtros.recorrente} options={OPCOES_RECORRENTE} onChange={(v) => onChange({ recorrente: v as SimNao })} />
        </FilterField>
      </div>
    </FilterCard>
  );
}
