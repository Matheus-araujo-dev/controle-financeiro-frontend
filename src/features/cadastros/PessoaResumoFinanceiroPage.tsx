import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { AppDataTable, type TableColumnsType } from '../../components/data/AppDataTable';
import { StatusBadge, type StatusTone } from '../../components/data/StatusBadge';
import { SummaryCard } from '../../components/layout/SummaryCard';
import { PageState } from '../../components/states/PageState';
import { Button } from '../../components/ui/Button';
import { pessoasApi, type ContaRecenteResumo, type ResumoDirecaoPessoa } from '../../services/http/pessoas-api';
import { formatCurrencyBRL } from '../../shared/currency';
import { formatDateBR } from '../../shared/date';
import { pluralize } from '../../shared/format';

function direcaoBadge(direcao: ContaRecenteResumo['direcao']) {
  if (direcao === 'APagar') return <StatusBadge label="Deve" tone="danger" />;
  if (direcao === 'AReceber') return <StatusBadge label="Tem a receber" tone="success" />;
  return <StatusBadge label="—" />;
}

const STATUS_TONE: Record<string, StatusTone> = { Pendente: 'warning', Vencida: 'danger', Liquidada: 'success', Recebida: 'success' };

const columns: TableColumnsType<ContaRecenteResumo> = [
  {
    title: 'Direção',
    dataIndex: 'direcao',
    key: 'direcao',
    width: 150,
    render: (_value, record) => direcaoBadge(record.direcao),
    mobileRole: 'subtitle'
  },
  {
    title: 'Descrição',
    dataIndex: 'descricao',
    key: 'descricao',
    render: (_value, record) => (
      <span>
        {record.descricao}
        <span className="block text-xs text-on-surface-variant">{record.tipo === 'ContaPagar' ? 'Conta a pagar' : 'Conta a receber'}</span>
      </span>
    ),
    mobileRole: 'title'
  },
  {
    title: 'Valor',
    dataIndex: 'valor',
    key: 'valor',
    width: 150,
    align: 'right',
    render: (_value, record) => formatCurrencyBRL(record.valor),
    mobileRole: 'value'
  },
  {
    title: 'Vencimento',
    dataIndex: 'dataVencimento',
    key: 'dataVencimento',
    width: 140,
    render: (_value, record) => formatDateBR(record.dataVencimento),
    mobileRole: 'date'
  },
  {
    title: 'Status',
    dataIndex: 'status',
    key: 'status',
    width: 130,
    render: (_value, record) => <StatusBadge label={record.status} tone={STATUS_TONE[record.status] ?? 'neutral'} />,
    mobileRole: 'status'
  }
];

function DirecaoSection({ titulo, descricao, resumo, liquidadoLabel }: {
  titulo: string;
  descricao: string;
  resumo: ResumoDirecaoPessoa;
  liquidadoLabel: string;
}) {
  const id = `direcao-${titulo.replace(/\s+/g, '-').toLowerCase()}`;
  return (
    <section aria-labelledby={id} className="space-y-3">
      <div>
        <h2 id={id} className="font-headline text-lg font-bold text-on-surface">{titulo}</h2>
        <p className="text-sm text-on-surface-variant">
          {descricao} · {pluralize(resumo.quantidade, 'conta', 'contas')}
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <SummaryCard label="Pendente" value={formatCurrencyBRL(resumo.pendente)} accent="warning" />
        <SummaryCard label="Vencido" value={formatCurrencyBRL(resumo.vencido)} accent={resumo.vencido > 0 ? 'error' : 'muted'} />
        <SummaryCard label={liquidadoLabel} value={formatCurrencyBRL(resumo.liquidado)} accent="primary" />
      </div>
    </section>
  );
}

const VAZIO: ResumoDirecaoPessoa = { pendente: 0, liquidado: 0, vencido: 0, quantidade: 0 };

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
        <div className="flex flex-wrap gap-2">
          <Button to={`/pessoas/${id}/mesclar`} variant="secondary">
            Mesclar em outra pessoa
          </Button>
          <Button to={`/pessoas/${id}`} variant="secondary">
            Voltar ao cadastro
          </Button>
        </div>
      </div>

      {/* API-13: as duas direções, do ponto de vista da pessoa, somando contas a pagar e a receber. */}
      <DirecaoSection
        titulo="A pessoa deve"
        descricao="Contas em que ela é a pagadora"
        resumo={data.aPagar ?? VAZIO}
        liquidadoLabel="Já pago"
      />
      <DirecaoSection
        titulo="A pessoa tem a receber"
        descricao="Contas em que ela é a recebedora"
        resumo={data.aReceber ?? VAZIO}
        liquidadoLabel="Já recebido"
      />

      {data.reembolsoPendente > 0 ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <SummaryCard label="Reembolso pendente" value={formatCurrencyBRL(data.reembolsoPendente)} accent="warning" />
        </div>
      ) : null}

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
