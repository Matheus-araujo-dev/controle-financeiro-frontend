import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { PlusOutlined } from '@ant-design/icons';
import { AppDataTable, type TableColumnsType } from '../../components/data/AppDataTable';
import { StatusBadge } from '../../components/data/StatusBadge';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { PageState } from '../../components/states/PageState';
import { Button } from '../../components/ui/Button';
import { conciliacoesApi } from '../../services/http/conciliacoes-api';
import { formatDateBR } from '../../shared/date';
import type { ConciliacaoResumo } from '../../types/conciliacao';
import { NovaConciliacaoModal } from './NovaConciliacaoModal';

function statusTag(status: string) {
  if (status === 'Concluida') return <StatusBadge label="Concluída" tone="success" />;
  if (status === 'EmAndamento') return <StatusBadge label="Em andamento" tone="info" />;
  return <StatusBadge label="Pendente" tone="warning" />;
}

const columns: TableColumnsType<ConciliacaoResumo> = [
  {
    title: 'Arquivo',
    dataIndex: 'nomeArquivo',
    key: 'nomeArquivo',
    mobileRole: 'title'
  },
  {
    title: 'Conta bancária',
    dataIndex: 'contaBancariaNome',
    key: 'contaBancariaNome',
    mobileRole: 'subtitle'
  },
  {
    title: 'Período',
    key: 'periodo',
    render: (_value, record) =>
      `${formatDateBR(record.periodoInicio)} – ${formatDateBR(record.periodoFim)}`,
    // No card do celular o período vai como subtítulo; o bloco de data (estreito) mostra a importação.
    mobileRole: 'subtitle'
  },
  {
    title: 'Total itens',
    dataIndex: 'totalItens',
    key: 'totalItens',
    width: 110
  },
  {
    title: 'Conciliados',
    dataIndex: 'itensConciliados',
    key: 'itensConciliados',
    width: 120
  },
  {
    title: 'Status',
    dataIndex: 'status',
    key: 'status',
    width: 140,
    render: (_value, record) => statusTag(record.status),
    mobileRole: 'status'
  },
  {
    title: 'Data',
    dataIndex: 'dataCriacao',
    key: 'dataCriacao',
    width: 140,
    render: (_value, record) => formatDateBR(record.dataCriacao),
    mobileRole: 'date'
  }
];

export default function ConciliacaoListPage() {
  const navigate = useNavigate();
  const [modalOpen, setModalOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [busca, setBusca] = useState('');
  const search = useDebouncedValue(busca.trim(), 300);

  // PERF-08: paginação e busca no servidor; a página anterior fica na tela enquanto a próxima carrega.
  const { data, isLoading, error } = useQuery({
    queryKey: ['conciliacoes', page, pageSize, search],
    queryFn: () => conciliacoesApi.listar({ page, pageSize, search }),
    placeholderData: keepPreviousData,
    staleTime: 30_000
  });

  if (isLoading) return <PageState state="loading" />;

  if (error) {
    return (
      <PageState
        state="error"
        title="Erro ao carregar conciliações"
        subtitle={error instanceof Error ? error.message : 'Erro desconhecido'}
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* O título vem do cabeçalho do app (UX-M-08); aqui só a ação principal. */}
      <div className="flex items-center justify-end">
        <Button onClick={() => setModalOpen(true)}>
          <PlusOutlined /> Nova conciliação
        </Button>
      </div>

      <p className="text-sm text-on-surface-variant">Conciliações bancárias do espaço, das mais recentes para as mais antigas.</p>
      <div className="relative max-w-md">
        <span aria-hidden="true" className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant">search</span>
        <input
          type="search"
          aria-label="Buscar por nome do arquivo"
          placeholder="Buscar por nome do arquivo"
          value={busca}
          onChange={(event) => {
            setBusca(event.target.value);
            setPage(1);
          }}
          enterKeyHint="search"
          className="h-control w-full rounded-control border border-on-surface/10 bg-surface-container pl-10 pr-4 text-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary/50 focus:outline-none"
        />
      </div>
      <AppDataTable<ConciliacaoResumo>
        columns={columns}
        dataSource={data?.items ?? []}
        rowKey="id"
        onRowClick={(record) => navigate(`/conciliacoes/${record.id}`)}
        pagination={{
          current: page,
          pageSize,
          total: data?.totalCount ?? 0,
          onChange: (p, ps) => {
            setPage(p);
            setPageSize(ps);
          }
        }}
      />

      <NovaConciliacaoModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSuccess={() => {
          setModalOpen(false);
        }}
      />
    </div>
  );
}
