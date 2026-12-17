import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { AppDataTable, type TableColumnsType } from '../../components/data/AppDataTable';
import { IconActionButton } from '../../components/data/IconActionButton';
import { StatusBadge, type StatusTone } from '../../components/data/StatusBadge';
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';
import { ComboBox } from '../../components/forms/ComboBox';
import { PageState } from '../../components/states/PageState';
import { Button } from '../../components/ui/Button';
import { conciliacoesApi } from '../../services/http/conciliacoes-api';
import { formatCurrencyBRL } from '../../shared/currency';
import { formatDateBR } from '../../shared/date';
import { notify } from '../../store/notification-store';
import type { ItemConciliacao, MovimentacaoConciliacao, StatusConciliacao } from '../../types/conciliacao';
import { CriarLancamentoItemDialog } from './CriarLancamentoItemDialog';

const STATUS_ITEM: Record<string, { label: string; tone: StatusTone }> = {
  Conciliado: { label: 'Conciliado', tone: 'success' },
  Ignorado: { label: 'Ignorado', tone: 'neutral' },
  Pendente: { label: 'Pendente', tone: 'warning' }
};
const STATUS_CONCILIACAO: Record<StatusConciliacao, { label: string; tone: StatusTone }> = {
  Pendente: { label: 'Pendente', tone: 'warning' },
  EmAndamento: { label: 'Em andamento', tone: 'info' },
  Concluida: { label: 'Concluída', tone: 'success' }
};

function scoreTone(percent: number): StatusTone {
  if (percent >= 80) return 'success';
  if (percent >= 50) return 'warning';
  return 'danger';
}

/** Movimentação que a API devolve junto do item (UX-W-22): data, valor com sinal, descrição e situação. */
function descreverMovimentacaoDoItem(m: MovimentacaoConciliacao): string {
  const valor = `${m.tipo === 'Saida' ? '-' : ''}${formatCurrencyBRL(Math.abs(m.valor))}`;
  return [formatDateBR(m.data), valor, m.descricao, m.statusNome].filter(Boolean).join(' · ');
}

const PAGE_SIZE = 25;

