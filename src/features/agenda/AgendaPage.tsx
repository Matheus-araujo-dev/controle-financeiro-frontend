import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { DateInput } from '../../components/forms/DateInput';
import { PageState } from '../../components/states/PageState';
import { SummaryCard } from '../../components/layout';
import { financeiroApi } from '../../services/http/financeiro-api';
import { formatCurrencyBRL } from '../../shared/currency';
import { currentMonthIso, formatDateBR, monthRange, todayIso } from '../../shared/date';
import { downloadRichExport, type RichColumn } from '../../shared/export/richExport';
import { openPrintReport, type PrintColumn } from '../../shared/export/printReport';
import { openMobilePrintReport } from '../../shared/export/printReportMobile';
import { prefersCompactReport } from '../../shared/export/prefersCompactReport';
import { STYLE } from '../../shared/export/workbook';
import { fetchAllRows } from '../../shared/export/exportListing';
import type { ContaPagarResumo, ContaReceberResumo } from '../../types/financeiro';
import { COMPACT_VIEWPORT_QUERY, useMediaQuery } from '../../hooks/useMediaQuery';
import { formatDayHeader } from '../../components/data/mobile-day-groups';

const getCurrentMonth = currentMonthIso;

function monthToRange(mes: string): { dataInicial: string; dataFinal: string } {
  const { start, end } = monthRange(mes);
  return { dataInicial: start, dataFinal: end };
}

