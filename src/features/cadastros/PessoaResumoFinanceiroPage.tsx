import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { Card, Tag } from 'antd';
import { AppDataTable, type TableColumnsType } from '../../components/data/AppDataTable';
import { PageState } from '../../components/states/PageState';
import { Button } from '../../components/ui/Button';
import { pessoasApi, type ContaRecenteResumo } from '../../services/http/pessoas-api';
import { formatCurrencyBRL } from '../../shared/currency';
import { formatDateBR } from '../../shared/date';
import { pluralize } from '../../shared/format';

function tipoTag(tipo: ContaRecenteResumo['tipo']) {
  if (tipo === 'ContaPagar') return <Tag color="red">A pagar</Tag>;
  return <Tag color="green">A receber</Tag>;
}

const columns: TableColumnsType<ContaRecenteResumo> = [
  {
    title: 'Tipo',
    dataIndex: 'tipo',
    key: 'tipo',
    width: 120,
    render: (_value, record) => tipoTag(record.tipo)
  },
  {
    title: 'Descrição',
    dataIndex: 'descricao',
    key: 'descricao'
  },
  {
    title: 'Valor',
    dataIndex: 'valor',
    key: 'valor',
    width: 150,
    render: (_value, record) => formatCurrencyBRL(record.valor)
  },
  {
    title: 'Vencimento',
    dataIndex: 'dataVencimento',
    key: 'dataVencimento',
    width: 140,
    render: (_value, record) => formatDateBR(record.dataVencimento)
  },
  {
    title: 'Status',
    dataIndex: 'status',
    key: 'status',
    width: 130
  }
];

type SummaryCardProps = {
  title: string;
  value: number;
  color?: string;
};

function SummaryCard({ title, value, color }: SummaryCardProps) {
  return (
    <Card size="small" className="flex-1 min-w-[200px]">
      <p className="text-sm text-on-surface-variant mb-1">{title}</p>
      <p className={`text-xl font-bold ${color ?? 'text-on-surface'}`}>
        {formatCurrencyBRL(value)}
      </p>
    </Card>
  );
}

export function PessoaResumoFinanceiroPage() {
  const { id } = useParams<{ id: string }>();

  const { data, isLoading, error } = useQuery({
    queryKey: ['pessoas', 'resumo-financeiro', id],
    queryFn: () => {
      if (!id) throw new Error('Pessoa não informada.');
      return pessoasApi.obterResumoFinanceiro(id);
    },
    enabled: !!id,
    staleTime: 30_000
  });

  if (isLoading) return <PageState state="loading" />;

  if (error || !data) {
    return (
      <PageState
        state="error"
        title="Erro ao carregar resumo"
        subtitle={error instanceof Error ? error.message : 'Erro desconhecido'}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* O título "Resumo financeiro" já está no cabeçalho do app (UX-M-08); aqui, de quem é. */}
        <p className="font-headline text-lg font-bold text-on-surface">{data.nome?.trim() || 'Pessoa sem nome'}</p>
        <Button to={`/pessoas/${id}`} variant="secondary">
          Voltar ao cadastro
        </Button>
      </div>
      {/* API-13: a API soma contas a pagar em que a pessoa é RECEBEDORA e contas a receber em que é PAGADORA. */}
      <p className="text-sm text-on-surface-variant">
        A pagar: {pluralize(data.quantidadeContasPagar, 'conta', 'contas')} em que a pessoa é recebedora · A receber: {pluralize(data.quantidadeContasReceber, 'conta', 'contas')} em que a pessoa é pagadora.
      </p>

      <div className="flex flex-wrap gap-4">
        <SummaryCard title="A pagar (pendente)" value={data.totalAPagarPendente} color="text-warning" />
        <SummaryCard title="Pago" value={data.totalPago} color="text-primary" />
        <SummaryCard title="A pagar (vencido)" value={data.totalAPagarVencido} color="text-error" />
      </div>

      <div className="flex flex-wrap gap-4">
        <SummaryCard title="A receber (pendente)" value={data.totalAReceberPendente} color="text-blue-500" />
        <SummaryCard title="Recebido" value={data.totalRecebido} color="text-primary" />
        <SummaryCard title="A receber (vencido)" value={data.totalAReceberVencido} color="text-error" />
      </div>

      <div className="flex flex-wrap gap-4">
        <SummaryCard title="Reembolso pendente" value={data.reembolsoPendente} color="text-orange-500" />
      </div>

      <div>
        <h2 className="font-headline text-lg font-bold text-on-surface mb-3">Contas recentes</h2>
        <AppDataTable<ContaRecenteResumo>
          columns={columns}
          dataSource={data.contasRecentes}
          rowKey="id"
          pagination={false}
        />
      </div>
    </div>
  );
}