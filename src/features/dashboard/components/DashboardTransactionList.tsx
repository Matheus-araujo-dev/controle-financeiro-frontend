import { EyeOutlined } from '@ant-design/icons';
import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { enumLabel, NATUREZA_MOVIMENTACAO_LABELS } from '../../../shared/enum-labels';
import { AppDataTable, type TableColumnsType } from '../../../components/data/AppDataTable';
import { Button } from '../../../components/ui/Button';
import { IconActionButton } from '../../../components/data/IconActionButton';
import { formatCurrencyBRL } from '../../../shared/currency';
import { formatDateBR } from '../../../shared/date';
import { DashboardMovimentacaoResumo } from '../../../types/dashboard';

interface DashboardTransactionListProps {
  movimentacoes: DashboardMovimentacaoResumo[];
  onViewAll?: () => void;
}

export const DashboardTransactionList: React.FC<DashboardTransactionListProps> = ({
  movimentacoes,
  onViewAll
}) => {
  const navigate = useNavigate();
  const [filtro, setFiltro] = useState('');
  const termo = filtro.trim().toLocaleLowerCase('pt-BR');
  const visiveis = useMemo(
    () =>
      termo
        ? movimentacoes.filter((m) =>
            [m.observacaoResumida ?? 'Movimentação financeira', m.natureza, m.tipo]
              .some((texto) => String(texto).toLocaleLowerCase('pt-BR').includes(termo))
          )
        : movimentacoes,
    [movimentacoes, termo]
  );

  const columns: TableColumnsType<DashboardMovimentacaoResumo> = [
    {
      title: 'Data',
      dataIndex: 'dataMovimentacao',
      key: 'dataMovimentacao',
      sorter: false,
      mobileRole: 'date',
      render: (value) => <span className="text-on-surface-variant">{formatDateBR(String(value))}</span>
    },
    {
      title: 'Descrição',
      dataIndex: 'observacaoResumida',
      key: 'observacaoResumida',
      sorter: false,
      mobileRole: 'title',
      render: (value: string | null) => <span className="font-medium">{value ?? 'Movimentação financeira'}</span>
    },
    {
      title: 'Categoria',
      dataIndex: 'natureza',
      key: 'natureza',
      sorter: false,
      mobileRole: 'subtitle',
      render: (value) => (
        <span className="inline-flex items-center rounded-lg bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">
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
      mobileRole: 'value',
      render: (value, record) => (
        <span className={`font-bold ${record.tipo === 'Entrada' ? 'text-primary' : 'text-error'}`}>
          {record.tipo === 'Entrada' ? '+' : '-'} {formatCurrencyBRL(Number(value))}
        </span>
      )
    },
    {
      title: 'Ações',
      key: 'acoes',
      align: 'right',
      width: 100,
      // No card (celular/coluna estreita) o card inteiro abre o detalhe; o ícone sobrava sozinho.
      mobileRole: 'hidden',
      render: (_value, record) => (
        <IconActionButton label="Detalhar" icon={<EyeOutlined />} href={`/movimentacoes/${record.id}`} />
      )
    }
  ];

  return (
    <div className="overflow-hidden flex flex-col bg-surface-container-low rounded-2xl border border-on-surface/6">
      <div className="px-6 py-4 flex flex-wrap gap-2 justify-between items-center border-b border-outline-variant/10">
        <h3 className="text-lg font-headline font-bold">Lançamentos Recentes</h3>
        <div className="flex gap-2">
          <div className="relative group">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-sm group-focus-within:text-primary transition-colors">
              search
            </span>
            <input
              aria-label="Filtrar lançamentos recentes"
              value={filtro}
              onChange={(e) => setFiltro(e.target.value)}
              className="bg-surface-container-low border-none text-xs rounded-lg pl-9 pr-4 py-2 w-48 focus:ring-1 focus:ring-primary/40 outline-none transition-all"
              placeholder="Filtrar..."
              type="text"
            />
          </div>
        </div>
      </div>

      <div className="max-h-[480px] overflow-auto">
      <AppDataTable
        rowKey="id"
        columns={columns}
        dataSource={visiveis}
        pagination={false}
        onRowClick={(record) => navigate(`/movimentacoes/${record.id}`)}
      />
      </div>

      <div className="p-4 border-t border-outline-variant/5 flex justify-center">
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
