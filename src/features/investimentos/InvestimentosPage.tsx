import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { AppDataTable } from '../../components/data/AppDataTable';
import { COMPACT_VIEWPORT_QUERY, useMediaQuery } from '../../hooks/useMediaQuery';

const MESES_GRUPO = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];

function GrupoMesInvestimento({ mes, itens }: { mes: string; itens: Array<{ valorInvestido?: number | null }> }) {
  const m = /^(\d{4})-(\d{2})$/.exec(mes);
  const rotulo = m ? `${MESES_GRUPO[Number(m[2]) - 1]} ${m[1]}` : 'SEM DATA';
  const total = itens.reduce((soma, item) => soma + Number(item.valorInvestido ?? 0), 0);
  return (
    <h3 className="m-0 text-[11px] font-black tracking-widest text-on-surface-variant">
      {rotulo} · <span className="tracking-normal">{itens.length} {itens.length === 1 ? 'aplicação' : 'aplicações'} · {formatCurrencyBRL(total)}</span>
    </h3>
  );
}
import { useContasBancariasOptions } from '../../hooks/useCadastroOptions';
import { formatPercent, formatSignedPercent } from '../../shared/format';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/ui/Button';
import { PageState } from '../../components/states/PageState';
import { ListPageShell } from '../../components/layout/ListPageShell';
import { SummaryCard } from '../../components/layout/SummaryCard';
import { ComboBox } from '../../components/forms/ComboBox';
import { DateInput } from '../../components/forms/DateInput';
import { investimentosApi } from '../../services/http/investimentos-api';
import { CurrencyInput } from '../../shared/CurrencyInput';
import { formatCurrencyBRL } from '../../shared/currency';
import { formatDateBR, todayIso } from '../../shared/date';
import { ExportButton } from '../../components/data/ExportButton';
import { downloadRichExport, type RichColumn } from '../../shared/export/richExport';
import { openPrintReport, type PrintColumn } from '../../shared/export/printReport';
import { openMobilePrintReport } from '../../shared/export/printReportMobile';
import { prefersCompactReport } from '../../shared/export/prefersCompactReport';
import { STYLE } from '../../shared/export/workbook';
import { fetchAllRows } from '../../shared/export/exportListing';
import {
  TipoInvestimentoLabels,
  LiquidezInvestimentoLabels,
  type InvestimentoResumo,
  type TipoInvestimento,
  type LiquidezInvestimento
} from '../../types/investimentos';

// ── Helpers ───────────────────────────────────────────────────────────────────

const tipoOptions = (Object.entries(TipoInvestimentoLabels) as [string, string][]).map(([v, l]) => ({ value: v, label: l }));
const liquidezOptions = (Object.entries(LiquidezInvestimentoLabels) as [string, string][]).map(([v, l]) => ({ value: v, label: l }));

const tipoIcones: Record<TipoInvestimento, string> = {
  1: 'account_balance',
  2: 'trending_up',
  3: 'apartment',
  4: 'currency_bitcoin',
  5: 'attach_money'
};

// ── Modal criar/editar ────────────────────────────────────────────────────────

type FormData = {
  nome: string;
  emissor: string;
  tipo: string;
  liquidez: string;
  valorInvestido: number | null;
  dataAplicacao: string;
  dataVencimento: string;
  taxaAnual: number | null;
  contaBancariaVinculadaId: string;
};

const emptyForm = (): FormData => ({
  nome: '',
  emissor: '',
  tipo: '1',
  liquidez: '1',
  valorInvestido: null,
  dataAplicacao: todayIso(),
  dataVencimento: '',
  taxaAnual: null,
  contaBancariaVinculadaId: ''
});

function invToForm(inv: InvestimentoResumo): FormData {
  return {
    nome: inv.nome,
    emissor: inv.emissor ?? '',
    tipo: String(inv.tipo),
    liquidez: String(inv.liquidez),
    valorInvestido: inv.valorInvestido,
    dataAplicacao: inv.dataAplicacao.slice(0, 10),
    dataVencimento: inv.dataVencimento?.slice(0, 10) ?? '',
    taxaAnual: inv.taxaAnual,
    contaBancariaVinculadaId: inv.contaBancariaVinculadaId
  };
}

