import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeftOutlined, StopOutlined } from '@ant-design/icons';
import { PageState } from '../../components/states/PageState';
import { Button } from '../../components/ui/Button';
import { ChoiceDialog } from '../../components/feedback/ChoiceDialog';
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';
import { InfoCard } from '../../components/data/InfoCard';
import { StatusBadge } from '../../components/data/StatusBadge';
import { CurrencyInput } from '../../shared/CurrencyInput';
import { financeiroApi } from '../../services/http/financeiro-api';
import { getApiErrorMessage } from '../../services/http/api-error';
import { formatCurrencyBRL } from '../../shared/currency';
import { formatDateBR } from '../../shared/date';
import { notify } from '../../store/notification-store';
import type {
  EscopoPropagacaoReembolso,
  PropagacaoReembolsoResponse,
  PropagarReembolsoRecorrentePayload
} from '../../types/financeiro';

const inputClass = 'w-full rounded-xl border border-on-surface/12 bg-surface-container-low px-3 py-2 text-sm text-on-surface';

/**
 * Reembolso recorrente como item de receita da tela de recorrências: nasce da recorrência da despesa
 * (link para ela) e morre com ela. Página editável direto: valor e dia com escopo (só esta / esta e as
 * futuras em aberto) e prévia do backend; cancelar os futuros em aberto; ocorrências geradas.
 */