export default function ConciliacaoDetailPage() {
  const queryClient = useQueryClient();
  const { id } = useParams<{ id: string }>();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  const [escolhendo, setEscolhendo] = useState<ItemConciliacao | null>(null);
  const [movimentacaoEscolhida, setMovimentacaoEscolhida] = useState('');
  const [ignorando, setIgnorando] = useState<ItemConciliacao | null>(null);
  const [desfazendo, setDesfazendo] = useState<ItemConciliacao | null>(null);
  const [criandoLancamento, setCriandoLancamento] = useState<ItemConciliacao | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['conciliacoes', 'detail', id],
    queryFn: () => {
      if (!id) throw new Error('Conciliação não informada.');
      return conciliacoesApi.obterPorId(id);
    },
    enabled: !!id,
    staleTime: 30_000
  });

  // Candidatos da escolha manual vêm do backend: mesma janela da sugestão automática e do MCP
  // (listar_candidatos_conciliacao_bancaria), já sem movimentações vinculadas a outros itens.
  const { data: candidatos } = useQuery({
    queryKey: ['conciliacoes', 'candidatos', id, escolhendo?.id],
    enabled: !!id && !!escolhendo,
    staleTime: 30_000,
    queryFn: () => conciliacoesApi.candidatos(id!, escolhendo!.id)
  });

  const invalidar = () => {
    void queryClient.invalidateQueries({ queryKey: ['conciliacoes', 'detail', id] });
    void queryClient.invalidateQueries({ queryKey: ['conciliacoes'] });
  };

  const conciliarMutation = useMutation({
    mutationFn: ({ itemId, movimentacaoId }: { itemId: string; movimentacaoId: string }) => {
      if (!id) throw new Error('Conciliação não informada.');
      return conciliacoesApi.conciliarItem(id, itemId, { movimentacaoId });
    },
    onSuccess: () => {
      invalidar();
      setEscolhendo(null);
      notify('success', 'Item conciliado com sucesso');
    },
    onError: (err: Error) => {
      notify('error', 'Erro ao conciliar item', err.message);
    }
  });

  const ignorarMutation = useMutation({
    mutationFn: (itemId: string) => {
      if (!id) throw new Error('Conciliação não informada.');
      return conciliacoesApi.ignorarItem(id, itemId);
    },
    onSuccess: () => {
      invalidar();
      setIgnorando(null);
      notify('success', 'Item ignorado com sucesso');
    },
    onError: (err: Error) => {
      notify('error', 'Erro ao ignorar item', err.message);
    }
  });

  const desfazerMutation = useMutation({
    mutationFn: (itemId: string) => {
      if (!id) throw new Error('Conciliação não informada.');
      return conciliacoesApi.desfazerItem(id, itemId);
    },
    onSuccess: () => {
      invalidar();
      setDesfazendo(null);
      notify('success', 'Conciliação do item desfeita');
    },
    onError: (err: Error) => {
      notify('error', 'Erro ao desfazer', err.message);
    }
  });

  const isProcessing = conciliarMutation.isPending || ignorarMutation.isPending || desfazerMutation.isPending;

  const columns: TableColumnsType<ItemConciliacao> = [
    {
      title: 'Data',
      dataIndex: 'data',
      key: 'data',
      width: 120,
      render: (_value, record) => formatDateBR(record.data),
      mobileRole: 'date'
    },
    {
      title: 'Descrição',
      dataIndex: 'descricao',
      key: 'descricao',
      mobileRole: 'title'
    },
    {
      title: 'Valor',
      dataIndex: 'valor',
      key: 'valor',
      width: 140,
      render: (_value, record) => (
        <span className={record.tipo === 'Credito' ? 'text-primary' : 'text-error'}>
          {record.tipo === 'Debito' ? '-' : ''}
          {formatCurrencyBRL(Math.abs(record.valor))}
        </span>
      ),
      mobileRole: 'value'
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      width: 130,
      render: (_value, record) => {
        const status = STATUS_ITEM[record.status] ?? { label: String(record.status ?? '—'), tone: 'neutral' as StatusTone };
        return <StatusBadge label={status.label} tone={status.tone} />;
      },
      mobileRole: 'status'
    },
    {
      title: 'Movimentação',
      key: 'sugestao',
      width: 280,
      render: (_value, record) => {
        if (record.movimentacaoVinculada) {
          return (
            <span className="text-xs text-on-surface-variant">
              Vinculada: {descreverMovimentacaoDoItem(record.movimentacaoVinculada)}
            </span>
          );
        }
        if (record.status !== 'Pendente') return null;
        if (!record.sugestao) return <span className="text-xs text-on-surface-variant">Sem sugestão</span>;
        const percent = Math.round(record.sugestao.score * 100);
        const movimentacao = record.sugestao.movimentacao;
        return (
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <StatusBadge label={`${percent}%`} tone={scoreTone(percent)} />
            <span className="text-xs text-on-surface-variant">
              {movimentacao ? descreverMovimentacaoDoItem(movimentacao) : 'Movimentação sugerida não encontrada'}
            </span>
          </div>
        );
      }
    },
    {
      title: 'Ações',
      key: 'acoes',
      width: 170,
      align: 'right',
      sorter: false,
      render: (_value, record) => {
        const icone = (nome: string) => <span aria-hidden="true" className="material-symbols-outlined text-lg">{nome}</span>;
        if (record.status !== 'Pendente') {
          return (
            <div className="flex justify-end gap-1">
              <IconActionButton
                label={`Desfazer ${record.status === 'Ignorado' ? 'o ignorar de' : 'a conciliação de'} ${record.descricao}`}
                icon={icone('undo')}
                onClick={() => setDesfazendo(record)}
                disabled={isProcessing}
              />
            </div>
          );
        }
        return (
          <div className="flex justify-end gap-1">
            {record.sugestao && (
              <IconActionButton
                label={`Conciliar ${record.descricao} com a sugestão`}
                icon={icone('check_circle')}
                onClick={() => conciliarMutation.mutate({ itemId: record.id, movimentacaoId: record.sugestao!.movimentacaoId })}
                disabled={isProcessing}
              />
            )}
            <IconActionButton
              label={`Escolher movimentação para ${record.descricao}`}
              icon={icone('link')}
              onClick={() => {
                setMovimentacaoEscolhida(record.sugestao?.movimentacaoId ?? '');
                setEscolhendo(record);
              }}
              disabled={isProcessing}
            />
            <IconActionButton
              label={`Criar lançamento para ${record.descricao}`}
              icon={icone('receipt_long')}
              onClick={() => setCriandoLancamento(record)}
              disabled={isProcessing}
            />
            <IconActionButton
              label={`Ignorar ${record.descricao}`}
              icon={icone('block')}
              danger
              onClick={() => setIgnorando(record)}
              disabled={isProcessing}
            />
          </div>
        );
      }
    }
  ];

  if (isLoading) return <PageState state="loading" />;

  if (error || !data) {
    return (
      <PageState
        state="error"
        title="Erro ao carregar conciliação"
        subtitle={error instanceof Error ? error.message : 'Erro desconhecido'}
      />
    );
  }

  const progressPercent = data.totalItens > 0
    ? Math.round(((data.itensConciliados + data.itensIgnorados) / data.totalItens) * 100)
    : 0;
  const statusConciliacao = STATUS_CONCILIACAO[data.status] ?? { label: String(data.status ?? '—'), tone: 'neutral' as StatusTone };
  const opcoesMovimentacao = (candidatos ?? []).map((m) => ({ value: m.id, label: descreverMovimentacaoDoItem(m) }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 break-all text-on-surface-variant">{data.nomeArquivo}</p>
        <Button to="/conciliacoes" variant="secondary">
          Voltar às conciliações
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-outline-variant/10 bg-surface-container-low p-4">
          <p className="text-sm text-on-surface-variant">Conta bancária</p>
          <p className="font-bold text-on-surface">{data.contaBancariaNome}</p>
        </div>
        <div className="rounded-2xl border border-outline-variant/10 bg-surface-container-low p-4">
          <p className="text-sm text-on-surface-variant">Status</p>
          <StatusBadge label={statusConciliacao.label} tone={statusConciliacao.tone} />
        </div>
        <div className="rounded-2xl border border-outline-variant/10 bg-surface-container-low p-4">
          <p className="text-sm text-on-surface-variant">Progresso</p>
          <p className="font-bold text-on-surface">
            {data.itensConciliados + data.itensIgnorados} / {data.totalItens} ({progressPercent}%)
          </p>
        </div>
        <div className="rounded-2xl border border-outline-variant/10 bg-surface-container-low p-4">
          <p className="text-sm text-on-surface-variant">Período</p>
          <p className="font-bold text-on-surface">
            {formatDateBR(data.periodoInicio)} – {formatDateBR(data.periodoFim)}
          </p>
        </div>
      </div>

      {data.linhasIgnoradas > 0 ? (
        <p role="status" className="rounded-2xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-on-surface">
          {data.linhasIgnoradas === 1 ? 'Uma linha do arquivo ficou' : `${data.linhasIgnoradas} linhas do arquivo ficaram`} de fora da importação por estar sem data ou valor legível.
        </p>
      ) : null}

      <div>
        <h2 className="mb-3 font-headline text-lg font-bold text-on-surface">Itens do extrato</h2>
        <AppDataTable<ItemConciliacao>
          columns={columns}
          dataSource={data.itens.slice((page - 1) * pageSize, page * pageSize)}
          rowKey="id"
          pagination={{
            current: page,
            pageSize,
            total: data.itens.length,
            onChange: (p, ps) => {
              setPage(p);
              setPageSize(ps);
            }
          }}
        />
      </div>

      <ConfirmDialog
        open={!!escolhendo}
        eyebrow="Conciliação manual"
        icon="link"
        title="Escolher movimentação"
        body={escolhendo ? `${formatDateBR(escolhendo.data)} · ${escolhendo.descricao} · ${escolhendo.tipo === 'Debito' ? '-' : ''}${formatCurrencyBRL(Math.abs(escolhendo.valor))}` : ''}
        confirmLabel="Conciliar"
        confirmDisabled={!movimentacaoEscolhida}
        loading={conciliarMutation.isPending}
        onClose={() => setEscolhendo(null)}
        onConfirm={() => {
          if (escolhendo && movimentacaoEscolhida)
            conciliarMutation.mutate({ itemId: escolhendo.id, movimentacaoId: movimentacaoEscolhida });
        }}
      >
        <div className="space-y-2">
          <label htmlFor="movimentacao-manual" className="text-sm font-medium text-on-surface">
            Movimentação
          </label>
          <ComboBox
            id="movimentacao-manual"
            aria-label="Movimentação"
            value={movimentacaoEscolhida}
            onChange={setMovimentacaoEscolhida}
            options={opcoesMovimentacao}
            placeholder="Selecione a movimentação da conta"
          />
          {opcoesMovimentacao.length === 0 && (
            <p className="text-sm text-on-surface-variant">
              Nenhuma movimentação livre desta conta, no mesmo sentido, até 3 dias da data do item. Crie o lançamento ou registre o pagamento/recebimento e volte aqui.
            </p>
          )}
        </div>
      </ConfirmDialog>

      <CriarLancamentoItemDialog
        conciliacaoId={data.id}
        item={criandoLancamento}
        onClose={() => setCriandoLancamento(null)}
        onCreated={(resultado) => {
          invalidar();
          setCriandoLancamento(null);
          notify(
            'success',
            'Lançamento criado e item conciliado',
            resultado.contaPagarId ? 'A conta a pagar já está paga nesta conta bancária.' : 'A conta a receber já está recebida nesta conta bancária.'
          );
        }}
      />

      <ConfirmDialog
        open={!!ignorando}
        title="Ignorar este item do extrato?"
        body={ignorando ? `"${ignorando.descricao}" não será vinculado a nenhuma movimentação.` : ''}
        confirmLabel="Ignorar item"
        confirmVariant="danger"
        loading={ignorarMutation.isPending}
        onClose={() => setIgnorando(null)}
        onConfirm={() => ignorando && ignorarMutation.mutate(ignorando.id)}
      />

      <ConfirmDialog
        open={!!desfazendo}
        title="Desfazer a conciliação deste item?"
        body={desfazendo ? `"${desfazendo.descricao}" volta a pendente e a movimentação vinculada fica livre. Lançamentos já criados continuam existindo.` : ''}
        confirmLabel="Desfazer"
        loading={desfazerMutation.isPending}
        onClose={() => setDesfazendo(null)}
        onConfirm={() => desfazendo && desfazerMutation.mutate(desfazendo.id)}
      />
    </div>
  );
}