interface InvModalProps {
  inv?: InvestimentoResumo;
  onClose: () => void;
  onSaved: () => void;
}

function InvModal({ inv, onClose, onSaved }: InvModalProps) {
  const isEditing = !!inv;
  const [form, setForm] = useState<FormData>(inv ? invToForm(inv) : emptyForm());
  const [error, setError] = useState<string>();

  const { data: contasData } = useContasBancariasOptions();

  const contasOptions = (contasData?.items ?? []).map((c) => ({ label: c.nome, value: c.id }));

  const criarMutation = useMutation({
    mutationFn: () =>
      investimentosApi.criar({
        nome: form.nome,
        emissor: form.emissor || undefined,
        tipo: Number(form.tipo) as TipoInvestimento,
        liquidez: Number(form.liquidez) as LiquidezInvestimento,
        valorInvestido: form.valorInvestido!,
        dataAplicacao: form.dataAplicacao,
        dataVencimento: form.dataVencimento || undefined,
        taxaAnual: form.taxaAnual ?? undefined,
        contaBancariaVinculadaId: form.contaBancariaVinculadaId
      }),
    onSuccess: () => {
      onSaved();
      onClose();
    },
    onError: (e: Error) => setError(e.message)
  });

  const atualizarMutation = useMutation({
    mutationFn: () =>
      investimentosApi.atualizar(inv!.id, {
        nome: form.nome,
        emissor: form.emissor || undefined,
        tipo: Number(form.tipo) as TipoInvestimento,
        liquidez: Number(form.liquidez) as LiquidezInvestimento,
        dataVencimento: form.dataVencimento || undefined,
        taxaAnual: form.taxaAnual ?? undefined
      }),
    onSuccess: () => {
      onSaved();
      onClose();
    },
    onError: (e: Error) => setError(e.message)
  });

  const saving = criarMutation.isPending || atualizarMutation.isPending;
  const canSave = form.nome.trim() && (!isEditing ? (form.valorInvestido ?? 0) > 0 && form.contaBancariaVinculadaId : true);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    if (isEditing) atualizarMutation.mutate();
    else criarMutation.mutate();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 py-4 backdrop-blur-sm">
      <div role="dialog" aria-modal="true" aria-labelledby="investimento-modal-titulo-1" className="mx-4 w-full max-w-lg rounded-3xl border border-on-surface/10 bg-surface-container-low p-6 shadow-2xl max-h-[90dvh] overflow-y-auto">
        <div className="mb-5 flex items-center justify-between">
          <h2 id="investimento-modal-titulo-1" className="font-headline text-xl font-extrabold text-on-surface">
            {isEditing ? 'Editar investimento' : 'Novo investimento'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="grid h-11 w-11 place-items-center rounded-xl text-on-surface-variant hover:bg-on-surface/10"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-lg">close</span>
          </button>
        </div>

        {error && <div className="mb-4 rounded-xl border border-error/20 bg-error/10 p-3 text-sm text-error">{error}</div>}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-on-surface-variant">Nome *</label>
            <input
              type="text"
              value={form.nome}
              onChange={(e) => setForm((f) => ({ ...f, nome: e.target.value }))}
              placeholder="Ex: Tesouro SELIC 2027"
              className="w-full rounded-xl border border-on-surface/10 bg-surface-container px-4 py-2.5 text-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary/50 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-on-surface-variant">Emissor</label>
            <input
              type="text"
              value={form.emissor}
              onChange={(e) => setForm((f) => ({ ...f, emissor: e.target.value }))}
              placeholder="Ex: Tesouro Nacional"
              className="w-full rounded-xl border border-on-surface/10 bg-surface-container px-4 py-2.5 text-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary/50 focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-on-surface-variant">Tipo *</label>
              <ComboBox
                options={tipoOptions}
                value={form.tipo}
                onChange={(v) => setForm((f) => ({ ...f, tipo: v ?? '1' }))}
                placeholder="Tipo"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-on-surface-variant">Liquidez *</label>
              <ComboBox
                options={liquidezOptions}
                value={form.liquidez}
                onChange={(v) => setForm((f) => ({ ...f, liquidez: v ?? '1' }))}
                placeholder="Liquidez"
              />
            </div>
          </div>
          {!isEditing && (
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-on-surface-variant">Valor investido *</label>
              <CurrencyInput
                value={form.valorInvestido}
                onChange={(v) => setForm((f) => ({ ...f, valorInvestido: v }))}
                placeholder="R$ 0,00"
                className="h-11 w-full rounded-xl border border-on-surface/10 bg-surface-container px-4 text-sm text-on-surface focus:border-primary/50 focus:outline-none"
              />
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            {!isEditing && (
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-on-surface-variant">Data aplicação *</label>
                <DateInput
                  value={form.dataAplicacao}
                  onChange={(v) => setForm((f) => ({ ...f, dataAplicacao: v ?? '' }))}
                  className="h-11 w-full rounded-xl border border-on-surface/10 bg-surface-container px-4 text-sm text-on-surface focus:border-primary/50 focus:outline-none"
                />
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-on-surface-variant">Vencimento</label>
              <DateInput
                value={form.dataVencimento}
                onChange={(v) => setForm((f) => ({ ...f, dataVencimento: v ?? '' }))}
                className="h-11 w-full rounded-xl border border-on-surface/10 bg-surface-container px-4 text-sm text-on-surface focus:border-primary/50 focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-on-surface-variant">Taxa anual (% a.a.)</label>
            <input
              type="number"
              step="0.01"
              min={0}
              value={form.taxaAnual ?? ''}
              onChange={(e) => setForm((f) => ({ ...f, taxaAnual: e.target.value ? Number(e.target.value) : null }))}
              placeholder="Ex: 11.75"
              className="h-11 w-full rounded-xl border border-on-surface/10 bg-surface-container px-4 text-sm text-on-surface focus:border-primary/50 focus:outline-none"
            />
          </div>
          {!isEditing && (
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-on-surface-variant">Conta vinculada *</label>
              <ComboBox
                options={contasOptions}
                value={form.contaBancariaVinculadaId}
                onChange={(v) => setForm((f) => ({ ...f, contaBancariaVinculadaId: v ?? '' }))}
                placeholder="Selecione a conta"
              />
            </div>
          )}
          <div className="flex gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={onClose} disabled={saving} className="flex-1">
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={!canSave || saving} className="flex-1">
              {saving ? 'Salvando...' : isEditing ? 'Salvar' : 'Investir'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Modal atualizar valor ─────────────────────────────────────────────────────

function AtualizarValorModal({ inv, onClose, onSaved }: { inv: InvestimentoResumo; onClose: () => void; onSaved: () => void }) {
  const [valor, setValor] = useState<number | null>(inv.valorAtual);
  const [error, setError] = useState<string>();

  const mutation = useMutation({
    mutationFn: () => investimentosApi.atualizarValorAtual(inv.id, valor!),
    onSuccess: () => {
      onSaved();
      onClose();
    },
    onError: (e: Error) => setError(e.message)
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 py-4 backdrop-blur-sm">
      <div role="dialog" aria-modal="true" aria-labelledby="investimento-modal-titulo-2" className="mx-4 w-full max-w-sm rounded-3xl border border-on-surface/10 bg-surface-container-low p-6 shadow-2xl max-h-[90dvh] overflow-y-auto">
        <h2 id="investimento-modal-titulo-2" className="mb-4 font-headline text-lg font-extrabold text-on-surface">Atualizar valor atual</h2>
        <p className="mb-4 text-sm text-on-surface-variant">
          Aplicado: <span className="font-bold text-primary">{formatCurrencyBRL(inv.valorInvestido)}</span>
        </p>
        {error && <div className="mb-3 rounded-xl border border-error/20 bg-error/10 p-3 text-sm text-error">{error}</div>}
        <CurrencyInput
          value={valor}
          onChange={setValor}
          className="mb-4 h-11 w-full rounded-xl border border-on-surface/10 bg-surface-container px-4 text-sm text-on-surface focus:border-primary/50 focus:outline-none"
        />
        <div className="flex gap-3">
          <Button type="button" variant="ghost" onClick={onClose} className="flex-1">
            Cancelar
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={!valor || mutation.isPending}
            onClick={() => {
              setError(undefined);
              mutation.mutate();
            }}
            className="flex-1"
          >
            {mutation.isPending ? 'Salvando...' : 'Atualizar'}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── Modal encerrar ────────────────────────────────────────────────────────────

function EncerrarModal({ inv, onClose, onSaved }: { inv: InvestimentoResumo; onClose: () => void; onSaved: () => void }) {
  const [valor, setValor] = useState<number | null>(inv.valorAtual);
  const [error, setError] = useState<string>();

  const mutation = useMutation({
    mutationFn: () => investimentosApi.encerrar(inv.id, valor!),
    onSuccess: () => {
      onSaved();
      onClose();
    },
    onError: (e: Error) => setError(e.message)
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 py-4 backdrop-blur-sm">
      <div role="dialog" aria-modal="true" aria-labelledby="investimento-modal-titulo-3" className="mx-4 w-full max-w-sm rounded-3xl border border-on-surface/10 bg-surface-container-low p-6 shadow-2xl max-h-[90dvh] overflow-y-auto">
        <h2 id="investimento-modal-titulo-3" className="mb-1 font-headline text-lg font-extrabold text-on-surface">Encerrar investimento</h2>
        <p className="mb-4 text-xs text-on-surface-variant">Informe o valor de resgate para encerrar definitivamente.</p>
        {error && <div className="mb-3 rounded-xl border border-error/20 bg-error/10 p-3 text-sm text-error">{error}</div>}
        <CurrencyInput
          value={valor}
          onChange={setValor}
          className="mb-4 h-11 w-full rounded-xl border border-on-surface/10 bg-surface-container px-4 text-sm text-on-surface focus:border-primary/50 focus:outline-none"
        />
        <div className="flex gap-3">
          <Button type="button" variant="ghost" onClick={onClose} className="flex-1">
            Cancelar
          </Button>
          <Button
            type="button"
            variant="danger"
            disabled={valor === null || valor < 0 || mutation.isPending}
            onClick={() => {
              setError(undefined);
              mutation.mutate();
            }}
            className="flex-1"
          >
            {mutation.isPending ? 'Encerrando...' : 'Encerrar'}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── Ações do investimento ──────────────────────────────────────────────────────

function InvestimentoActions({
  inv,
  onEditar,
  onAtualizarValor,
  onEncerrar
}: {
  inv: InvestimentoResumo;
  onEditar: () => void;
  onAtualizarValor: () => void;
  onEncerrar: () => void;
}) {
  return (
    <div className="max-w-[240px]">
      {!inv.encerrado && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onAtualizarValor}
            className="inline-flex items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary hover:bg-primary/20"
          >
            <span className="material-symbols-outlined text-sm">update</span>
            Atualizar valor
          </button>
          <button
            type="button"
            onClick={onEditar}
            className="inline-flex items-center gap-1.5 rounded-xl border border-on-surface/10 bg-surface-container px-3 py-1.5 text-xs font-bold text-on-surface-variant hover:border-primary/20 hover:text-primary"
          >
            <span className="material-symbols-outlined text-sm">edit</span>
            Editar
          </button>
          <button
            type="button"
            onClick={onEncerrar}
            className="inline-flex items-center gap-1.5 rounded-xl border border-error/20 bg-error/5 px-3 py-1.5 text-xs font-bold text-error hover:bg-error/15"
          >
            <span className="material-symbols-outlined text-sm">lock</span>
            Encerrar
          </button>
        </div>
      )}
    </div>
  );
}

// ── Banner de indicadores BCB ─────────────────────────────────────────────────

function IndicadoresBcbBanner() {
  const { data, isLoading } = useQuery({
    queryKey: ['investimentos', 'indicadores-bcb'],
    queryFn: () => investimentosApi.obterIndicadoresBcb(),
    staleTime: 6 * 60 * 60_000
  });

  if (isLoading || !data) return null;

  const items = [
    { label: 'SELIC', valor: data.selicAnual, icon: 'trending_up' },
    { label: 'CDI', valor: data.cdiAnual, icon: 'show_chart' },
    { label: 'IPCA 12m', valor: data.ipcaAcumulado12m, icon: 'price_change' }
  ].filter((i) => i.valor !== null);

  if (items.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-primary/10 bg-primary/5 px-4 py-3">
      <span className="text-xs font-bold uppercase tracking-wider text-primary">Indicadores BCB</span>
      {items.map((item) => (
        <div key={item.label} className="flex items-center gap-1.5">
          <span className="material-symbols-outlined text-sm text-primary">{item.icon}</span>
          <span className="text-xs font-bold text-on-surface">{item.label}</span>
          <span className="text-xs font-extrabold text-primary">{formatPercent(item.valor!, 2)} a.a.</span>
        </div>
      ))}
    </div>
  );
}

// ── Página principal ──────────────────────────────────────────────────────────

export function InvestimentosPage() {
  const compacto = useMediaQuery(COMPACT_VIEWPORT_QUERY);
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [showEncerrados, setShowEncerrados] = useState(false);
  const [tipoFiltro, setTipoFiltro] = useState<string>('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editando, setEditando] = useState<InvestimentoResumo>();
  const [atualizandoValor, setAtualizandoValor] = useState<InvestimentoResumo>();
  const [encerrando, setEncerrando] = useState<InvestimentoResumo>();

  // Busca com espera (S27): não recarrega todas as páginas a cada tecla.
  const searchDebounced = useDebouncedValue(search, 300);
  const listQuery = {
    page: 1,
    pageSize: 50,
    search: searchDebounced || undefined,
    tipo: tipoFiltro ? (Number(tipoFiltro) as TipoInvestimento) : undefined,
    encerrado: showEncerrados ? undefined : false
  };

  // A carteira é exibida inteira (sem paginação na tela): busca todas as páginas para que
  // a tabela e os totais incluam todos os investimentos, não só os primeiros 50.
  const { data, isLoading, error } = useQuery({
    queryKey: ['investimentos', listQuery],
    queryFn: async () => ({ items: await fetchAllRows(investimentosApi.listar, listQuery, { pageSize: 200 }) }),
    staleTime: 30_000
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ['investimentos'] });
  const investimentos = data?.items ?? [];

  const richExportColumns: RichColumn<InvestimentoResumo>[] = [
    { header: 'Nome', value: (r) => r.nome, cellStyle: STYLE.DATA_TEXT, width: 36 },
    { header: 'Emissor', value: (r) => r.emissor ?? '', cellStyle: STYLE.DATA_TEXT, width: 22 },
    { header: 'Tipo', value: (r) => r.tipoLabel, cellStyle: STYLE.DATA_TEXT, width: 16 },
    { header: 'Liquidez', value: (r) => r.liquidezLabel, cellStyle: STYLE.DATA_TEXT, width: 14 },
    {
      header: 'Aplicado (R$)',
      value: (r) => r.valorInvestido,
      cellStyle: STYLE.DATA_CURRENCY,
      totalValue: (rows) => rows.reduce((s, r) => s + r.valorInvestido, 0),
      width: 16
    },
    {
      header: 'Atual (R$)',
      value: (r) => r.valorAtual,
      cellStyle: STYLE.DATA_CURRENCY,
      totalValue: (rows) => rows.reduce((s, r) => s + r.valorAtual, 0),
      width: 16
    },
    {
      header: 'Rendimento (R$)',
      value: (r) => r.rendimento,
      cellStyle: STYLE.DATA_CURRENCY,
      totalValue: (rows) => rows.reduce((s, r) => s + r.rendimento, 0),
      width: 16
    },
    { header: 'Rendimento (%)', value: (r) => formatPercent(r.rendimentoPercent, 2), cellStyle: STYLE.DATA_TEXT, width: 14 },
    { header: 'Taxa a.a.', value: (r) => (r.taxaAnual ? formatPercent(r.taxaAnual, 2) : ''), cellStyle: STYLE.DATA_TEXT, width: 12 },
    { header: 'Aplicação', value: (r) => formatDateBR(r.dataAplicacao), cellStyle: STYLE.DATA_TEXT, width: 12 },
    { header: 'Vencimento', value: (r) => (r.dataVencimento ? formatDateBR(r.dataVencimento) : ''), cellStyle: STYLE.DATA_TEXT, width: 12 },
    { header: 'Conta vinculada', value: (r) => r.contaBancariaNome, cellStyle: STYLE.DATA_TEXT, width: 22 },
    { header: 'Situação', value: (r) => (r.encerrado ? 'Encerrado' : 'Ativo'), cellStyle: STYLE.DATA_TEXT, width: 12 }
  ];

  const printColumns: PrintColumn<InvestimentoResumo>[] = [
    { header: 'Nome', value: (r) => r.nome },
    { header: 'Tipo', value: (r) => r.tipoLabel },
    {
      header: 'Aplicado (R$)',
      value: (r) => formatCurrencyBRL(r.valorInvestido),
      align: 'right',
      totalValue: (rows) => formatCurrencyBRL(rows.reduce((s, r) => s + r.valorInvestido, 0))
    },
    {
      header: 'Atual (R$)',
      value: (r) => formatCurrencyBRL(r.valorAtual),
      align: 'right',
      totalValue: (rows) => formatCurrencyBRL(rows.reduce((s, r) => s + r.valorAtual, 0))
    },
    { header: 'Rendimento', value: (r) => formatSignedPercent(r.rendimentoPercent), align: 'right' },
    { header: 'Aplicação', value: (r) => formatDateBR(r.dataAplicacao) },
    { header: 'Conta', value: (r) => r.contaBancariaNome },
    { header: 'Situação', value: (r) => (r.encerrado ? 'Encerrado' : 'Ativo') }
  ];

  function buildExportFilters(): Array<[string, string]> {
    const result: Array<[string, string]> = [];
    if (search) result.push(['Busca:', search]);
    if (tipoFiltro) result.push(['Tipo:', TipoInvestimentoLabels[Number(tipoFiltro) as TipoInvestimento]]);
    if (!showEncerrados) result.push(['Situação:', 'Apenas ativos']);
    return result;
  }

  function handleXlsxExport(rows: InvestimentoResumo[]) {
    downloadRichExport({
      title: 'Investimentos',
      filename: 'investimentos',
      sheetName: 'Investimentos',
      filters: buildExportFilters(),
      columns: richExportColumns,
      rows,
      showTotals: true
    });
  }

  function handlePdfExport(rows: InvestimentoResumo[]) {
    const ativos = rows.filter((r) => !r.encerrado);
    const totalApl = ativos.reduce((s, r) => s + r.valorInvestido, 0);
    const totalAt = ativos.reduce((s, r) => s + r.valorAtual, 0);
    const rend = totalAt - totalApl;
    openPrintReport({
      title: 'Investimentos',
      filters: buildExportFilters(),
      summary: [
        { label: 'Total aplicado', value: formatCurrencyBRL(totalApl), type: 'neutral' },
        { label: 'Valor atual', value: formatCurrencyBRL(totalAt), type: 'pos' },
        { label: 'Rendimento total', value: formatCurrencyBRL(rend), type: rend >= 0 ? 'pos' : 'neg' }
      ],
      columns: printColumns,
      rows,
      showTotals: true,
      groupByDate: true,
      dateValue: (r) => r.dataAplicacao.slice(0, 10),
      signedValue: (r) => r.rendimento
    });
  }

  function handleMobileExport(rows: InvestimentoResumo[]) {
    openMobilePrintReport({
      title: 'Investimentos',
      filters: buildExportFilters(),
      rows,
      dateValue: (r) => r.dataAplicacao.slice(0, 10),
      descriptionValue: (r) => r.nome,
      subtitleValue: (r) => `${r.tipoLabel} · ${r.contaBancariaNome}`,
      signedValue: (r) => r.rendimento
    });
  }

  const fetchPageTyped = investimentosApi.listar as (
    f: typeof listQuery
  ) => Promise<{ items: InvestimentoResumo[]; totalItems: number; totalPages: number }>;

  const totalAplicado = investimentos.filter((i) => !i.encerrado).reduce((s, i) => s + i.valorInvestido, 0);
  const totalAtual = investimentos.filter((i) => !i.encerrado).reduce((s, i) => s + i.valorAtual, 0);
  const rendimentoTotal = totalAtual - totalAplicado;

  if (isLoading && !data) return <PageState state="loading" title="Carregando investimentos" />;
  if (error && !data) return <PageState state="error" title="Erro ao carregar investimentos" subtitle={(error as Error).message} />;

  return (
    <>
      {(modalOpen || editando) && (
        <InvModal
          inv={editando}
          onClose={() => {
            setModalOpen(false);
            setEditando(undefined);
          }}
          onSaved={invalidate}
        />
      )}
      {atualizandoValor && (
        <AtualizarValorModal inv={atualizandoValor} onClose={() => setAtualizandoValor(undefined)} onSaved={invalidate} />
      )}
      {encerrando && <EncerrarModal inv={encerrando} onClose={() => setEncerrando(undefined)} onSaved={invalidate} />}

      <ListPageShell
        actions={
          <div className="flex items-center gap-2">
            <ExportButton
              fetchPage={fetchPageTyped}
              filters={listQuery}
              columns={[]}
              filename="investimentos"
              label="XLSX"
              onExport={handleXlsxExport}
            />
            <ExportButton
              fetchPage={fetchPageTyped}
              filters={listQuery}
              columns={[]}
              filename="investimentos"
              label="PDF"
              onExport={(rows) => (prefersCompactReport() ? handleMobileExport(rows) : handlePdfExport(rows))}
            />
            <Button
              type="button"
              variant="primary"
              icon={<span className="material-symbols-outlined text-sm">add</span>}
              onClick={() => setModalOpen(true)}
            >
              Novo investimento
            </Button>
          </div>
        }
        summary={
          <>
            <SummaryCard
              label="Total aplicado"
              value={formatCurrencyBRL(totalAplicado)}
              icon={<span className="material-symbols-outlined text-base">payments</span>}
            />
            <SummaryCard
              label="Valor atual"
              value={formatCurrencyBRL(totalAtual)}
              accent="primary"
              icon={<span className="material-symbols-outlined text-base">trending_up</span>}
            />
            <SummaryCard
              label="Rendimento total"
              value={`${formatCurrencyBRL(rendimentoTotal)} (${formatSignedPercent(totalAplicado > 0 ? (rendimentoTotal / totalAplicado) * 100 : 0)})`}
              accent={rendimentoTotal >= 0 ? 'primary' : 'error'}
              icon={<span className="material-symbols-outlined text-base">percent</span>}
            />
          </>
        }
        filters={
          <div className="space-y-3">
            <IndicadoresBcbBanner />
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar investimento..."
                className="h-11 min-w-[200px] flex-1 rounded-xl border border-on-surface/10 bg-surface-container px-4 text-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary/50 focus:outline-none"
              />
              <select
                value={tipoFiltro}
                onChange={(e) => setTipoFiltro(e.target.value)}
                className="h-11 rounded-xl border border-on-surface/10 bg-surface-container px-3 text-sm text-on-surface focus:border-primary/50 focus:outline-none"
              >
                <option value="">Todos os tipos</option>
                {tipoOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setShowEncerrados((v) => !v)}
                className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold uppercase tracking-wider transition-colors ${showEncerrados ? 'border-primary/30 bg-primary/15 text-primary' : 'border-on-surface/10 bg-surface-container text-on-surface-variant hover:border-primary/20 hover:text-primary'}`}
              >
                <span className="material-symbols-outlined text-sm">visibility</span>
                {showEncerrados ? 'Ocultar encerrados' : 'Ver encerrados'}
              </button>
            </div>
          </div>
        }
      >
        {investimentos.length === 0 ? (
          <PageState
            state="empty"
            title="Nenhum investimento encontrado"
            subtitle="Registre seus investimentos para acompanhar o desempenho da sua carteira."
            actionLabel="Registrar primeiro investimento"
            onAction={() => setModalOpen(true)}
          />
        ) : (
          <AppDataTable<InvestimentoResumo>
            ariaLabel="Investimentos"
            rowKey="id"
            dataSource={investimentos}
            // Celular: agrupado pelo mês da aplicação ("DEZ 2026 · 2 · R$…"), no padrão das listas.
            groupBy={compacto ? (inv) => (inv.dataAplicacao ?? '').slice(0, 7) || 'sem-data' : undefined}
            renderGroupHeader={compacto ? (mes, itens) => <GrupoMesInvestimento mes={mes} itens={itens} /> : undefined}
            rowClassName={(inv) => (inv.encerrado ? 'opacity-60' : '')}
            columns={[
              {
                key: 'nome',
                title: 'Investimento',
                mobileRole: 'title',
                sorter: false,
                render: (_value, inv) => (
                  <div>
                    <h3 className="font-bold">
                      <span className="material-symbols-outlined text-primary">{tipoIcones[inv.tipo]}</span> {inv.nome}
                    </h3>
                    {inv.emissor && <p className="text-xs text-on-surface-variant">{inv.emissor}</p>}
                    <p className="text-xs text-on-surface-variant">{inv.contaBancariaNome}</p>
                  </div>
                )
              },
              { key: 'tipo', dataIndex: 'tipoLabel', title: 'Tipo', mobileRole: 'subtitle', sorter: false },
              {
                key: 'dataAplicacao',
                title: 'Aplicação',
                dataIndex: 'dataAplicacao',
                mobileRole: 'date',
                sorter: false,
                render: (value) => formatDateBR(String(value))
              },
              {
                key: 'valorInvestido',
                title: 'Aplicado',
                align: 'right',
                sorter: false,
                render: (_value, inv) => formatCurrencyBRL(inv.valorInvestido)
              },
              {
                key: 'valorAtual',
                title: 'Atual',
                align: 'right',
                mobileRole: 'value',
                sorter: false,
                render: (_value, inv) => <span className="font-bold text-primary">{formatCurrencyBRL(inv.valorAtual)}</span>
              },
              {
                key: 'rendimento',
                title: 'Rendimento',
                layout: 'number',
                width: 144,
                align: 'right',
                sorter: false,
                render: (_value, inv) => (
                  <span className={inv.rendimento >= 0 ? 'text-primary font-bold' : 'text-error font-bold'}>
                    {formatSignedPercent(inv.rendimentoPercent)}
                  </span>
                )
              },
              {
                key: 'detalhes',
                title: 'Condições',
                sorter: false,
                // Uma linha só: no card do celular o rótulo "Condições:" fica alinhado com o texto.
                render: (_value, inv) => (
                  <span>
                    {[
                      inv.dataVencimento ? `Vence ${formatDateBR(inv.dataVencimento)}` : null,
                      inv.taxaAnual ? `${formatPercent(inv.taxaAnual, 2)} a.a.` : null,
                      inv.liquidezLabel || null
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                )
              },
              {
                key: 'status',
                title: 'Status',
                mobileRole: 'status',
                sorter: false,
                render: (_value, inv) =>
                  inv.encerrado ? <span className="text-error">Encerrado</span> : <span className="text-primary">Ativo</span>
              },
              {
                key: 'actions',
                title: 'Ações',
                width: 248,
                sorter: false,
                render: (_value, inv) => (
                  <InvestimentoActions
                    inv={inv}
                    onEditar={() => setEditando(inv)}
                    onAtualizarValor={() => setAtualizandoValor(inv)}
                    onEncerrar={() => setEncerrando(inv)}
                  />
                )
              }
            ]}
          />
        )}
      </ListPageShell>
    </>
  );
}
