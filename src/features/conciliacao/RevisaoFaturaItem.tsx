import { memo } from 'react';
import { StatusBadge, type StatusTone } from '../../components/data/StatusBadge';
import { formatCurrencyBRL } from '../../shared/currency';
import { formatDateBR } from '../../shared/date';
import type { ConciliacaoFatura, ItemFaturaConciliacao } from '../../types/conciliacao-fatura';
import type { RascunhoLancamento } from './conciliacao-fatura-form';
import { nomeDaOpcao, origemDoItem, VINCULO_IGNORAR, VINCULO_NOVO, type AnaliseItem, type Linhas, type OrigemItem } from './conciliacao-fatura-revisao';
import { RevisaoFaturaCampos, type AcoesCriacao, type OpcoesConciliacao } from './RevisaoFaturaCampos';

const TOM_ORIGEM: Record<OrigemItem['origem'], StatusTone> = { memoria: 'success', historico: 'info', cadastro: 'info', ia: 'neutral' };

/** Selo discreto de onde veio o preenchimento automático (memória, histórico, cadastro ou IA) e a confiança. */
export function SeloOrigem({ origem }: { origem: OrigemItem }) {
  return (
    <span title={origem.descricao} className="inline-flex">
      <StatusBadge tone={origem.baixaConfianca ? 'warning' : TOM_ORIGEM[origem.origem]} label={origem.rotulo} />
      <span className="sr-only">{origem.descricao}</span>
    </span>
  );
}

function situacaoBadge(item: ItemFaturaConciliacao, row: RascunhoLancamento | undefined, analise: AnaliseItem) {
  if (analise.situacao === 'concluido') return <StatusBadge tone="success" label={item.status === 'Ignorado' ? 'Ignorado' : 'Conciliado'} />;
  if (analise.situacao === 'faltamDados') return <StatusBadge tone="warning" label="Faltam dados" />;
  if (analise.situacao === 'conferir') return <StatusBadge tone="warning" label="Conferir vínculo" />;
  if (row?.vinculo === VINCULO_IGNORAR) return <StatusBadge tone="neutral" label="Será ignorado" />;
  if (row?.vinculo === VINCULO_NOVO) return <StatusBadge tone="success" label="Novo lançamento" />;
  return <StatusBadge tone="success" label="Vínculo pronto" />;
}

function resumo(row: RascunhoLancamento | undefined, session: ConciliacaoFatura, options: OpcoesConciliacao) {
  if (!row) return '';
  if (row.vinculo === VINCULO_NOVO) {
    const conta = row.rateios[0]?.contaGerencialId;
    return [
      row.pagadorId ? nomeDaOpcao(options.pagadores, row.pagadorId) : '',
      row.recebedorId ? nomeDaOpcao(options.recebedores, row.recebedorId) : '',
      conta ? `${nomeDaOpcao(options.despesas, conta)}${row.rateios.length > 1 ? ` +${row.rateios.length - 1}` : ''}` : '',
      row.gerarReembolso ? 'com reembolso' : ''
    ]
      .filter(Boolean)
      .join(' · ');
  }
  const conta = session.contasSistema.find((c) => c.id === row.vinculo);
  return conta ? `Vincular a: ${conta.descricao} (${formatCurrencyBRL(conta.valor)})` : '';
}

export type RevisaoFaturaItemProps = {
  item: ItemFaturaConciliacao;
  row: RascunhoLancamento | undefined;
  rows: Linhas;
  analise: AnaliseItem;
  session: ConciliacaoFatura;
  options: OpcoesConciliacao;
  aberto: boolean;
  bloqueado: boolean;
  erro?: string;
  irmaos: number;
  acoes?: AcoesCriacao;
  onAlternar: (itemId: string) => void;
  onUpdate: (itemId: string, patch: Partial<RascunhoLancamento>) => void;
  onAplicarEstabelecimento: (itemId: string) => void;
};

/**
 * Um item da fatura na revisão. A linha recolhida é leve (caixa de seleção e um botão que abre
 * os detalhes, lado a lado — nenhum controle dentro de outro); os campos só existem quando o
 * item está aberto, o que mantém a lista rápida com centenas de itens.
 */
