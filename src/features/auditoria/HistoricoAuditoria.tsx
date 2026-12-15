import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { auditoriaApi } from '../../services/http/auditoria-api';
import type { AlteracaoCampo } from '../../types/financeiro';
import type { AuditoriaEntrada, TipoEntidadeAuditoria } from '../../types/auditoria';
import { formatDateTimeBR } from '../../shared/date';
import { acaoColor, acaoIcon, iconeOrigem } from './rotas-entidade';

/** "campo: antes → depois"; na criação só o valor inicial. */
export function AlteracaoRow({ campo, antes, depois, mostrarAntes }: AlteracaoCampo & { mostrarAntes: boolean }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 py-1.5 border-b border-on-surface/5 last:border-0 text-xs">
      <div className="min-w-0">
        <div className="text-on-surface-variant truncate">{campo}</div>
        {mostrarAntes ? (
          <div className="truncate text-on-surface-variant/70 line-through" title="Valor anterior">
            {antes ?? '—'}
          </div>
        ) : null}
      </div>
      <span className="material-symbols-outlined text-[12px] text-on-surface-variant shrink-0" aria-hidden="true">arrow_forward</span>
      <div className="text-on-surface truncate text-right font-medium" title={depois ?? undefined}>
        {depois ?? <span className="italic text-on-surface-variant">—</span>}
      </div>
    </div>
  );
}

export function OrigemBadge({ origem, rotulo }: { origem: string | null | undefined; rotulo: string }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold border border-on-surface/10 bg-surface-container text-on-surface-variant"
      title={`Origem: ${rotulo}`}
    >
      <span className="material-symbols-outlined text-[12px]" aria-hidden="true">{iconeOrigem(origem)}</span>
      {rotulo}
    </span>
  );
}

export function AlteracoesBloco({ entrada }: { entrada: AuditoriaEntrada }) {
  if (entrada.alteracoes.length === 0) return null;
  const isCriacao = entrada.acao === 'Criação';
  const isExclusao = entrada.acao === 'Exclusão';
  return (
    <div className="bg-surface-container rounded-xl p-3">
      <p className="text-[10px] font-bold uppercase tracking-wider text-on-surface-variant mb-2">
        {isCriacao ? 'Dados iniciais' : isExclusao ? 'Dados no momento da exclusão' : 'Campos alterados'}
      </p>
      {entrada.alteracoes.map((alt, i) => (
        <AlteracaoRow key={i} {...alt} mostrarAntes={!isCriacao} />
      ))}
    </div>
  );
}

function HistoricoCard({ entrada }: { entrada: AuditoriaEntrada }) {
  const navigate = useNavigate();
  const colorClass = acaoColor(entrada.acao);
  const regraId = entrada.regraRecorrenciaId;
  return (
    <li className="flex gap-3">
      <div className="flex flex-col items-center">
        <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 border ${colorClass}`}>
          <span className="material-symbols-outlined text-[14px]" style={{ fontVariationSettings: "'FILL' 1" }} aria-hidden="true">
            {acaoIcon(entrada.acao)}
          </span>
        </div>
        <div className="w-px flex-1 bg-on-surface/8 mt-1" />
      </div>
      <div className="pb-6 flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2 mb-1">
          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider border ${colorClass}`}>
            {entrada.acao}
          </span>
          <span className="text-[10px] text-on-surface-variant">{formatDateTimeBR(entrada.ocorreuEmUtc)}</span>
          <OrigemBadge origem={entrada.origem} rotulo={entrada.origemRotulo} />
        </div>
        {regraId ? (
          <button
            type="button"
            onClick={() => navigate(`/recorrencias/${regraId}`)}
            className="mb-2 flex items-center gap-1 text-xs text-primary hover:underline truncate"
          >
            <span className="material-symbols-outlined text-[12px]" style={{ fontVariationSettings: "'FILL' 1" }} aria-hidden="true">
              autorenew
            </span>
            {entrada.realizadoPor}
          </button>
        ) : (
          <p className="text-xs text-on-surface-variant truncate mb-2">{entrada.realizadoPor}</p>
        )}
        <AlteracoesBloco entrada={entrada} />
      </div>
    </li>
  );
}

type Props = {
  tipo: TipoEntidadeAuditoria;
  id: string;
};

/** Histórico (trilha de auditoria) de um registro: quem, quando, por onde e o que mudou. */
export function HistoricoAuditoria({ tipo, id }: Props) {
  const { data: historico, isLoading } = useQuery({
    queryKey: ['auditoria', 'historico', tipo, id],
    queryFn: () => auditoriaApi.historico(tipo, id),
    staleTime: 30_000
  });

  const cabecalho = (
    <span className="material-symbols-outlined text-on-surface-variant" style={{ fontVariationSettings: "'FILL' 1" }} aria-hidden="true">
      history
    </span>
  );

  if (isLoading) {
    return (
      <section aria-label="Histórico" className="bg-surface-container-low rounded-3xl p-6 border border-outline-variant/10 shadow-lg">
        <div className="flex items-center gap-3 mb-4">
          {cabecalho}
          <h3 className="font-headline font-bold text-on-surface uppercase tracking-tight">Histórico</h3>
        </div>
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-12 bg-surface-container rounded-xl animate-pulse" />
          ))}
        </div>
      </section>
    );
  }

  // Resposta inesperada (ex.: API antiga sem o endpoint) não pode derrubar a tela que hospeda o histórico.
  if (!Array.isArray(historico) || historico.length === 0) return null;

  const ordenado = [...historico].sort((a, b) => (b.ocorreuEmUtc ?? '').localeCompare(a.ocorreuEmUtc ?? ''));

  return (
    <section aria-label="Histórico" className="bg-surface-container-low rounded-3xl p-6 border border-outline-variant/10 shadow-lg">
      <div className="flex items-center gap-3 mb-6">
        {cabecalho}
        <h3 className="font-headline font-bold text-on-surface uppercase tracking-tight">Histórico</h3>
        <span className="ml-auto text-[10px] font-bold uppercase tracking-wider text-on-surface-variant bg-surface-container px-2.5 py-1 rounded-full">
          {historico.length} {historico.length === 1 ? 'evento' : 'eventos'}
        </span>
      </div>
      <ul>
        {ordenado.map((entrada) => (
          <HistoricoCard key={entrada.id} entrada={entrada} />
        ))}
      </ul>
    </section>
  );
}
