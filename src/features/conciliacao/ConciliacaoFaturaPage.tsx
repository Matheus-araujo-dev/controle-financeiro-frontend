import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { PageState } from '../../components/states/PageState';
import { conciliacaoFaturaApi } from '../../services/http/conciliacao-fatura-api';
import { financeiroApi } from '../../services/http/financeiro-api';
import { getApiErrorMessage } from '../../services/http/api-error';
import { formatDateBR } from '../../shared/date';
import { contasPagarModuleConfig, contasReceberModuleConfig } from '../financeiro/module-config';
import { ImportarFaturaDropzone } from '../financeiro/ImportarFaturaDropzone';
import { QuickAddPessoaModal } from '../cadastros/quick-add/QuickAddPessoaModal';
import { QuickAddContaGerencialModal } from '../cadastros/quick-add/QuickAddContaGerencialModal';
import { RevisaoFatura } from './RevisaoFatura';
import type { AcoesCriacao, OpcoesConciliacao } from './RevisaoFaturaCampos';

/** Cadastros usados nos campos da revisão: carregados uma vez e reaproveitados por 5 minutos. */
const OPCOES_STALE_MS = 5 * 60_000;

/**
 * Revisão da fatura importada (`/faturas/:id/conciliar`). Com `?sessao=` abre aquela revisão;
 * sem o parâmetro, retoma sozinha quando há exatamente uma revisão em andamento, lista as
 * revisões quando há mais de uma e oferece o envio do arquivo quando não há nenhuma.
 */
export function ConciliacaoFaturaPage() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [modal, setModal] = useState<'recebedor' | 'pagador' | 'contaGerencial' | null>(null);
  const opcoesKey = useMemo(() => ['conciliacao-fatura-options', id], [id]);

  const opcoes = useQuery({
    queryKey: opcoesKey,
    enabled: !!id,
    staleTime: OPCOES_STALE_MS,
    queryFn: async () => {
      const [fatura, recebedores, pagadores, formas, despesas, receitas] = await Promise.all([
        financeiroApi.faturas.obterPorId(id!),
        contasPagarModuleConfig.loadPessoaOptions(),
        contasPagarModuleConfig.loadResponsavelOptions(),
        contasPagarModuleConfig.loadFormaPagamentoOptions(),
        contasPagarModuleConfig.loadRateioOptions(),
        contasReceberModuleConfig.loadRateioOptions()
      ]);
      return { fatura, recebedores, pagadores, formas, despesas, receitas } as { fatura: typeof fatura } & OpcoesConciliacao;
    }
  });
  const revisoes = useQuery({
    queryKey: ['faturas', 'revisoes', id],
    enabled: !!id,
    queryFn: () => conciliacaoFaturaApi.listar(id!)
  });

  const emAndamento = useMemo(() => (revisoes.data ?? []).filter((r) => r.status === 'EmRevisao'), [revisoes.data]);
  // Uma única revisão em andamento: retoma sem perguntar.
  const sessaoId = searchParams.get('sessao') ?? (emAndamento.length === 1 ? emAndamento[0].id : null);

  const sessao = useQuery({
    queryKey: ['faturas', 'revisao', id, sessaoId],
    enabled: !!id && !!sessaoId,
    // A tela mantém o estado da revisão; a consulta só serve para abrir (sempre com dados novos).
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    queryFn: () => conciliacaoFaturaApi.obter(id!, sessaoId!)
  });

  const acoes = useMemo<AcoesCriacao>(
    () => ({
      onAddRecebedor: () => setModal('recebedor'),
      onAddPagador: () => setModal('pagador'),
      onAddContaGerencial: () => setModal('contaGerencial')
    }),
    []
  );

  function adicionarOpcao(lista: 'recebedores' | 'pagadores' | 'despesas', value: string, label: string) {
    queryClient.setQueryData(opcoesKey, (prev: typeof opcoes.data) => (prev ? { ...prev, [lista]: [{ label, value }, ...prev[lista]] } : prev));
  }

  if (!id) return <PageState state="error" title="Fatura não encontrada" subtitle="O endereço não indica qual fatura abrir." />;
  if (opcoes.isLoading || revisoes.isLoading || (!!sessaoId && sessao.isLoading)) return <PageState state="loading" title="Abrindo a revisão…" />;
  if (opcoes.error || !opcoes.data)
    return <PageState state="error" title="Não foi possível carregar a fatura" subtitle={getApiErrorMessage(opcoes.error)} actionLabel="Tentar de novo" onAction={() => void opcoes.refetch()} />;
  if (revisoes.error && !sessaoId)
    return <PageState state="error" title="Não foi possível carregar as revisões" subtitle={getApiErrorMessage(revisoes.error)} actionLabel="Tentar de novo" onAction={() => void revisoes.refetch()} />;
  if (sessaoId && (sessao.error || !sessao.data))
    return <PageState state="error" title="Não foi possível abrir a revisão" subtitle={getApiErrorMessage(sessao.error)} actionLabel="Tentar de novo" onAction={() => void sessao.refetch()} />;

  const { fatura, ...options } = opcoes.data;

  return (
    <>
      {sessaoId && sessao.data ? (
        <RevisaoFatura key={sessao.data.id} faturaId={id} sessaoInicial={sessao.data} fatura={fatura} options={options} acoes={acoes} />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-on-surface-variant">
              {fatura.cartaoNome} · vencimento {formatDateBR(fatura.dataVencimento)}
            </p>
            <Button to={`/faturas/${id}`} variant="secondary" size="sm">
              Voltar à fatura
            </Button>
          </div>
          {emAndamento.length > 1 && (
            <section aria-label="Revisões em andamento" className="space-y-2 rounded-2xl border border-on-surface/8 bg-surface-container-low p-4">
              <h2 className="text-sm font-bold text-on-surface">Há {emAndamento.length} revisões em andamento. Qual você quer continuar?</h2>
              <div className="flex flex-wrap gap-2">
                {emAndamento.map((r) => (
                  <Button key={r.id} variant="secondary" onClick={() => setSearchParams({ sessao: r.id })}>
                    Continuar {r.nomeArquivo}
                  </Button>
                ))}
              </div>
            </section>
          )}
          <ImportarFaturaDropzone faturaId={id} />
        </div>
      )}
      <QuickAddPessoaModal open={modal === 'recebedor'} onClose={() => setModal(null)} defaultRole="recebedor" onSuccess={(novoId, label) => adicionarOpcao('recebedores', novoId, label)} />
      <QuickAddPessoaModal open={modal === 'pagador'} onClose={() => setModal(null)} defaultRole="pagador" onSuccess={(novoId, label) => adicionarOpcao('pagadores', novoId, label)} />
      <QuickAddContaGerencialModal open={modal === 'contaGerencial'} onClose={() => setModal(null)} defaultTipo="Despesa" onSuccess={(novoId, label) => adicionarOpcao('despesas', novoId, label)} />
    </>
  );
}
