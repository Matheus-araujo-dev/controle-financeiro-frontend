import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { DateInput } from '../../components/forms/DateInput';
import { SelectFilter } from '../../components/layout/SelectFilter';
import { PageState } from '../../components/states/PageState';
import { Button } from '../../components/ui/Button';
import { auditoriaApi } from '../../services/http/auditoria-api';
import { getApiErrorMessage } from '../../services/http/api-error';
import { formatDateTimeBR } from '../../shared/date';
import type { AuditoriaEntrada, AuditoriaFiltros } from '../../types/auditoria';
import { AlteracoesBloco, OrigemBadge } from './HistoricoAuditoria';
import { acaoColor, rotaDaEntidade } from './rotas-entidade';
import { COMPACT_VIEWPORT_QUERY, useMediaQuery } from '../../hooks/useMediaQuery';
import { groupByDay } from '../../components/data/mobile-day-groups';

const TAMANHO_PAGINA = 25;

/** Dia local (yyyy-mm-dd) de um instante UTC, para agrupar por dia. */
function isoLocalDay(utc: string) {
  const d = new Date(utc);
  if (Number.isNaN(d.getTime())) return utc;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const FILTROS_VAZIOS: AuditoriaFiltros = { tipo: '', de: '', ate: '', autorId: '', origem: '', acao: '' };

function resumoAlteracoes(entrada: AuditoriaEntrada) {
  const primeiras = entrada.alteracoes.slice(0, 2).map((a) => `${a.campo}: ${a.antes ?? '—'} → ${a.depois ?? '—'}`);
  const resto = entrada.alteracoes.length - primeiras.length;
  return resto > 0 ? `${primeiras.join(' · ')} · +${resto}` : primeiras.join(' · ');
}

function LinhaAuditoria({ entrada, compacto = false }: { entrada: AuditoriaEntrada; compacto?: boolean }) {
  const navigate = useNavigate();
  const [aberta, setAberta] = useState(false);
  const rota = entrada.entidadeExcluida ? null : rotaDaEntidade(entrada.tipoEntidade, entrada.entidadeId);

  if (compacto) {
    const hora = new Date(entrada.ocorreuEmUtc).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    return (
      <li className="min-w-0 rounded-2xl border border-on-surface/5 bg-surface-container px-3 py-2.5" data-testid="auditoria-card">
        <div className="flex min-w-0 items-baseline justify-between gap-2">
          {rota ? (
            <button type="button" onClick={() => navigate(rota)} className="min-w-0 truncate text-left text-sm font-bold text-primary">
              {entrada.entidadeDescricao}
            </button>
          ) : (
            <span className="min-w-0 truncate text-sm font-bold text-on-surface">
              {entrada.entidadeDescricao}{entrada.entidadeExcluida ? ' (excluído)' : ''}
            </span>
          )}
          <span className="shrink-0 text-[11px] font-semibold text-on-surface-variant">{hora}</span>
        </div>
        <div className="mt-0.5 flex min-w-0 items-center justify-between gap-2">
          <span className="min-w-0 truncate text-xs text-on-surface">{entrada.tipoEntidadeRotulo} · por {entrada.realizadoPor}</span>
          <span className={`shrink-0 rounded-full border px-1.5 py-px text-[10px] font-bold uppercase ${acaoColor(entrada.acao)}`}>{entrada.acao}</span>
        </div>
        <div className="mt-0.5 flex min-w-0 items-center gap-2 text-[11px] text-on-surface-variant">
          <OrigemBadge origem={entrada.origem} rotulo={entrada.origemRotulo} />
          {entrada.alteracoes.length > 0 ? (
            <button type="button" aria-expanded={aberta} onClick={() => setAberta((v) => !v)} className="flex min-w-0 flex-1 items-center gap-1 text-left">
              <span className="min-w-0 truncate">{aberta ? 'Ocultar alterações' : resumoAlteracoes(entrada)}</span>
            </button>
          ) : null}
        </div>
        {aberta ? <div className="mt-2"><AlteracoesBloco entrada={entrada} /></div> : null}
      </li>
    );
  }

  return (
    <li className="rounded-2xl border border-on-surface/5 bg-surface-container-low p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider border ${acaoColor(entrada.acao)}`}>
          {entrada.acao}
        </span>
        <span className="text-[11px] text-on-surface-variant">{entrada.tipoEntidadeRotulo}</span>
        <OrigemBadge origem={entrada.origem} rotulo={entrada.origemRotulo} />
        <span className="ml-auto text-[11px] text-on-surface-variant">{formatDateTimeBR(entrada.ocorreuEmUtc)}</span>
      </div>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-2">
        {rota ? (
          <button
            type="button"
            onClick={() => navigate(rota)}
            className="text-left text-sm font-semibold text-primary hover:underline"
          >
            {entrada.entidadeDescricao}
          </button>
        ) : (
          <span className="text-sm font-semibold text-on-surface">
            {entrada.entidadeDescricao}
            {entrada.entidadeExcluida ? <span className="ml-1 text-xs font-normal text-on-surface-variant">(excluído)</span> : null}
          </span>
        )}
        <span className="text-xs text-on-surface-variant">por {entrada.realizadoPor}</span>
      </div>
      {entrada.alteracoes.length > 0 ? (
        <div className="mt-2">
          <button
            type="button"
            aria-expanded={aberta}
            onClick={() => setAberta((v) => !v)}
            className="flex w-full items-center gap-1 text-left text-xs text-on-surface-variant hover:text-on-surface"
          >
            <span className={`material-symbols-outlined text-[14px] transition-transform ${aberta ? 'rotate-180' : ''}`} aria-hidden="true">expand_more</span>
            <span className="truncate">{aberta ? 'Ocultar alterações' : resumoAlteracoes(entrada)}</span>
          </button>
          {aberta ? <div className="mt-2"><AlteracoesBloco entrada={entrada} /></div> : null}
        </div>
      ) : null}
    </li>
  );
}

/** Auditoria da família (administrador): todas as alterações, com filtros, mais recentes primeiro. */
export function AuditoriaPage() {
  const compacto = useMediaQuery(COMPACT_VIEWPORT_QUERY);
  const [filtros, setFiltros] = useState<AuditoriaFiltros>(FILTROS_VAZIOS);
  const [page, setPage] = useState(1);

  const opcoes = useQuery({ queryKey: ['auditoria', 'opcoes'], queryFn: auditoriaApi.opcoes, staleTime: 5 * 60_000 });
  const lista = useQuery({
    queryKey: ['auditoria', 'lista', filtros, page],
    queryFn: () => auditoriaApi.listar({ ...filtros, page, pageSize: TAMANHO_PAGINA }),
    placeholderData: keepPreviousData
  });

  function alterar(campo: keyof AuditoriaFiltros, valor: string) {
    setFiltros((atual) => ({ ...atual, [campo]: valor }));
    setPage(1);
  }

  const { opcoesTipo, opcoesOrigem, opcoesAcao, opcoesAutor } = useMemo(() => {
    const comTodos = (itens: Array<{ label?: string | null; value?: string | null }> | null | undefined) => [
      { label: 'Todos', value: '' },
      ...(itens ?? []).map((o) => ({ label: o.label ?? '', value: o.value ?? '' }))
    ];
    const d = opcoes.data;
    return {
      opcoesTipo: comTodos(d?.tiposEntidade?.map((o) => ({ label: o.rotulo, value: o.codigo }))),
      opcoesOrigem: comTodos(d?.origens?.map((o) => ({ label: o.rotulo, value: o.codigo }))),
      opcoesAcao: comTodos(d?.acoes?.map((o) => ({ label: o.rotulo, value: o.codigo }))),
      opcoesAutor: comTodos(d?.autores?.map((a) => ({ label: a.nome, value: a.id })))
    };
  }, [opcoes.data]);

  const temFiltro = Object.values(filtros).some((v) => v);
  const dados = lista.data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-headline text-2xl font-bold text-on-surface">Auditoria</h1>
        <p className="text-sm text-on-surface-variant">
          Quem alterou o quê, quando e por onde (tela, MCP, importações, recorrência automática).
        </p>
      </div>

      <section aria-label="Filtros" className="grid grid-cols-1 gap-3 rounded-3xl border border-outline-variant/10 bg-surface-container-low p-4 sm:grid-cols-2 lg:grid-cols-3">
        <label className="flex flex-col gap-1 text-xs text-on-surface-variant">
          De
          <DateInput compact aria-label="Data inicial" value={filtros.de} onChange={(v) => alterar('de', v)} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-on-surface-variant">
          Até
          <DateInput compact aria-label="Data final" value={filtros.ate} onChange={(v) => alterar('ate', v)} />
        </label>
        <div className="flex flex-col gap-1 text-xs text-on-surface-variant">
          Tipo
          <SelectFilter ariaLabel="Tipo de registro" options={opcoesTipo} value={filtros.tipo ?? ''} onChange={(v) => alterar('tipo', v)} />
        </div>
        <div className="flex flex-col gap-1 text-xs text-on-surface-variant">
          Autor
          <SelectFilter ariaLabel="Autor" options={opcoesAutor} value={filtros.autorId ?? ''} onChange={(v) => alterar('autorId', v)} />
        </div>
        <div className="flex flex-col gap-1 text-xs text-on-surface-variant">
          Origem
          <SelectFilter ariaLabel="Origem" options={opcoesOrigem} value={filtros.origem ?? ''} onChange={(v) => alterar('origem', v)} />
        </div>
        <div className="flex flex-col gap-1 text-xs text-on-surface-variant">
          Ação
          <SelectFilter ariaLabel="Ação" options={opcoesAcao} value={filtros.acao ?? ''} onChange={(v) => alterar('acao', v)} />
        </div>
        {temFiltro ? (
          <div className="sm:col-span-2 lg:col-span-3">
            <Button variant="ghost" onClick={() => { setFiltros(FILTROS_VAZIOS); setPage(1); }}>Limpar filtros</Button>
          </div>
        ) : null}
      </section>

      {lista.isLoading ? (
        <PageState state="loading" title="Carregando auditoria..." />
      ) : lista.isError ? (
        <PageState
          state="error"
          title="Não foi possível carregar a auditoria"
          subtitle={getApiErrorMessage(lista.error)}
          actionLabel="Tentar novamente"
          onAction={() => void lista.refetch()}
        />
      ) : !dados || dados.items.length === 0 ? (
        <PageState
          state="empty"
          title="Nenhuma alteração encontrada"
          subtitle={temFiltro ? 'Ajuste os filtros para ver outros registros.' : 'As alterações feitas no espaço aparecem aqui.'}
          icon="history"
        />
      ) : (
        <>
          <p className="text-xs text-on-surface-variant">
            {dados.totalItems} {dados.totalItems === 1 ? 'alteração' : 'alterações'}
          </p>
          {compacto ? (
            <div>
              {groupByDay(dados.items, (e) => isoLocalDay(e.ocorreuEmUtc)).map((grupo) => (
                <section key={grupo.key} aria-label={grupo.label} data-testid="auditoria-dia">
                  <h3 className="sticky top-(--shell-header-h) z-10 m-0 bg-surface/95 px-1 pb-1 pt-3 text-[11px] font-black tracking-widest text-on-surface-variant backdrop-blur">{grupo.label}</h3>
                  <ul className="m-0 grid min-w-0 grid-cols-1 list-none gap-2 p-0">
                    {grupo.items.map((entrada) => <LinhaAuditoria key={entrada.id} entrada={entrada} compacto />)}
                  </ul>
                </section>
              ))}
            </div>
          ) : (
            <ul className="space-y-3">
              {dados.items.map((entrada) => (
                <LinhaAuditoria key={entrada.id} entrada={entrada} />
              ))}
            </ul>
          )}
          {dados.totalPages > 1 ? (
            <nav aria-label="Paginação" className="flex items-center justify-center gap-3">
              <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Anterior</Button>
              <span className="text-xs text-on-surface-variant">Página {dados.page} de {dados.totalPages}</span>
              <Button variant="secondary" disabled={page >= dados.totalPages} onClick={() => setPage((p) => p + 1)}>Próxima</Button>
            </nav>
          ) : null}
        </>
      )}
    </div>
  );
}