export const RevisaoFaturaItem = memo(function RevisaoFaturaItem({
  item,
  row,
  rows,
  analise,
  session,
  options,
  aberto,
  bloqueado,
  erro,
  irmaos,
  acoes,
  onAlternar,
  onUpdate,
  onAplicarEstabelecimento
}: RevisaoFaturaItemProps) {
  const concluido = analise.situacao === 'concluido';
  const pronto = analise.situacao === 'pronto';
  const origem = concluido ? null : origemDoItem(item);
  const painelId = `revisao-item-${item.id}`;
  const linhaResumo = resumo(row, session, options);
  const estorno = item.valor < 0;

  return (
    <li
      data-item-id={item.id}
      className={`rounded-2xl border transition-colors ${
        erro ? 'border-error/40 bg-error/5' : aberto ? 'border-primary/40 bg-surface-container-low' : 'border-on-surface/8 bg-surface-container-low'
      } ${concluido ? 'opacity-70' : ''}`}
    >
      <div className="flex items-stretch">
        <label className={`flex w-11 shrink-0 items-start justify-center pt-4 ${pronto ? 'cursor-pointer' : 'cursor-not-allowed'}`}>
          <input
            type="checkbox"
            className="h-5 w-5 accent-primary"
            aria-label={`Incluir ${item.descricaoOriginal} na confirmação`}
            // Só o que será enviado aparece marcado: item que ainda não pode ser confirmado fica desmarcado e travado.
            checked={pronto && !!row?.selecionado}
            disabled={bloqueado || !pronto}
            title={concluido || pronto ? undefined : 'Resolva o item para incluí-lo na confirmação'}
            onChange={(e) => onUpdate(item.id, { selecionado: e.target.checked })}
          />
        </label>
        <button
          type="button"
          data-revisao-linha
          aria-expanded={concluido ? undefined : aberto}
          aria-controls={concluido ? undefined : painelId}
          disabled={concluido}
          onClick={() => onAlternar(item.id)}
          className="flex min-h-14 min-w-0 flex-1 items-start gap-3 rounded-2xl py-3 pr-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:cursor-default"
        >
          <span className="min-w-0 flex-1">
            <span className="block break-words text-sm font-semibold leading-snug text-on-surface">{item.descricaoOriginal}</span>
            <span className="mt-0.5 block text-xs text-on-surface-variant">
              {formatDateBR(item.data)}
              {item.quantidadeParcelas > 1 ? ` · parcela ${item.numeroParcela}/${item.quantidadeParcelas}` : ''}
              {estorno ? ' · estorno' : ''}
            </span>
            <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {situacaoBadge(item, row, analise)}
              {origem && <SeloOrigem origem={origem} />}
            </span>
            {!concluido && !aberto && (analise.motivo || linhaResumo) && (
              <span className={`mt-1.5 block text-xs ${analise.motivo ? 'text-warning' : 'text-on-surface-variant'}`}>{analise.motivo || linhaResumo}</span>
            )}
          </span>
          <span className="flex shrink-0 items-center gap-1">
            <span className={`whitespace-nowrap text-sm font-bold ${estorno ? 'text-primary' : 'text-on-surface'}`}>{formatCurrencyBRL(item.valor)}</span>
            {!concluido && (
              <span aria-hidden="true" className={`material-symbols-outlined text-xl text-on-surface-variant transition-transform ${aberto ? 'rotate-180' : ''}`}>
                expand_more
              </span>
            )}
          </span>
        </button>
      </div>

      {erro && (
        <p role="alert" className="border-t border-error/20 px-4 py-2 text-sm text-error">
          {erro}
        </p>
      )}

      {aberto && !concluido && row && (
        <div id={painelId} className="border-t border-on-surface/8 px-3 pb-4 pt-3 sm:px-4">
          {analise.motivo && (
            <p className="mb-3 rounded-xl bg-warning/10 px-3 py-2 text-xs font-medium text-warning" role="status">
              {analise.motivo}
            </p>
          )}
          <RevisaoFaturaCampos
            item={item}
            row={row}
            rows={rows}
            session={session}
            options={options}
            bloqueado={bloqueado}
            irmaos={irmaos}
            acoes={acoes}
            onUpdate={onUpdate}
            onAplicarEstabelecimento={onAplicarEstabelecimento}
          />
        </div>
      )}
    </li>
  );
}, mesmasProps);

/** A análise é recalculada a cada edição: compara o conteúdo, não a identidade, para não redesenhar a lista inteira. */
function mesmasProps(a: RevisaoFaturaItemProps, b: RevisaoFaturaItemProps) {
  const chaves = Object.keys(a) as (keyof RevisaoFaturaItemProps)[];
  return chaves.every((k) => (k === 'analise' ? a.analise.situacao === b.analise.situacao && a.analise.motivo === b.analise.motivo : a[k] === b[k]));
}