function formatMonthLabel(mes: string) {
  const [year, month] = mes.split('-').map(Number);
  if (!year || !month) return mes;
  // "dezembro de 2026" → "Dezembro de 2026" (o `capitalize` do CSS gerava "Dezembro De 2026").
  const label = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date(year, month - 1, 1));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function addMonths(mes: string, delta: number): string {
  const [year, month] = mes.split('-').map(Number);
  const date = new Date(year, month - 1 + delta, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

type AgendaItem = {
  id: string;
  tipo: 'ContaPagar' | 'ContaReceber';
  descricao: string;
  pessoaNome: string;
  dataVencimento: string;
  valor: number;
  /** Quanto ainda falta liquidar (0 para liquidadas). */
  emAberto: number;
  statusCodigo: string;
  statusNome: string;
};

function saldoEmAberto(conta: { statusCodigo: string; valorLiquido: number; valorPago?: number | null }) {
  if (conta.statusCodigo === 'LIQUIDADA') return 0;
  return Math.max(0, Math.round((conta.valorLiquido - (conta.valorPago ?? 0)) * 100) / 100);
}

function statusTone(status: string): { bg: string; text: string; border: string } {
  switch (status) {
    case 'LIQUIDADA': return { bg: 'bg-primary/10', text: 'text-primary', border: 'border-primary/20' };
    case 'VENCIDA': return { bg: 'bg-error/10', text: 'text-error', border: 'border-error/20' };
    case 'PARCIAL': return { bg: 'bg-warning/10', text: 'text-warning', border: 'border-warning/20' };
    default: return { bg: 'bg-on-surface/5', text: 'text-on-surface-variant', border: 'border-on-surface/10' };
  }
}

function AgendaItemCard({ item, onClick }: { item: AgendaItem; onClick: () => void }) {
  const isDespesa = item.tipo === 'ContaPagar';
  const tone = statusTone(item.statusCodigo);

  return (
    <button
      onClick={onClick}
      className="w-full text-left group flex items-center gap-4 p-4 bg-surface-container-low hover:bg-surface-container rounded-2xl border border-on-surface/5 hover:border-primary/20 transition-all duration-200"
    >
      <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 border ${
        isDespesa ? 'bg-error/10 border-error/20' : 'bg-primary/10 border-primary/20'
      }`}>
        <span
          className={`material-symbols-outlined text-sm ${isDespesa ? 'text-error' : 'text-primary'}`}
          style={{ fontVariationSettings: "'FILL' 1" }}
        >
          {isDespesa ? 'payments' : 'call_received'}
        </span>
      </div>

      <div className="flex-1 min-w-0">
        <p className="text-sm font-bold text-on-surface group-hover:text-primary transition-colors truncate">
          {item.descricao}
        </p>
        <p className="text-[10px] text-on-surface-variant mt-0.5 truncate">
          {item.pessoaNome}
        </p>
      </div>

      <div className="flex flex-col items-end gap-1.5 shrink-0">
        <span className={`text-sm font-headline font-extrabold ${isDespesa ? 'text-error' : 'text-primary'}`}>
          {isDespesa ? '- ' : '+ '}{formatCurrencyBRL(item.valor)}
        </span>
        <span className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${tone.bg} ${tone.text} ${tone.border}`}>
          {item.statusNome}
        </span>
      </div>
    </button>
  );
}

export function AgendaPage() {
  const compacto = useMediaQuery(COMPACT_VIEWPORT_QUERY);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const mesParam = searchParams.get('mes');
  const [mes, setMes] = useState<string>(mesParam || getCurrentMonth());

  useEffect(() => {
    if (mesParam && mesParam !== mes) {
      setMes(mesParam);
    }
  }, [mesParam]); // eslint-disable-line react-hooks/exhaustive-deps

  const { dataInicial, dataFinal } = useMemo(() => monthToRange(mes), [mes]);

  const { data: contasPagarData, isLoading: loadingPagar, isError: erroPagar, refetch: refetchPagar } = useQuery({
    queryKey: ['agenda', 'contas-pagar', dataInicial, dataFinal],
    // Todas as páginas do mês: os totais e o calendário não podem parar nas primeiras 300 contas.
    queryFn: async () => ({ items: await fetchAllRows(financeiroApi.contasPagar.listar, { page: 1, pageSize: 200, search: '', dataInicial, dataFinal }) }),
    staleTime: 60_000
  });

  const { data: contasReceberData, isLoading: loadingReceber, isError: erroReceber, refetch: refetchReceber } = useQuery({
    queryKey: ['agenda', 'contas-receber', dataInicial, dataFinal],
    queryFn: async () => ({ items: await fetchAllRows(financeiroApi.contasReceber.listar, { page: 1, pageSize: 200, search: '', dataInicial, dataFinal }) }),
    staleTime: 60_000
  });

  const isLoading = loadingPagar || loadingReceber;
  // UX-W-05: com uma das fontes fora, totais e "nenhum lançamento" seriam falsos.
  const hasError = erroPagar || erroReceber;
  const money = (value: number) => (hasError ? '—' : formatCurrencyBRL(value));

  const items = useMemo<AgendaItem[]>(() => {
    const pagar: AgendaItem[] = (contasPagarData?.items ?? []).filter((c: ContaPagarResumo) => c.statusCodigo !== 'CANCELADA').map((c: ContaPagarResumo) => ({
      id: c.id,
      tipo: 'ContaPagar',
      descricao: c.descricao,
      pessoaNome: c.recebedorNome,
      dataVencimento: c.dataVencimento,
      valor: c.valorLiquido,
      emAberto: saldoEmAberto(c),
      statusCodigo: c.statusCodigo,
      statusNome: c.statusNome
    }));
    const receber: AgendaItem[] = (contasReceberData?.items ?? []).filter((c: ContaReceberResumo) => c.statusCodigo !== 'CANCELADA').map((c: ContaReceberResumo) => ({
      id: c.id,
      tipo: 'ContaReceber',
      descricao: c.descricao,
      pessoaNome: c.pagadorNome ?? '',
      dataVencimento: c.dataVencimento,
      valor: c.valorLiquido,
      emAberto: saldoEmAberto(c),
      statusCodigo: c.statusCodigo,
      statusNome: c.statusNome
    }));
    return [...pagar, ...receber].sort((a, b) => a.dataVencimento.localeCompare(b.dataVencimento));
  }, [contasPagarData, contasReceberData]);

  const grouped = useMemo<Map<string, AgendaItem[]>>(() => {
    const map = new Map<string, AgendaItem[]>();
    for (const item of items) {
      const key = item.dataVencimento;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(item);
    }
    return map;
  }, [items]);

  const totais = useMemo(() => {
    // "Total do mês" inclui o que já foi liquidado; "em aberto" é só o que ainda falta (BUG-44).
    const soma = (tipo: AgendaItem['tipo'], campo: 'valor' | 'emAberto') =>
      items.filter((i) => i.tipo === tipo).reduce((s, i) => s + i[campo], 0);
    const aPagar = soma('ContaPagar', 'valor');
    const aReceber = soma('ContaReceber', 'valor');
    const aPagarEmAberto = soma('ContaPagar', 'emAberto');
    const aReceberEmAberto = soma('ContaReceber', 'emAberto');
    return { aPagar, aReceber, saldo: aReceber - aPagar, aPagarEmAberto, aReceberEmAberto, saldoEmAberto: aReceberEmAberto - aPagarEmAberto };
  }, [items]);

  const handleMonthChange = useCallback((newMes: string) => {
    setMes(newMes);
    setSearchParams({ mes: newMes });
  }, [setSearchParams]);

  const richExportColumns: RichColumn<AgendaItem>[] = [
    { header: 'Tipo', value: (r) => r.tipo === 'ContaReceber' ? 'Receita' : 'Despesa', cellStyle: STYLE.DATA_TEXT, width: 12 },
    { header: 'Descrição', value: (r) => r.descricao, cellStyle: STYLE.DATA_TEXT, width: 36 },
    { header: 'Pessoa', value: (r) => r.pessoaNome, cellStyle: STYLE.DATA_TEXT, width: 24 },
    { header: 'Vencimento', value: (r) => formatDateBR(r.dataVencimento), cellStyle: STYLE.DATA_TEXT, width: 14 },
    { header: 'Valor (R$)', value: (r) => r.tipo === 'ContaReceber' ? r.valor : -r.valor, cellStyle: STYLE.DATA_CURRENCY, totalValue: (rows) => rows.reduce((s, r) => s + (r.tipo === 'ContaReceber' ? r.valor : -r.valor), 0), width: 14 },
    { header: 'Status', value: (r) => r.statusNome, cellStyle: STYLE.DATA_TEXT, width: 12 },
  ];

  const printColumns: PrintColumn<AgendaItem>[] = [
    { header: 'Tipo', value: (r) => r.tipo === 'ContaReceber' ? 'Receita' : 'Despesa' },
    { header: 'Descrição', value: (r) => r.descricao },
    { header: 'Pessoa', value: (r) => r.pessoaNome },
    { header: 'Vencimento', value: (r) => formatDateBR(r.dataVencimento) },
    { header: 'Valor (R$)', value: (r) => (r.tipo === 'ContaReceber' ? '+' : '-') + formatCurrencyBRL(r.valor), align: 'right' },
    { header: 'Status', value: (r) => r.statusNome },
  ];

  function handleXlsxExport() {
    downloadRichExport({ title: `Agenda — ${formatMonthLabel(mes)}`, filename: 'agenda', sheetName: 'Agenda', columns: richExportColumns, rows: items, showTotals: true });
  }

  function handlePdfExport() {
    if (prefersCompactReport()) {
      openMobilePrintReport({
        title: `Agenda — ${formatMonthLabel(mes)}`,
        rows: items,
        dateValue: (r) => r.dataVencimento,
        descriptionValue: (r) => r.descricao,
        subtitleValue: (r) => r.pessoaNome,
        signedValue: (r) => r.tipo === 'ContaReceber' ? r.valor : -r.valor,
      });
    } else {
      openPrintReport({
        title: `Agenda — ${formatMonthLabel(mes)}`,
        summary: [
          { label: 'A pagar', value: formatCurrencyBRL(totais.aPagar), type: 'neg' },
          { label: 'A receber', value: formatCurrencyBRL(totais.aReceber), type: 'pos' },
          { label: 'Saldo', value: formatCurrencyBRL(totais.saldo), type: totais.saldo >= 0 ? 'pos' : 'neg' },
        ],
        columns: printColumns, rows: items, showTotals: false,
        groupByDate: true,
        dateValue: (r) => r.dataVencimento,
        signedValue: (r) => r.tipo === 'ContaReceber' ? r.valor : -r.valor,
      });
    }
  }

  const today = todayIso();

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-headline font-extrabold text-on-surface">
            {formatMonthLabel(mes)}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => handleMonthChange(addMonths(mes, -1))}
            className="w-11 h-11 lg:w-9 lg:h-9 shrink-0 flex items-center justify-center rounded-xl bg-surface-container hover:bg-surface-container-high border border-on-surface/5 text-on-surface-variant hover:text-on-surface transition-all"
            aria-label="Mês anterior"
          >
            <span className="material-symbols-outlined text-lg">chevron_left</span>
          </button>

          <div className="min-w-0 flex-1 sm:w-[180px] sm:flex-none">
            <DateInput
              compact
              mode="month"
              ariaLabel="Mês da agenda"
              value={mes}
              onChange={(v) => handleMonthChange(v || getCurrentMonth())}
            />
          </div>

          <button
            onClick={() => handleMonthChange(addMonths(mes, 1))}
            className="w-11 h-11 lg:w-9 lg:h-9 shrink-0 flex items-center justify-center rounded-xl bg-surface-container hover:bg-surface-container-high border border-on-surface/5 text-on-surface-variant hover:text-on-surface transition-all"
            aria-label="Próximo mês"
          >
            <span className="material-symbols-outlined text-lg">chevron_right</span>
          </button>

          <button
            onClick={() => handleMonthChange(getCurrentMonth())}
            className="px-3 h-11 lg:h-9 rounded-xl bg-surface-container hover:bg-surface-container-high border border-on-surface/5 text-xs font-bold text-on-surface-variant hover:text-on-surface transition-all uppercase tracking-wider"
          >
            Hoje
          </button>

          {items.length > 0 && (
            <>
              <button
                onClick={handleXlsxExport}
                className="px-3 h-11 lg:h-9 rounded-xl bg-surface-container hover:bg-surface-container-high border border-on-surface/5 text-xs font-bold text-on-surface-variant hover:text-on-surface transition-all uppercase tracking-wider"
              >
                XLSX
              </button>
              <button
                onClick={handlePdfExport}
                className="px-3 h-11 lg:h-9 rounded-xl bg-surface-container hover:bg-surface-container-high border border-on-surface/5 text-xs font-bold text-on-surface-variant hover:text-on-surface transition-all uppercase tracking-wider"
              >
                PDF
              </button>
            </>
          )}
        </div>
      </div>

      {/* Totalizadores */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <SummaryCard label="Total do mês a pagar" value={money(totais.aPagar)} accent="error" footer={`Em aberto: ${money(totais.aPagarEmAberto)}`} />
        <SummaryCard label="Total do mês a receber" value={money(totais.aReceber)} accent="primary" footer={`Em aberto: ${money(totais.aReceberEmAberto)}`} />
        <SummaryCard
          label="Saldo do mês"
          value={money(totais.saldo)}
          accent={hasError ? 'muted' : totais.saldo >= 0 ? 'primary' : 'error'}
          footer={`Em aberto: ${money(totais.saldoEmAberto)}`}
          highlight
        />
      </div>

      {/* Agenda / Timeline */}
      {hasError ? (
        <PageState
          state="error"
          title="Não foi possível carregar a agenda"
          subtitle="Verifique a conexão e tente de novo. Os totais acima ficam indisponíveis até lá."
          actionLabel="Tentar novamente"
          onAction={() => {
            if (erroPagar) void refetchPagar();
            if (erroReceber) void refetchReceber();
          }}
        />
      ) : isLoading && !items.length ? (
        <PageState state="loading" title="Carregando agenda" />
      ) : items.length === 0 ? (
        <PageState
          state="empty"
          title="Nenhum lançamento neste mês"
          subtitle="Não há contas a pagar ou receber com vencimento no período selecionado."
        />
      ) : (
        <div className="space-y-6">
          {[...grouped.entries()].map(([date, dayItems]) => {
            const isToday = date === today;
            const [ano, mesN, dia] = date.split('-').map(Number);
            const weekDay = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' }).format(new Date(ano, mesN - 1, dia));
            const diaStr = String(dia).padStart(2, '0');
            const totalDia = dayItems.reduce((s, i) => (i.tipo === 'ContaReceber' ? s + i.valor : s - i.valor), 0);

            const abrir = (item: (typeof dayItems)[number]) => navigate(`/${item.tipo === 'ContaPagar' ? 'contas-pagar' : 'contas-receber'}/${item.id}`);
            if (compacto) {
              // Celular: cabeçalho fixo do dia ("QUI, 10 DEZ") e cards de largura total, sem bloco de data.
              const atrasado = date < today;
              return (
                <section key={date} aria-label={formatDayHeader(date)} data-testid="agenda-dia" className="-mt-3">
                  <h3 className={`sticky top-(--shell-header-h) z-10 m-0 flex items-center gap-1.5 bg-surface/95 px-1 pb-1 pt-3 text-[11px] font-black tracking-widest backdrop-blur ${isToday ? 'text-primary' : atrasado ? 'text-error' : 'text-on-surface-variant'}`}>
                    {isToday ? 'HOJE · ' : ''}{formatDayHeader(date)}
                    <span className={`ml-auto tracking-normal ${totalDia >= 0 ? 'text-primary' : 'text-error'}`}>{totalDia >= 0 ? '+' : ''}{formatCurrencyBRL(totalDia)}</span>
                  </h3>
                  <div className="space-y-2">
                    {dayItems.map((item) => <AgendaItemCard key={item.id} item={item} onClick={() => abrir(item)} />)}
                  </div>
                </section>
              );
            }

            return (
              <div key={date} className="flex gap-4 sm:gap-6">
                {/* Data lateral */}
                <div className="flex flex-col items-center pt-1 w-12 sm:w-16 shrink-0">
                  <span className={`text-[10px] font-bold uppercase tracking-wider ${isToday ? 'text-primary' : 'text-on-surface-variant'}`}>
                    {weekDay}
                  </span>
                  <span className={`text-2xl font-headline font-extrabold leading-none mt-0.5 ${isToday ? 'text-primary' : 'text-on-surface'}`}>
                    {diaStr}
                  </span>
                  {isToday && (
                    <span className="w-1.5 h-1.5 rounded-full bg-primary mt-1" />
                  )}
                </div>

                {/* Linha + itens */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-3">
                    <div className="h-px flex-1 bg-outline-variant/20" />
                    <span className={`text-[10px] font-bold px-2 ${totalDia >= 0 ? 'text-primary' : 'text-error'}`}>
                      {totalDia >= 0 ? '+' : ''}{formatCurrencyBRL(totalDia)}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {dayItems.map((item) => (
                      <AgendaItemCard
                        key={item.id}
                        item={item}
                        onClick={() => {
                          const route = item.tipo === 'ContaPagar' ? 'contas-pagar' : 'contas-receber';
                          navigate(`/${route}/${item.id}`);
                        }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default AgendaPage;
