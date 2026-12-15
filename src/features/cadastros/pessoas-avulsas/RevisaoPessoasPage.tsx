import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { AppDataTable, type TableColumnsType } from '../../../components/data/AppDataTable';
import { StatusBadge } from '../../../components/data/StatusBadge';
import { ConfirmDialog } from '../../../components/feedback/ConfirmDialog';
import { Button } from '../../../components/ui/Button';
import { cadastrosApi } from '../../../services/http/cadastros-api';
import { getApiErrorMessage } from '../../../services/http/api-error';
import { loteApi } from '../../../services/http/lote-api';
import { formatDateBR } from '../../../shared/date';
import { notify } from '../../../store/notification-store';
import type { PessoaInativaCandidata, SugestaoPromocaoPessoa } from '../../../types/cadastros';

const colunasCandidatas: TableColumnsType<PessoaInativaCandidata> = [
  { title: 'Nome', dataIndex: 'nome', key: 'nome', mobileRole: 'title' },
  {
    title: 'Situação',
    dataIndex: 'status',
    key: 'status',
    width: 130,
    mobileRole: 'status',
    render: (_v, r) => <StatusBadge label={r.status === 'Avulsa' ? 'Avulsa' : 'Cadastrada'} tone={r.status === 'Avulsa' ? 'warning' : 'neutral'} />
  },
  {
    title: 'Última conta',
    dataIndex: 'ultimaContaEm',
    key: 'ultimaContaEm',
    width: 150,
    mobileRole: 'date',
    render: (_v, r) => (r.ultimaContaEm ? formatDateBR(r.ultimaContaEm) : 'Nunca usada')
  },
  { title: 'Contas', dataIndex: 'totalContas', key: 'totalContas', width: 100, align: 'right', mobileRole: 'value' }
];

