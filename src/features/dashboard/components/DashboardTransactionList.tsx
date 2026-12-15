import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  CreditCardOutlined,
  DollarCircleOutlined,
  EyeOutlined,
  FileTextOutlined,
  SwapOutlined
} from '@ant-design/icons';
import React, { useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { enumLabel, NATUREZA_MOVIMENTACAO_LABELS } from '../../../shared/enum-labels';
import { AppDataTable, type AppMobileList, type TableColumnsType } from '../../../components/data/AppDataTable';
import { Button } from '../../../components/ui/Button';
import { IconActionButton } from '../../../components/data/IconActionButton';
import { formInlineFieldClass } from '../../../components/forms/FormPrimitives';
import { formatCurrencyBRL } from '../../../shared/currency';
import { formatDateBR } from '../../../shared/date';
import type { DashboardMovimentacaoResumo } from '../../../types/dashboard';
import { useInCollapsibleSection } from './DashboardCollapsibleSection';
import { agruparTransferencias, type LinhaLancamento } from '../dashboard-transferencias';

interface DashboardTransactionListProps {
  movimentacoes: DashboardMovimentacaoResumo[];
  onViewAll?: () => void;
}

const TITULO_PADRAO = 'Movimentação financeira';

function descritor(item: LinhaLancamento): { icon: ReactNode; label: string; tom: string } {
  if (item.transferencia) return { icon: <SwapOutlined />, label: 'Transferência entre contas', tom: 'bg-on-surface/6 text-on-surface-variant' };
  if (item.faturaCartaoId) return { icon: <CreditCardOutlined />, label: 'Fatura do cartão', tom: 'bg-secondary/15 text-secondary' };
  if (item.contaReceberId) return { icon: <DollarCircleOutlined />, label: 'Conta a receber', tom: 'bg-primary/12 text-primary' };
  if (item.contaPagarId) return { icon: <FileTextOutlined />, label: 'Conta a pagar', tom: 'bg-on-surface/6 text-on-surface-variant' };
  if (item.tipo === 'Entrada') return { icon: <ArrowDownOutlined />, label: 'Entrada avulsa', tom: 'bg-primary/12 text-primary' };
  return { icon: <ArrowUpOutlined />, label: 'Saída avulsa', tom: 'bg-on-surface/6 text-on-surface-variant' };
}

function Valor({ item }: { item: LinhaLancamento }) {
  const valor = formatCurrencyBRL(Math.abs(item.valor));
  if (item.transferencia) {
    return (
      <span aria-label={`transferência de ${valor}`} className="whitespace-nowrap text-sm font-bold tabular-nums text-on-surface-variant">
        {valor}
      </span>
    );
  }
  const entrada = item.tipo === 'Entrada';
  return (
    <span
      aria-label={`${entrada ? 'entrada' : 'saída'} de ${valor}`}
      className={`whitespace-nowrap text-sm font-bold tabular-nums ${entrada ? 'text-primary' : 'text-on-surface'}`}
    >
      {entrada ? '+' : '−'}{valor}
    </span>
  );
}

function NaturezaPill({ natureza }: { natureza: string }) {
  // "Realizada" é o normal: o rótulo só aparece quando foge disso (Prevista, Econômica).
  if (natureza === 'Realizada') return null;
  return (
    <span className="rounded-full bg-warning/12 px-1.5 py-px text-[10px] font-semibold text-warning">
      {enumLabel(NATUREZA_MOVIMENTACAO_LABELS, natureza)}
    </span>
  );
}

function ExtratoItem({ item }: { item: LinhaLancamento }) {
  const d = descritor(item);
  const titulo = item.observacaoResumida?.trim() || d.label;
  const subtitulo = [formatDateBR(item.dataMovimentacao), item.observacaoResumida?.trim() ? d.label : null].filter(Boolean).join(' · ');
  return (
    <>
      <span aria-hidden="true" className={`flex size-10 shrink-0 items-center justify-center rounded-full text-base ${d.tom}`}>
        {d.icon}
      </span>
      <div className="min-w-0 flex-1">
        <span className="line-clamp-2 text-sm font-semibold leading-snug text-on-surface">{titulo}</span>
        <span className="mt-0.5 block truncate text-xs leading-snug text-on-surface-variant">{subtitulo}</span>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-0.5 pl-1">
        <Valor item={item} />
        <NaturezaPill natureza={item.natureza} />
      </div>
    </>
  );
}

const extratoMobileList: AppMobileList<LinhaLancamento> = {
  renderItem: (item) => <ExtratoItem item={item} />
};

export const DashboardTransactionList: React.FC<DashboardTransactionListProps> = ({
  movimentacoes,
  onViewAll
}) => {
  const navigate = useNavigate();
  const inCollapsible = useInCollapsibleSection();
  const [filtro, setFiltro] = useState('');
  const termo = filtro.trim().toLocaleLowerCase('pt-BR');
  const linhas = useMemo(() => agruparTransferencias(movimentacoes), [movimentacoes]);
  const visiveis = useMemo(
    () =>
      termo
        ? linhas.filter((m) =>
            [m.observacaoResumida ?? TITULO_PADRAO, descritor(m).label, enumLabel(NATUREZA_MOVIMENTACAO_LABELS, m.natureza)]
              .some((texto) => String(texto).toLocaleLowerCase('pt-BR').includes(termo))
          )
        : linhas,
    [linhas, termo]
  );

  const columns: TableColumnsType<LinhaLancamento> = [
    {
      title: 'Data',
      dataIndex: 'dataMovimentacao',
      key: 'dataMovimentacao',
      sorter: false,
      render: (value) => <span className="text-on-surface-variant">{formatDateBR(String(value))}</span>
    },
    {
      title: 'Descrição',
      dataIndex: 'observacaoResumida',
      key: 'observacaoResumida',
      sorter: false,
      render: (value: string | null, record) => {
        const d = descritor(record);
        return (
          <span className="flex min-w-0 items-center gap-2">
            <span aria-hidden="true" className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs ${d.tom}`}>{d.icon}</span>
            <span className="line-clamp-2 font-medium">{value?.trim() || (record.transferencia ? d.label : TITULO_PADRAO)}</span>
          </span>
        );
      }
    },
    {
      title: 'Natureza',
      dataIndex: 'natureza',
      key: 'natureza',
      sorter: false,
      render: (value) => (
        <span className="inline-flex items-center rounded-lg bg-on-surface/5 px-2 py-0.5 text-xs font-semibold text-on-surface-variant">
          {enumLabel(NATUREZA_MOVIMENTACAO_LABELS, String(value))}
        </span>
      )
    },
    {
      title: 'Valor',
      dataIndex: 'valor',
      key: 'valor',
      sorter: false,
      align: 'right',
      render: (_value, record) => <Valor item={record} />
    },
    {
      title: 'Ações',
      key: 'acoes',
      align: 'right',
      width: 100,
      render: (_value, record) => (
        <IconActionButton label="Detalhar" icon={<EyeOutlined />} href={`/movimentacoes/${record.id}`} />
      )
    }
  ];

  return (
    <div className="overflow-hidden flex flex-col bg-surface-container-low rounded-2xl border border-on-surface/6">
      <div className={`px-6 py-4 flex flex-wrap gap-2 justify-between items-center border-b border-outline-variant/10 ${inCollapsible ? 'max-md:px-3 max-md:py-3' : ''}`}>
        <h3 className={`text-lg font-headline font-bold ${inCollapsible ? 'max-md:sr-only' : ''}`}>Lançamentos Recentes</h3>
        <div className="relative group max-md:w-full">
          <span className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-sm group-focus-within:text-primary transition-colors">
            search
          </span>
          <input
            aria-label="Filtrar lançamentos recentes"
            value={filtro}
            onChange={(e) => setFiltro(e.target.value)}
            className={`${formInlineFieldClass} !h-9 !pl-9 md:w-56`}
            placeholder="Filtrar..."
            type="search"
          />
        </div>
      </div>

      {/* A tabela já está dentro deste cartão: sem a moldura própria (evita cartão dentro de cartão). */}
      <div className="max-h-[480px] overflow-auto [&_.listing-table]:rounded-none [&_.listing-table]:border-0">
        <AppDataTable
          rowKey="id"
          columns={columns}
          dataSource={visiveis}
          pagination={false}
          mobileList={extratoMobileList}
          onRowClick={(record) => navigate(`/movimentacoes/${record.id}`)}
        />
      </div>

      <div className="p-3 md:p-4 border-t border-outline-variant/5 flex justify-center">
        <Button
          onClick={onViewAll}
          variant="ghost"
          size="sm"
          icon={<span className="material-symbols-outlined text-sm">history</span>}
        >
          Ver histórico completo
        </Button>
      </div>
    </div>
  );
};
