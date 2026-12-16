import { useNavigate } from 'react-router-dom';
import { useEffect, useId, useRef, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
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
  /** Eventos por página (padrão 10). */
  pageSize?: number;
};

const HISTORICO_PAGE_SIZE = 10;

/**
 * Histórico (trilha de auditoria) de um registro: quem, quando, por onde e o que mudou.
 * Recolhido por padrão: só busca ao expandir, 10 eventos por vez, e carrega mais ao rolar
 * até o fim da lista (rolagem infinita).
 */
export function HistoricoAuditoria({ tipo, id, pageSize = HISTORICO_PAGE_SIZE }: Props) {
  const [aberto, setAberto] = useState(false);
  const sentinelaRef = useRef<HTMLDivElement | null>(null);
  const regiaoId = useId();

  const { data, isLoading, isError, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ['auditoria', 'historico', tipo, id, 'paginado', pageSize],
    queryFn: ({ pageParam }) => auditoriaApi.historicoPaginado(tipo, id, pageParam, pageSize),
    initialPageParam: 1,
    getNextPageParam: (ultima) =>
      ultima && Array.isArray(ultima.items) && ultima.page < ultima.totalPages ? ultima.page + 1 : undefined,
    enabled: aberto,
    staleTime: 30_000
  });

  useEffect(() => {
    const alvo = sentinelaRef.current;
    if (!aberto || !alvo || !hasNextPage || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entradas) => {
      if (entradas.some((e) => e.isIntersecting) && !isFetchingNextPage) void fetchNextPage();
    }, { rootMargin: '200px' });
    observer.observe(alvo);
    return () => observer.disconnect();
  }, [aberto, hasNextPage, isFetchingNextPage, fetchNextPage, data]);

  const entradas = (data?.pages ?? []).flatMap((p) => (p && Array.isArray(p.items) ? p.items : []));
  const total = data?.pages[0]?.totalItems;

  return (
    <section aria-label="Histórico" className="bg-surface-container-low rounded-3xl p-6 border border-outline-variant/10 shadow-lg">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-expanded={aberto}
        aria-controls={regiaoId}
        className="flex w-full items-center gap-3 text-left"
      >
        <span className="material-symbols-outlined text-on-surface-variant" style={{ fontVariationSettings: "'FILL' 1" }} aria-hidden="true">
          history
        </span>
        <h3 className="font-headline font-bold text-on-surface uppercase tracking-tight">Histórico</h3>
        {typeof total === 'number' ? (
          <span className="text-[10px] font-bold uppercase tracking-wider text-on-surface-variant bg-surface-container px-2.5 py-1 rounded-full">
            {total} {total === 1 ? 'evento' : 'eventos'}
          </span>
        ) : null}
        <span className="material-symbols-outlined ml-auto text-on-surface-variant" aria-hidden="true">
          {aberto ? 'expand_less' : 'expand_more'}
        </span>
      </button>
      {aberto ? (
        <div id={regiaoId} className="mt-6">
          {isLoading ? (
            <div className="space-y-3" data-testid="historico-carregando">
              {[1, 2].map((i) => (
                <div key={i} className="h-12 bg-surface-container rounded-xl animate-pulse" />
              ))}
            </div>
          ) : isError ? (
            <p className="text-sm text-on-surface-variant">Não foi possível carregar o histórico.</p>
          ) : entradas.length === 0 ? (
            <p className="text-sm text-on-surface-variant">Nenhum evento registrado.</p>
          ) : (
            <>
              <ul>
                {entradas.map((entrada) => (
                  <HistoricoCard key={entrada.id} entrada={entrada} />
                ))}
              </ul>
              {hasNextPage ? (
                <div ref={sentinelaRef} className="flex justify-center py-2">
                  <button
                    type="button"
                    onClick={() => void fetchNextPage()}
                    disabled={isFetchingNextPage}
                    className="text-xs font-semibold text-primary hover:underline disabled:opacity-60"
                  >
                    {isFetchingNextPage ? 'Carregando…' : 'Carregar mais'}
                  </button>
                </div>
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </section>
  );
}