export function ReembolsoRecorrenteDetailPage() {
  const { grupoId } = useParams<{ grupoId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery({
    queryKey: ['recorrencias', 'reembolso', grupoId],
    queryFn: () => financeiroApi.reembolsos.obterRecorrente(grupoId!),
    enabled: !!grupoId,
    staleTime: 30_000,
    retry: false
  });

  const abertas = useMemo(() => (data?.ocorrencias ?? []).filter((o) => o.emAberto), [data]);
  const [contaBaseId, setContaBaseId] = useState('');
  const [valor, setValor] = useState<number | null>(null);
  const [dia, setDia] = useState('');
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [escopoOpen, setEscopoOpen] = useState(false);
  const [previa, setPrevia] = useState<{ escopo: EscopoPropagacaoReembolso; resposta: PropagacaoReembolsoResponse } | null>(null);
  const [confirmCancelar, setConfirmCancelar] = useState(false);

  const base = abertas.find((o) => o.contaReceberId === contaBaseId) ?? null;

  useEffect(() => {
    if (!data) return;
    setContaBaseId(data.proximaContaEmAbertoId ?? '');
    setDia(String(data.modelo.diaVencimento));
  }, [data]);

  useEffect(() => {
    setValor(base ? base.valor : null);
  }, [base]);

  if (isLoading) return <PageState state="loading" title="Carregando reembolso recorrente" />;

  if (error || !data) {
    return (
      <div className="px-4 py-10">
        <PageState
          state="error"
          title="Reembolso recorrente não encontrado"
          subtitle="O reembolso não existe, foi cancelado ou não está acessível."
        />
        <div className="flex justify-center mt-6">
          <Button variant="secondary" icon={<ArrowLeftOutlined />} onClick={() => navigate('/recorrencias')}>
            Voltar para recorrências
          </Button>
        </div>
      </div>
    );
  }

  const modelo = data.modelo;
  const grupo = modelo.grupoReembolsoId;

  function montarPayload(escopo: EscopoPropagacaoReembolso): PropagarReembolsoRecorrentePayload {
    const diaNumero = Number(dia);
    return {
      contaReceberId: contaBaseId,
      escopo,
      valor: valor !== null && base && valor !== base.valor ? valor : null,
      pagadorId: null,
      recebedorId: null,
      formaPagamentoId: null,
      diaVencimento: dia && diaNumero !== modelo.diaVencimento ? diaNumero : null
    };
  }

  const alterou = Boolean(base) && (() => {
    const p = montarPayload('SoEsta');
    return p.valor !== null || p.diaVencimento !== null;
  })();

  async function carregarPrevia(escopo: EscopoPropagacaoReembolso) {
    const diaNumero = Number(dia);
    if (!Number.isInteger(diaNumero) || diaNumero < 1 || diaNumero > 31) {
      setErro('Dia de vencimento deve estar entre 1 e 31.');
      return;
    }
    if (valor !== null && valor <= 0) {
      setErro('Informe um valor maior que zero.');
      return;
    }
    setBusy(true);
    setErro(null);
    try {
      const resposta = await financeiroApi.reembolsos.previaPropagacao(grupo, montarPayload(escopo));
      setEscopoOpen(false);
      setPrevia({ escopo, resposta });
    } catch (err) {
      setErro(getApiErrorMessage(err) ?? 'Não foi possível calcular a prévia.');
    } finally {
      setBusy(false);
    }
  }

  async function confirmarPropagacao() {
    if (!previa) return;
    setBusy(true);
    setErro(null);
    try {
      const r = await financeiroApi.reembolsos.propagar(grupo, montarPayload(previa.escopo));
      setPrevia(null);
      notify('success', 'Reembolso atualizado', r.resumo);
      await queryClient.invalidateQueries({ queryKey: ['recorrencias'] });
    } catch (err) {
      setErro(getApiErrorMessage(err) ?? 'Não foi possível atualizar o reembolso.');
    } finally {
      setBusy(false);
    }
  }

  async function cancelarFuturos() {
    setBusy(true);
    try {
      const r = await financeiroApi.reembolsos.cancelar(grupo);
      notify('success', 'Reembolsos futuros cancelados',
        `${r.contasReceberCanceladas} em aberto cancelado(s); os liquidados continuam.`);
      await queryClient.invalidateQueries({ queryKey: ['recorrencias'] });
      navigate('/recorrencias');
    } catch (err) {
      notify('error', getApiErrorMessage(err) ?? 'Não foi possível cancelar o reembolso.');
    } finally {
      setBusy(false);
      setConfirmCancelar(false);
    }
  }

  const periodo = data.dataInicio
    ? `${formatDateBR(data.dataInicio)} a ${data.dataFim ? formatDateBR(data.dataFim) : '—'}`
    : 'Sem ocorrências geradas';

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <button
        onClick={() => navigate('/recorrencias')}
        className="flex items-center gap-2 text-on-surface-variant hover:text-primary transition-colors text-sm font-medium"
      >
        <ArrowLeftOutlined />
        Recorrências
      </button>

      <div className="bg-surface-container-low rounded-3xl p-6 sm:p-8 border border-outline-variant/10 shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center shrink-0 border bg-primary/10 border-primary/20">
              <span className="material-symbols-outlined text-3xl text-primary" style={{ fontVariationSettings: "'FILL' 1" }}>
                autorenew
              </span>
            </div>
            <div className="min-w-0">
              <h1 className="text-xl font-headline font-bold text-on-surface truncate">{modelo.descricao}</h1>
              <p className="text-sm text-on-surface-variant mt-1">
                {modelo.pagadoresNomes.join(', ')}{modelo.recebedorNome ? ` → ${modelo.recebedorNome}` : ''}
              </p>
              <div className="flex flex-wrap items-center gap-2 mt-2">
                <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider border bg-primary/10 border-primary/20 text-primary">
                  Receita · reembolso recorrente
                </span>
                <StatusBadge label={data.ativa ? 'Ativa' : data.encerrada ? 'Encerrada' : 'Pausada'} tone={data.ativa ? 'success' : 'neutral'} />
              </div>
            </div>
          </div>
          <div className="flex flex-col items-end gap-4 shrink-0">
            <div className="text-right">
              <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Valor mensal</p>
              <p className="text-3xl font-headline font-extrabold mt-1 text-primary">+ {formatCurrencyBRL(modelo.valorTotal)}</p>
            </div>
            <Button variant="secondary" icon={<StopOutlined />} disabled={busy} onClick={() => setConfirmCancelar(true)}>
              Cancelar reembolsos futuros
            </Button>
          </div>
        </div>
      </div>

      {/* Vínculo com a despesa de origem: nasce e morre com ela. */}
      <button
        onClick={() => navigate(`/recorrencias/${data.recorrenciaDespesaId}`)}
        data-testid="link-despesa-origem"
        className="flex items-center gap-3 w-full p-4 bg-surface-container-low rounded-2xl border border-outline-variant/10 hover:bg-surface-container-high transition-all group"
      >
        <span className="material-symbols-outlined text-error" style={{ fontVariationSettings: "'FILL' 1" }}>link</span>
        <div className="text-left min-w-0">
          <p className="text-[10px] text-on-surface-variant uppercase tracking-wider">Vinculado à despesa recorrente</p>
          <p className="text-sm font-bold text-on-surface group-hover:text-primary transition-colors truncate">
            {data.recorrenciaDespesaDescricao} · - {formatCurrencyBRL(data.recorrenciaDespesaValor)}
          </p>
          <p className="text-[11px] text-on-surface-variant">
            Cada ocorrência da despesa gera este reembolso; encerrar a despesa cancela os reembolsos futuros em aberto.
          </p>
        </div>
        <span className="material-symbols-outlined text-on-surface-variant ml-auto shrink-0">chevron_right</span>
      </button>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <InfoCard icon="event" label="Dia do vencimento" value={`Dia ${modelo.diaVencimento}`} accent />
        <InfoCard icon="date_range" label="Período" value={periodo} />
        <InfoCard icon="person" label="Pagador" value={modelo.pagadoresNomes.join(', ') || '—'} />
        <InfoCard icon="person" label="Recebedor" value={modelo.recebedorNome ?? '—'} />
      </div>

      {/* Edição direta com escopo */}
      <div className="bg-surface-container-low rounded-3xl p-6 border border-outline-variant/10 shadow-lg space-y-3" data-testid="editar-reembolso-recorrente">
        <h3 className="font-headline font-bold text-on-surface uppercase tracking-tight">Alterar reembolso</h3>
        {abertas.length === 0 ? (
          <p className="text-xs text-on-surface-variant">Nenhum reembolso em aberto para alterar. Liquidados nunca mudam.</p>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="space-y-1 text-xs text-on-surface-variant">
                <span>A partir da ocorrência</span>
                <select aria-label="A partir da ocorrência" value={contaBaseId} onChange={(e) => setContaBaseId(e.target.value)} className={inputClass}>
                  {abertas.map((o) => (
                    <option key={o.contaReceberId} value={o.contaReceberId}>
                      {formatDateBR(o.dataVencimento)} · {formatCurrencyBRL(o.valor)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-xs text-on-surface-variant">
                <span>Valor</span>
                <CurrencyInput aria-label="Valor do reembolso" value={valor} onChange={setValor} className={`${inputClass} font-mono`} />
              </label>
              <label className="space-y-1 text-xs text-on-surface-variant">
                <span>Dia do vencimento</span>
                <input aria-label="Dia do vencimento" type="number" min={1} max={31} value={dia} onChange={(e) => setDia(e.target.value)} className={inputClass} />
              </label>
            </div>
            <div className="flex justify-end">
              <Button type="button" disabled={!alterou || busy} onClick={() => setEscopoOpen(true)}>
                Aplicar alterações
              </Button>
            </div>
          </>
        )}
        {erro ? <p className="text-xs font-bold text-error" role="alert">{erro}</p> : null}
      </div>

      {/* Ocorrências geradas */}
      <div className="bg-surface-container-low rounded-3xl p-6 border border-outline-variant/10 shadow-lg">
        <h3 className="mb-3 font-headline font-bold text-on-surface uppercase tracking-tight">
          Ocorrências geradas ({data.ocorrencias.length})
        </h3>
        <ul className="space-y-1" aria-label="Ocorrências do reembolso">
          {data.ocorrencias.map((o) => (
            <li key={o.contaReceberId}>
              <button
                onClick={() => navigate(`/contas-receber/${o.contaReceberId}`)}
                className="flex w-full items-center justify-between gap-2 rounded-xl bg-surface-container px-3 py-2 text-left text-sm hover:bg-surface-container-high"
              >
                <span className="text-on-surface">{formatDateBR(o.dataVencimento)}</span>
                <span className="text-xs text-on-surface-variant">{o.statusNome}</span>
                <span className="font-mono font-bold text-primary">{formatCurrencyBRL(o.valor)}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <ChoiceDialog
        open={escopoOpen}
        title="Aplicar alterações do reembolso"
        icon="autorenew"
        description="Onde aplicar as alterações? Reembolsos já liquidados nunca mudam."
        busy={busy}
        onClose={() => setEscopoOpen(false)}
        actions={[
          { label: 'Só esta ocorrência', variant: 'secondary', onClick: () => void carregarPrevia('SoEsta'), disabled: busy },
          { label: 'Esta e as futuras em aberto', onClick: () => void carregarPrevia('EstaEFuturas'), disabled: busy }
        ]}
      />

      <ChoiceDialog
        open={previa !== null}
        title="Confirmar alteração"
        icon="fact_check"
        description={previa?.resposta.resumo}
        busy={busy}
        size="lg"
        onClose={() => setPrevia(null)}
        actions={[{ label: 'Confirmar', onClick: () => void confirmarPropagacao(), loading: busy, disabled: busy || !previa?.resposta.totalAlteradas }]}
      >
        {previa ? (
          <ul className="max-h-60 space-y-1 overflow-y-auto text-xs" aria-label="Reembolsos que mudam">
            {previa.resposta.itens.map((i) => (
              <li key={i.contaReceberId} className="flex justify-between gap-2 rounded-lg bg-surface-container px-2 py-1">
                <span>
                  {formatDateBR(i.vencimentoAtual)} → {formatDateBR(i.vencimentoNovo)}
                  {i.editadaIndividualmente ? <span className="ml-1 font-bold text-warning">editada individualmente, será sobrescrita</span> : null}
                </span>
                <span className="font-mono">{formatCurrencyBRL(i.valorAtual)} → {formatCurrencyBRL(i.valorNovo)}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </ChoiceDialog>

      <ConfirmDialog
        open={confirmCancelar}
        title="Cancelar reembolsos futuros?"
        body="Os reembolsos em aberto são cancelados e as próximas ocorrências da despesa deixam de gerar reembolso. Os já liquidados continuam."
        icon="stop"
        confirmLabel="Cancelar reembolsos futuros"
        confirmVariant="danger"
        loading={busy}
        onClose={() => setConfirmCancelar(false)}
        onConfirm={() => void cancelarFuturos()}
      />
    </div>
  );
}

export default ReembolsoRecorrenteDetailPage;
