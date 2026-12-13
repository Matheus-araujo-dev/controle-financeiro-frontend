import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Tag } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { AppDataTable, type TableColumnsType } from '../../components/data/AppDataTable';
import { PageState } from '../../components/states/PageState';
import { Button } from '../../components/ui/Button';
import { conciliacoesApi } from '../../services/http/conciliacoes-api';
import { formatDateBR } from '../../shared/date';
import type { ConciliacaoResumo } from '../../types/conciliacao';
import { NovaConciliacaoModal } from './NovaConciliacaoModal';

function statusTag(status: string) {
  if (status === 'Concluida') return <Tag color="green">Concluida</Tag>;
  if (status === 'EmAndamento') return <Tag color="blue">Em andamento</Tag>;
  return <Tag color="orange">Pendente</Tag>;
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

  const { data, isLoading, error } = useQuery({
    queryKey: ['conciliacoes', page, pageSize],
    queryFn: () => conciliacoesApi.listar({ page, pageSize }),
    staleTime: 30_000
  });

  if (isLoading) return <PageState state="loading" />;

  if (error) {
    return (
      <PageState
        state="error"
        title="Erro ao carregar conciliacoes"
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