function SugestoesPromocao({ sugestoes }: { sugestoes: SugestaoPromocaoPessoa[] }) {
  const queryClient = useQueryClient();
  const atualizar = () => queryClient.invalidateQueries({ queryKey: ['pessoas'] });
  const promover = useMutation({
    mutationFn: (s: SugestaoPromocaoPessoa) => cadastrosApi.pessoas.promover(s.id),
    onSuccess: async (_r, s) => {
      notify('success', `"${s.nome}" agora é cadastrada.`);
      await atualizar();
    },
    onError: (erro) => notify('error', 'Não foi possível promover.', getApiErrorMessage(erro))
  });
  const dispensar = useMutation({
    mutationFn: (s: SugestaoPromocaoPessoa) => cadastrosApi.pessoas.dispensarSugestao(s.id),
    onSuccess: async () => {
      notify('info', 'Sugestão dispensada.', 'Ela só volta depois de 90 dias e de mais 3 lançamentos com essa pessoa.');
      await atualizar();
    },
    onError: (erro) => notify('error', 'Não foi possível dispensar.', getApiErrorMessage(erro))
  });

  if (sugestoes.length === 0) return null;
  return (
    <section aria-labelledby="sugestoes-promocao" className="space-y-3 rounded-3xl border border-primary/20 bg-primary/5 p-4">
      <div>
        <h2 id="sugestoes-promocao" className="font-headline text-lg font-bold text-on-surface">Avulsas usadas com frequência</h2>
        <p className="text-sm text-on-surface-variant">
          Estas pessoas avulsas tiveram 3 ou mais lançamentos nos últimos 90 dias. Promova para elas voltarem às opções do cadastro.
        </p>
      </div>
      <ul className="space-y-2">
        {sugestoes.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface-container p-3">
            <div>
              <p className="font-bold text-on-surface">{s.nome}</p>
              <p className="text-xs text-on-surface-variant">{s.contasUltimos90Dias} lançamento(s) em 90 dias · {s.totalContas} no total</p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" onClick={() => promover.mutate(s)} loading={promover.isPending && promover.variables?.id === s.id}>
                Promover
              </Button>
              <Button size="sm" variant="ghost" onClick={() => dispensar.mutate(s)} loading={dispensar.isPending && dispensar.variables?.id === s.id}>
                Agora não
              </Button>
              <Button size="sm" variant="secondary" to={`/pessoas/${s.id}/mesclar`}>
                Mesclar
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Revisão de pessoas: sugestões de promover avulsas frequentes e "arquivar inativos" — pessoas sem
 * conta em 12 meses, sem recorrência ativa, sem chave Pix e fora da família, arquivadas em lote.
 */
export function RevisaoPessoasPage() {
  const queryClient = useQueryClient();
  const [selecionadas, setSelecionadas] = useState<Set<string>>(new Set());
  const [confirmando, setConfirmando] = useState(false);

  const sugestoes = useQuery({ queryKey: ['pessoas', 'sugestoes-promocao'], queryFn: cadastrosApi.pessoas.sugestoesPromocao });
  const candidatas = useQuery({ queryKey: ['pessoas', 'candidatas-arquivamento'], queryFn: cadastrosApi.pessoas.candidatasArquivamento });

  const arquivar = useMutation({
    mutationFn: () => loteApi.executar('pessoas', [...selecionadas].map((id) => ({ acao: 'arquivar', id })), { simular: false }),
    onSuccess: async (r) => {
      notify(r.recusados + r.erros > 0 ? 'warning' : 'success', `${r.ok} pessoa(s) arquivada(s).`,
        r.recusados + r.erros > 0 ? `${r.recusados + r.erros} não puderam ser arquivadas.` : undefined);
      setSelecionadas(new Set());
      setConfirmando(false);
      await queryClient.invalidateQueries({ queryKey: ['pessoas'] });
    },
    onError: (erro) => notify('error', 'Não foi possível arquivar.', getApiErrorMessage(erro))
  });

  const itens = candidatas.data ?? [];
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-headline text-2xl font-bold text-on-surface">Revisar pessoas</h1>
        <p className="text-sm text-on-surface-variant">
          Promova avulsas que viraram frequentes e arquive quem não é usado há mais de um ano.
        </p>
      </div>

      <SugestoesPromocao sugestoes={sugestoes.data ?? []} />

      <section aria-labelledby="arquivar-inativos" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="arquivar-inativos" className="font-headline text-lg font-bold text-on-surface">Arquivar inativos</h2>
            <p className="text-sm text-on-surface-variant">
              Sem lançamento nos últimos 12 meses, sem recorrência ativa, sem chave Pix e fora da família. Arquivar tira das opções sem apagar o histórico.
            </p>
          </div>
          <Button
            variant="secondary"
            disabled={selecionadas.size === 0}
            onClick={() => setConfirmando(true)}
          >
            Arquivar {selecionadas.size > 0 ? `${selecionadas.size} selecionada(s)` : 'selecionadas'}
          </Button>
        </div>
        <AppDataTable<PessoaInativaCandidata>
          columns={colunasCandidatas}
          dataSource={itens}
          rowKey="id"
          loading={candidatas.isFetching}
          errorMessage={candidatas.isError ? getApiErrorMessage(candidatas.error) : undefined}
          emptyMessage="Nenhuma pessoa sem uso para arquivar."
          selection={{
            selectedKeys: selecionadas,
            onChange: (keys) => setSelecionadas(new Set(keys)),
            getLabel: (r) => r.nome
          }}
        />
      </section>

      <ConfirmDialog
        open={confirmando}
        title={`Arquivar ${selecionadas.size} pessoa(s)?`}
        body="Elas saem das opções de novos lançamentos e da lista do cadastro. O histórico continua, e dá para reativar a qualquer momento."
        confirmLabel="Arquivar"
        loading={arquivar.isPending}
        onClose={() => setConfirmando(false)}
        onConfirm={() => arquivar.mutate()}
      />
    </div>
  );
}
