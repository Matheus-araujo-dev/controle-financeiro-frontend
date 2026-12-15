import { createElement, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { AppDataTable, type TableColumnsType } from '../../components/data/AppDataTable';
import { PageState } from '../../components/states/PageState';
import { manualMcpApi } from '../../services/http/manual-mcp-api';
import { getApiErrorMessage } from '../../services/http/api-error';
import { notify } from '../../store/notification-store';
import { achatarCampos, filtrarIndice, type LinhaCampo } from './manual-mcp-helpers';
import {
  VISAO_GERAL_MANUAL,
  type EntradaIndiceManual,
  type ManualFerramenta,
  type ReceitaManual
} from '../../types/manual-mcp';

const REMARK_PLUGINS = [remarkGfm];

// O manual é texto do próprio sistema, mas links seguem como texto: nada sai da aplicação.
// (createElement: tabela de conteúdo Markdown, não listagem — ver table-standard.test.)
const MARKDOWN_COMPONENTS: Components = {
  table: ({ children }) => <div className="overflow-x-auto">{createElement('table', { className: 'manual-mcp__table' }, children)}</div>,
  a: ({ children }) => <span className="underline decoration-dotted">{children}</span>
};

const COLUNAS_CAMPOS: TableColumnsType<LinhaCampo> = [
  {
    title: 'Campo',
    key: 'caminho',
    mobileRole: 'title',
    render: (_: unknown, campo: LinhaCampo) => (
      <span className="font-mono text-xs">
        {campo.caminho}
        {campo.obrigatorio && <span className="ml-1 text-error" title="Obrigatório">*</span>}
      </span>
    )
  },
  { title: 'Tipo', key: 'tipo', dataIndex: 'tipo', mobileRole: 'subtitle', render: (tipo: string) => <span className="font-mono text-xs">{tipo}</span> },
  {
    title: 'Valores',
    key: 'valores',
    render: (_: unknown, campo: LinhaCampo) =>
      campo.valores?.length ? <span className="font-mono text-xs">{campo.valores.join(' | ')}</span> : campo.padrao ? <span className="font-mono text-xs">{campo.padrao}</span> : '—'
  },
  { title: 'Descrição', key: 'descricao', render: (_: unknown, campo: LinhaCampo) => <span className="text-xs">{campo.descricao ?? '—'}</span> }
];

async function copiarReceita(json: string) {
  try {
    await navigator.clipboard.writeText(json);
    notify('success', 'Copiado', 'Receita na área de transferência.');
  } catch {
    notify('error', 'Não foi possível copiar', 'Selecione o JSON exibido e copie manualmente.');
  }
}

function Receita({ receita }: { receita: ReceitaManual }) {
  return (
    <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-low p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-on-surface">{receita.titulo}</p>
        <button
          type="button"
          onClick={() => void copiarReceita(receita.json)}
          aria-label={`Copiar JSON: ${receita.titulo}`}
          className="inline-flex h-8 items-center gap-1 rounded-xl border border-primary/40 bg-primary/10 px-2 text-xs font-semibold text-primary hover:bg-primary/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <span className="material-symbols-outlined text-base leading-none" aria-hidden="true">content_copy</span>
          Copiar
        </button>
      </div>
      <pre className="overflow-x-auto rounded-xl bg-surface-container p-3 text-xs"><code>{receita.json}</code></pre>
    </div>
  );
}

function PaginaManual({ manual }: { manual: ManualFerramenta }) {
  const campos = useMemo(() => achatarCampos(manual.campos), [manual.campos]);
  const ehVisaoGeral = manual.ferramenta === VISAO_GERAL_MANUAL;
  return (
    <article className="flex flex-col gap-5" aria-label={`Manual de ${manual.ferramenta}`}>
      <header className="flex flex-col gap-1">
        <h2 className="font-headline text-xl font-bold text-on-surface">{ehVisaoGeral ? 'Visão geral' : <span className="font-mono">{manual.ferramenta}</span>}</h2>
        {manual.resumo && <p className="text-sm text-on-surface-variant">{manual.resumo}</p>}
        {!ehVisaoGeral && (
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-full bg-surface-container-high px-2 py-0.5">{manual.grupoTitulo}</span>
            <span className="rounded-full bg-surface-container-high px-2 py-0.5">{manual.somenteLeitura ? 'Somente leitura' : 'Escrita (pede confirmação)'}</span>
            {manual.aceitaLote && <span className="rounded-full bg-surface-container-high px-2 py-0.5">Aceita lote</span>}
          </div>
        )}
      </header>

      {manual.secoes.map((secao) =>
        secao.chave === 'campos' && campos.length > 0 ? (
          <section key={secao.chave} className="flex flex-col gap-2">
            <h3 className="font-headline text-base font-bold text-on-surface">{secao.titulo}</h3>
            <AppDataTable ariaLabel="Campos da ferramenta" rowKey="caminho" dataSource={campos} columns={COLUNAS_CAMPOS} pagination={false} size="small" />
          </section>
        ) : (
          <section key={secao.chave} className="flex flex-col gap-2">
            <h3 className="font-headline text-base font-bold text-on-surface">{secao.titulo}</h3>
            <div className="agent-markdown text-sm text-on-surface">
              <Markdown remarkPlugins={REMARK_PLUGINS} components={MARKDOWN_COMPONENTS}>{secao.markdown}</Markdown>
            </div>
          </section>
        )
      )}

      {manual.receitas.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="font-headline text-base font-bold text-on-surface">Receitas</h3>
          {manual.receitas.map((receita, i) => <Receita key={`${receita.titulo}-${i}`} receita={receita} />)}
        </section>
      )}
    </article>
  );
}

function ItemIndice({ entrada, ativa, onSelecionar }: { entrada: EntradaIndiceManual; ativa: boolean; onSelecionar: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onSelecionar}
        aria-current={ativa ? 'page' : undefined}
        className={`w-full rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-surface-container-high ${ativa ? 'bg-primary/10 text-primary' : ''}`}
      >
        <span className="block font-mono text-xs font-semibold">{entrada.ferramenta}</span>
        <span className="block text-xs text-on-surface-variant">{entrada.resumo}</span>
      </button>
    </li>
  );
}

export function ManualMcpPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const selecionada = searchParams.get('ferramenta') || VISAO_GERAL_MANUAL;
  const [busca, setBusca] = useState('');

  const indice = useQuery({ queryKey: ['mcp-manual', 'indice'], queryFn: manualMcpApi.indice, staleTime: Infinity });
  const pagina = useQuery({ queryKey: ['mcp-manual', selecionada], queryFn: () => manualMcpApi.ferramenta(selecionada), staleTime: Infinity });

  const grupos = useMemo(() => filtrarIndice(indice.data?.grupos ?? [], busca), [indice.data, busca]);

  const selecionar = (ferramenta: string) => {
    setSearchParams(ferramenta === VISAO_GERAL_MANUAL ? {} : { ferramenta });
  };

  if (indice.isLoading) return <PageState state="loading" title="Carregando manual..." />;
  if (indice.isError || !indice.data) {
    return (
      <PageState
        state="error"
        title="Não foi possível carregar o manual"
        subtitle={getApiErrorMessage(indice.error)}
        actionLabel="Tentar novamente"
        onAction={() => void indice.refetch()}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-3xl border border-outline-variant/10 bg-surface-container-low p-4 text-sm text-on-surface-variant">
        <p>
          Guia das ferramentas que um agente externo (MCP) usa com uma chave de API. O próprio agente lê este conteúdo pela ferramenta{' '}
          <span className="font-mono">consultar_manual</span>.
        </p>
      </div>
      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <nav aria-label="Índice do manual" className="flex flex-col gap-3 rounded-3xl border border-outline-variant/10 bg-surface-container-low p-3 lg:max-h-[calc(100vh-12rem)] lg:overflow-y-auto">
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar ferramenta"
            aria-label="Buscar ferramenta"
            className="h-10 rounded-xl border border-outline-variant/30 bg-surface px-3 text-sm"
          />
          <ul>
            <ItemIndice
              entrada={{ ferramenta: VISAO_GERAL_MANUAL, resumo: 'Regras comuns: confirmação, lote, desfazer.', somenteLeitura: true, aceitaLote: false }}
              ativa={selecionada === VISAO_GERAL_MANUAL}
              onSelecionar={() => selecionar(VISAO_GERAL_MANUAL)}
            />
          </ul>
          {grupos.length === 0 && <p className="px-2 text-xs text-on-surface-variant">Nenhuma ferramenta encontrada.</p>}
          {grupos.map((grupo) => (
            <div key={grupo.chave}>
              <p className="px-2 pb-1 text-xs font-bold uppercase tracking-wide text-on-surface-variant">{grupo.titulo}</p>
              <ul>
                {grupo.ferramentas.map((entrada) => (
                  <ItemIndice
                    key={entrada.ferramenta}
                    entrada={entrada}
                    ativa={entrada.ferramenta === selecionada}
                    onSelecionar={() => selecionar(entrada.ferramenta)}
                  />
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="min-w-0 rounded-3xl border border-outline-variant/10 bg-surface-container-low p-4">
          {pagina.isLoading ? (
            <PageState state="loading" title="Carregando ferramenta..." />
          ) : pagina.isError || !pagina.data ? (
            <PageState
              state="error"
              title="Ferramenta não encontrada"
              subtitle={getApiErrorMessage(pagina.error)}
              actionLabel="Ver visão geral"
              onAction={() => selecionar(VISAO_GERAL_MANUAL)}
            />
          ) : (
            <PaginaManual manual={pagina.data} />
          )}
        </div>
      </div>
    </div>
  );
}
