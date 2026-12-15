import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ComboBox } from '../../components/forms/ComboBox';
import { Button } from '../../components/ui/Button';
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard';
import { formatCurrencyBRL } from '../../shared/currency';
import { formatDateBR } from '../../shared/date';
import { pluralize } from '../../shared/format';
import { hasOpenModal } from '../../shared/modal-stack';
import { notify } from '../../store/notification-store';
import type { ConciliacaoFatura, ItemFaturaConciliacao } from '../../types/conciliacao-fatura';
import {
  abaInicial,
  agruparPorEstabelecimento,
  contarSituacoes,
  filtrarItens,
  irmaosDoEstabelecimento,
  itensParaConfirmar,
  ordenarItens,
  textoLeituraParcial,
  type AbaRevisao,
  type Linhas,
  type OrdemRevisao
} from './conciliacao-fatura-revisao';
import type { AcoesCriacao, OpcoesConciliacao } from './RevisaoFaturaCampos';
import { RevisaoFaturaItem } from './RevisaoFaturaItem';
import { RevisaoFaturaLote } from './RevisaoFaturaLote';
import { useRevisaoFatura } from './useRevisaoFatura';

/** Itens desenhados de início e a cada avanço da rolagem (no lugar da paginação). */
const BLOCO_ITENS = 60;
const PREFERENCIA_AGRUPAR = 'conciliacao-fatura:agrupar';
const SEM_LINHAS: Linhas = {};

// `curto` é o rótulo visível em telas estreitas; o nome acessível continua o completo.
const ABAS: { aba: AbaRevisao; rotulo: string; curto?: string }[] = [
  { aba: 'pronto', rotulo: 'Prontos' },
  { aba: 'faltamDados', rotulo: 'Faltam dados', curto: 'Faltam' },
  { aba: 'conferir', rotulo: 'Conferir vínculo', curto: 'Conferir' },
  { aba: 'concluido', rotulo: 'Concluídos' },
  { aba: 'todos', rotulo: 'Todos' }
];
const ORDENS: { value: OrdemRevisao; label: string }[] = [
  { value: 'arquivo', label: 'Ordem do arquivo' },
  { value: 'maior', label: 'Maior valor' },
  { value: 'menor', label: 'Menor valor' }
];
const TEXTO_SALVAMENTO = { salvo: 'Rascunho salvo', pendente: 'Alterações por salvar…', salvando: 'Salvando rascunho…', erro: 'Rascunho não salvo' };

function lerPreferenciaAgrupar() {
  try {
    return window.localStorage.getItem(PREFERENCIA_AGRUPAR) === '1';
  } catch {
    // Sem armazenamento: a lista abre na ordem do arquivo.
    return false;
  }
}

function digitando(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLInputElement && target.type === 'checkbox') return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

type Props = {
  faturaId: string;
  sessaoInicial: ConciliacaoFatura;
  fatura: { cartaoNome: string; dataVencimento: string };
  options: OpcoesConciliacao;
  acoes?: AcoesCriacao;
  debounceMs?: number;
};

/**
 * Revisão de uma fatura importada, feita para volume: os itens chegam preenchidos, a lista
 * filtra por situação (prontos, faltam dados, conferir vínculo, concluídos), agrupa por
 * estabelecimento, preenche vários campos em lote e confirma tudo com um pedido só.
 */
export function RevisaoFatura({ faturaId, sessaoInicial, fatura, options, acoes, debounceMs }: Props) {
  const formaPagamentoId = sessaoInicial.contasSistema[0]?.formaPagamentoId ?? options.formas.find((f) => f.ehCartao)?.value ?? '';
  const sairRef = useRef<() => void>(() => undefined);
  // Cabeçalho fixo em cima e rodapé de confirmação embaixo: o que ganha foco ou é rolado até a vista
  // para fora dos dois (campos do item aberto não ficam escondidos atrás do rodapé).
  useEffect(() => {
    const raiz = document.documentElement;
    const anterior = { topo: raiz.style.scrollPaddingTop, base: raiz.style.scrollPaddingBottom };
    raiz.style.scrollPaddingTop = '6rem';
    raiz.style.scrollPaddingBottom = 'calc(env(safe-area-inset-bottom) + 10rem)';
    return () => {
      raiz.style.scrollPaddingTop = anterior.topo;
      raiz.style.scrollPaddingBottom = anterior.base;
    };
  }, []);
  const motivoBloqueioId = useId();
  const revisao = useRevisaoFatura({
    faturaId,
    sessaoInicial,
    vencimento: fatura.dataVencimento,
    formaPagamentoId,
    despesas: options.despesas,
    debounceMs,
    onConcluida: () => sairRef.current()
  });
  const { session, rows, analises, erros, salvamento, confirmando, confirmar, update, selecionar } = revisao;
  // Com gravação automática e cópia local, só há o que perder quando o servidor recusou o rascunho.
  const guard = useUnsavedChangesGuard(salvamento.estado === 'erro');
  useEffect(() => {
    sairRef.current = () => {
      notify('success', 'Fatura conferida', 'Todos os itens do arquivo foram processados.');
      guard.navigate(`/faturas/${faturaId}`);
    };
  });

  const contadores = useMemo(() => contarSituacoes(session, analises), [session, analises]);
  const [aba, setAba] = useState<AbaRevisao>(() => abaInicial(contadores));
  const [busca, setBusca] = useState('');
  const [ordem, setOrdem] = useState<OrdemRevisao>('arquivo');
  const [agrupar, setAgrupar] = useState(lerPreferenciaAgrupar);
  const [loteAberto, setLoteAberto] = useState(false);
  const [abertoId, setAbertoId] = useState<string | null>(null);
  const [limite, setLimite] = useState(BLOCO_ITENS);
  const lista = useRef<HTMLDivElement>(null);
  const sentinela = useRef<HTMLDivElement>(null);

  const visiveis = useMemo(
    () => ordenarItens(filtrarItens(session.itens, { aba, busca, analises, rows, fixoId: abertoId }), ordem),
    [session.itens, aba, busca, analises, rows, abertoId, ordem]
  );
  const desenhados = useMemo(() => visiveis.slice(0, limite), [visiveis, limite]);
  const grupos = useMemo(() => (agrupar ? agruparPorEstabelecimento(desenhados) : null), [agrupar, desenhados]);
  const pendentesVisiveis = useMemo(() => visiveis.filter((i) => i.status === 'Pendente'), [visiveis]);
  // Só item pronto pode ser marcado: a seleção mostra exatamente o que será enviado.
  const prontosVisiveis = useMemo(() => visiveis.filter((i) => analises[i.id]?.situacao === 'pronto'), [visiveis, analises]);
  const paraConfirmar = useMemo(() => itensParaConfirmar(session, rows, analises), [session, rows, analises]);
  const totalConfirmar = paraConfirmar.reduce((soma, item) => soma + item.valor, 0);
  const irmaosPorItem = useMemo(() => {
    const mapa = new Map<string, number>();
    if (abertoId) mapa.set(abertoId, irmaosDoEstabelecimento(session.itens, abertoId).length);
    return mapa;
  }, [session.itens, abertoId]);
  const precisaAceite = !!session.leituraParcial && !session.leituraParcialAceita;
  const somaItens = session.itens.reduce((soma, item) => soma + item.valor, 0);
  const leitura = textoLeituraParcial(session, !precisaAceite, formatCurrencyBRL);
  const semVinculo = session.contasSistema.filter((c) => !session.itens.some((i) => i.contaPagarVinculadaId === c.id || rows[i.id]?.vinculo === c.id));
  const temReembolso = useMemo(() => Object.values(rows).some((r) => r.gerarReembolso), [rows]);
  const semSugestao = session.itens.some((i) => analises[i.id]?.situacao === 'faltamDados');

  const mudarFiltro = (acao: () => void) => {
    acao();
    setLimite(BLOCO_ITENS);
  };
  const alternar = useCallback((itemId: string) => setAbertoId((atual) => (atual === itemId ? null : itemId)), []);

  // Rolagem progressiva: mais itens entram quando o fim da lista aparece.
  useEffect(() => {
    const alvo = sentinela.current;
    if (!alvo || typeof IntersectionObserver === 'undefined' || limite >= visiveis.length) return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setLimite((n) => n + BLOCO_ITENS);
    }, { rootMargin: '600px' });
    observer.observe(alvo);
    return () => observer.disconnect();
  }, [limite, visiveis.length]);

  // Depois de confirmar: leva o usuário à primeira linha que o servidor recusou.
  const primeiroErro = session.itens.find((i) => erros[i.id])?.id;
  useEffect(() => {
    if (!primeiroErro) return;
    setAba('todos');
    setBusca('');
    setLimite(Math.max(BLOCO_ITENS, session.itens.findIndex((i) => i.id === primeiroErro) + 1));
    setAbertoId(primeiroErro);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só quando muda a primeira linha com erro
  }, [primeiroErro]);
  useEffect(() => {
    if (!abertoId) return;
    const alvo = lista.current?.querySelector<HTMLElement>(`[data-item-id="${abertoId}"]`);
    alvo?.scrollIntoView?.({ block: 'nearest' });
  }, [abertoId]);

  const bloqueiaConfirmar = confirmando || paraConfirmar.length === 0 || precisaAceite;

  // Atalhos: J/K ou setas entre itens, Enter abre (botão nativo), X marca, Ctrl+Enter confirma.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || hasOpenModal()) return;
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        // O atalho respeita os mesmos bloqueios do botão (leitura parcial sem aceite, nada pronto).
        if (!bloqueiaConfirmar) void confirmar();
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey || digitando(event.target)) return;
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      const linhas = Array.from(lista.current?.querySelectorAll<HTMLButtonElement>('[data-revisao-linha]:not(:disabled)') ?? []);
      const ativa = document.activeElement instanceof HTMLElement ? document.activeElement.closest<HTMLElement>('[data-item-id]') : null;
      const indice = ativa ? linhas.findIndex((b) => b.closest('[data-item-id]') === ativa) : -1;
      const naLinha = document.activeElement instanceof HTMLElement && document.activeElement.matches('[data-revisao-linha]');
      const proximo = key === 'j' || (key === 'ArrowDown' && naLinha);
      const anterior = key === 'k' || (key === 'ArrowUp' && naLinha);
      if (proximo || anterior) {
        if (!linhas.length) return;
        event.preventDefault();
        const destino = indice < 0 ? 0 : Math.min(linhas.length - 1, Math.max(0, indice + (proximo ? 1 : -1)));
        linhas[destino].focus();
        linhas[destino].scrollIntoView?.({ block: 'nearest' });
      } else if (key === 'x' && ativa?.dataset.itemId) {
        const id = ativa.dataset.itemId;
        event.preventDefault();
        if (analises[id]?.situacao === 'pronto') selecionar([id], !rows[id]?.selecionado);
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [confirmar, selecionar, rows, analises, bloqueiaConfirmar]);

  function renderItem(item: ItemFaturaConciliacao) {
    const aberto = abertoId === item.id;
    return (
      <RevisaoFaturaItem
        key={item.id}
        item={item}
        row={rows[item.id]}
        rows={aberto ? rows : SEM_LINHAS}
        analise={analises[item.id]}
        session={session}
        options={options}
        aberto={aberto}
        bloqueado={confirmando}
        erro={erros[item.id]}
        irmaos={irmaosPorItem.get(item.id) ?? 0}
        acoes={acoes}
        onAlternar={alternar}
        onUpdate={update}
        onAplicarEstabelecimento={revisao.aplicarEstabelecimento}
      />
    );
  }

  const concluidos = contadores.concluido;
  const percentual = contadores.todos ? Math.round((concluidos / contadores.todos) * 100) : 0;

  return (
    <div className="space-y-4" {...guard.formProps}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-eyebrow font-black uppercase tracking-widest text-on-surface-variant">
            {fatura.cartaoNome} · vencimento {formatDateBR(fatura.dataVencimento)}
          </p>
          <h2 className="break-all font-headline text-lg font-bold text-on-surface">{session.nomeArquivo}</h2>
          <p className="mt-1 text-sm text-on-surface-variant">
            {pluralize(contadores.todos, 'lançamento', 'lançamentos')} · {formatCurrencyBRL(somaItens)}
            {session.totalDocumento != null && ` · total impresso ${formatCurrencyBRL(session.totalDocumento)}`}
          </p>
        </div>
        <Button to={`/faturas/${faturaId}`} variant="secondary" size="sm">
          Voltar à fatura
        </Button>
      </header>

      {session.leituraParcial && (
        <section
          aria-label="Leitura parcial"
          className={`rounded-2xl border p-4 text-sm ${precisaAceite ? 'border-warning/40 bg-warning/10' : 'border-on-surface/8 bg-surface-container-low'}`}
        >
          <p className="font-semibold text-on-surface">{leitura.titulo}</p>
          <p className="mt-1 text-on-surface-variant">{leitura.detalhe}</p>
          {precisaAceite && (
            <Button className="mt-3" size="sm" variant="secondary" loading={revisao.aceitando} disabled={revisao.aceitando} onClick={() => void revisao.aceitarLeituraParcial()}>
              Continuar mesmo assim
            </Button>
          )}
        </section>
      )}
      {session.avisoLeitura && !session.leituraParcial && (
        <p role="status" className="rounded-2xl border border-on-surface/8 bg-surface-container-low p-4 text-sm text-on-surface">
          {session.avisoLeitura}
        </p>
      )}

      {revisao.erroGeral && (
        <p role="alert" className="rounded-2xl border border-error/30 bg-error/10 p-3 text-sm font-medium text-error">
          {revisao.erroGeral}
        </p>
      )}
      {revisao.resumo && (
        <p role="status" className={`rounded-2xl border p-3 text-sm font-medium ${revisao.resumo.falhas ? 'border-warning/40 bg-warning/10 text-on-surface' : 'border-primary/30 bg-primary/10 text-on-surface'}`}>
          {pluralize(revisao.resumo.concluidos, 'item confirmado', 'itens confirmados')}
          {revisao.resumo.falhas > 0 && `; ${pluralize(revisao.resumo.falhas, 'item com erro continua', 'itens com erro continuam')} na lista com o motivo.`}
          {revisao.resumo.falhas === 0 && '.'}
        </p>
      )}
      {revisao.mensagem && (
        <p role="status" className="text-sm text-on-surface-variant">
          {revisao.mensagem}
        </p>
      )}

      <div className="space-y-3">
        {/* Os filtros quebram linha em vez de rolar para fora da tela (360–390 px). */}
        <div role="group" aria-label="Filtrar por situação" className="flex flex-wrap gap-2">
          {ABAS.map(({ aba: valor, rotulo, curto }) => {
            const quantidade = valor === 'todos' ? contadores.todos : contadores[valor];
            const ativa = aba === valor;
            return (
              <button
                key={valor}
                type="button"
                aria-pressed={ativa}
                aria-label={`${rotulo} ${quantidade}`}
                onClick={() => mudarFiltro(() => setAba(valor))}
                className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border px-2.5 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                  ativa ? 'border-primary/50 bg-primary/15 text-primary' : 'border-on-surface/10 bg-surface-container text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {curto ? (
                  <>
                    <span aria-hidden="true" className="sm:hidden">{curto}</span>
                    <span aria-hidden="true" className="hidden sm:inline">{rotulo}</span>
                  </>
                ) : (
                  <span aria-hidden="true">{rotulo}</span>
                )}
                <span aria-hidden="true" className={`rounded-md px-1.5 py-0.5 text-xs ${ativa ? 'bg-primary/20' : 'bg-on-surface/8'}`}>{quantidade}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_12rem]">
          <label className="relative block">
            <span className="sr-only">Buscar lançamento</span>
            <span aria-hidden="true" className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xl text-on-surface-variant">
              search
            </span>
            <input
              type="search"
              value={busca}
              onChange={(e) => mudarFiltro(() => setBusca(e.target.value))}
              placeholder="Buscar lançamento"
              className="h-11 w-full rounded-xl border border-on-surface/12 bg-surface-container pl-10 pr-3 text-sm text-on-surface outline-none placeholder:text-outline focus-visible:ring-2 focus-visible:ring-primary/40"
            />
          </label>
          <ComboBox compact aria-label="Ordenar por" value={ordem} options={ORDENS} onChange={(v) => mudarFiltro(() => setOrdem((v || 'arquivo') as OrdemRevisao))} />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            aria-pressed={agrupar}
            icon={<span aria-hidden="true" className="material-symbols-outlined text-base">workspaces</span>}
            onClick={() => {
              const novo = !agrupar;
              setAgrupar(novo);
              try {
                window.localStorage.setItem(PREFERENCIA_AGRUPAR, novo ? '1' : '0');
              } catch {
                // Sem armazenamento a preferência vale só nesta visita.
              }
            }}
          >
            {agrupar ? 'Agrupado por estabelecimento' : 'Agrupar por estabelecimento'}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            aria-expanded={loteAberto}
            onClick={() => setLoteAberto((v) => !v)}
            icon={<span aria-hidden="true" className="material-symbols-outlined text-base">edit_note</span>}
          >
            Preencher em lote
          </Button>
          {semSugestao && (
            <Button
              size="sm"
              variant="secondary"
              loading={revisao.sugerindo}
              disabled={revisao.sugerindo || confirmando}
              onClick={() => void revisao.sugerir()}
              icon={<span aria-hidden="true" className="material-symbols-outlined text-base">auto_awesome</span>}
            >
              {revisao.sugerindo ? 'Buscando sugestões…' : 'Pedir sugestões'}
            </Button>
          )}
          {prontosVisiveis.length > 0 && (
            <>
              <Button size="sm" variant="ghost" disabled={confirmando} onClick={() => selecionar(prontosVisiveis.map((i) => i.id), true)}>
                Marcar visíveis
              </Button>
              <Button size="sm" variant="ghost" disabled={confirmando} onClick={() => selecionar(prontosVisiveis.map((i) => i.id), false)}>
                Desmarcar visíveis
              </Button>
            </>
          )}
        </div>
        <p className="hidden text-xs text-on-surface-variant lg:block">
          Atalhos: <kbd className="font-semibold">J</kbd>/<kbd className="font-semibold">K</kbd> ou setas mudam de item ·{' '}
          <kbd className="font-semibold">Enter</kbd> abre · <kbd className="font-semibold">X</kbd> marca · <kbd className="font-semibold">Ctrl</kbd>+
          <kbd className="font-semibold">Enter</kbd> confirma · <kbd className="font-semibold">?</kbd> mostra todos
        </p>

        {loteAberto && (
          <RevisaoFaturaLote
            quantidade={pendentesVisiveis.length}
            options={options}
            disabled={confirmando}
            reembolsoAberto={temReembolso}
            onApply={(campos, soVazios) => revisao.preencherEmLote(pendentesVisiveis, campos, soVazios)}
          />
        )}
      </div>

      <div ref={lista}>
        {visiveis.length === 0 ? (
          <p className="rounded-2xl border border-on-surface/8 bg-surface-container-low p-6 text-center text-sm text-on-surface-variant">
            {busca ? 'Nenhum lançamento corresponde à busca.' : 'Nenhum item nesta situação.'}
          </p>
        ) : grupos ? (
          <div className="space-y-4">
            {grupos.map((grupo) =>
              grupo.itens.length === 1 ? (
                <ul key={grupo.chave} className="space-y-2">
                  {renderItem(grupo.itens[0])}
                </ul>
              ) : (
                <section key={grupo.chave} aria-label={`Estabelecimento ${grupo.nome}`} className="space-y-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
                    <h3 className="min-w-0 truncate text-sm font-bold text-on-surface">
                      {grupo.nome} <span className="font-medium text-on-surface-variant">· {grupo.itens.length} itens</span>
                    </h3>
                    <span className="text-xs font-bold text-on-surface-variant">{formatCurrencyBRL(grupo.total)}</span>
                  </div>
                  <ul className="space-y-2">{grupo.itens.map(renderItem)}</ul>
                </section>
              )
            )}
          </div>
        ) : (
          <ul className="space-y-2" aria-label="Lançamentos da fatura">
            {desenhados.map(renderItem)}
          </ul>
        )}
        {limite < visiveis.length && (
          <div ref={sentinela} className="pt-3 text-center">
            <Button size="sm" variant="secondary" onClick={() => setLimite((n) => n + BLOCO_ITENS)}>
              Mostrar mais ({visiveis.length - limite} restantes)
            </Button>
          </div>
        )}
      </div>

      {session.contasSistema.length > 0 && (
        <details className="rounded-2xl border border-on-surface/8 bg-surface-container-low p-4">
          <summary className="cursor-pointer text-sm font-bold text-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
            Lançamentos da fatura sem item no arquivo ({semVinculo.length})
          </summary>
          <div className="mt-2 space-y-1 text-sm">
            {semVinculo.map((c) => (
              <p key={c.id}>
                <Link className="text-primary" to={`/contas-pagar/${c.id}`}>
                  {c.descricao}
                </Link>{' '}
                · {formatCurrencyBRL(c.valor)}
              </p>
            ))}
            {!semVinculo.length && <p className="text-on-surface-variant">Todos os lançamentos do sistema têm um item correspondente.</p>}
          </div>
        </details>
      )}

      {/* Faixa opaca do rodapé até a barra de navegação: o conteúdo rolado não aparece entre os dois. */}
      <div className="sticky bottom-0 z-30 -mx-1 bg-surface px-1 pb-[calc(var(--safe-bottom)+4.5rem)] pt-2 lg:pb-3">
      <div
        role="region"
        aria-label="Confirmação"
        data-revisao-rodape
        className="overflow-hidden rounded-2xl border border-on-surface/12 bg-surface-container shadow-[0_-8px_30px_rgba(0,0,0,0.25)]"
      >
        <div
          role="progressbar"
          aria-label="Itens concluídos"
          aria-valuemin={0}
          aria-valuemax={contadores.todos}
          aria-valuenow={concluidos}
          aria-valuetext={`${concluidos} de ${contadores.todos} concluídos`}
          className="h-1 bg-on-surface/10"
        >
          <div className="h-full bg-primary transition-[width]" style={{ width: `${percentual}%` }} />
        </div>
        <div className="flex items-center justify-between gap-3 px-3 py-1.5">
          <div className="min-w-0 flex-1">
            <p className="m-0 truncate text-sm font-semibold leading-5 text-on-surface">
              {pluralize(paraConfirmar.length, 'pronto', 'prontos')} · {formatCurrencyBRL(totalConfirmar)}
            </p>
            <p className="m-0 line-clamp-2 text-xs leading-4 text-on-surface-variant">
              {precisaAceite && salvamento.estado !== 'erro' && (
                <span id={motivoBloqueioId} className="text-warning">
                  Aceite a leitura parcial.
                </span>
              )}
              <span className={precisaAceite && salvamento.estado !== 'erro' ? 'sr-only' : undefined}>
                {concluidos} de {contadores.todos} concluídos ·{' '}
                <span role="status" className={salvamento.estado === 'erro' ? 'text-error' : undefined}>
                  {TEXTO_SALVAMENTO[salvamento.estado]}
                  {salvamento.estado === 'erro' && salvamento.erro ? `: ${salvamento.erro}` : ''}
                </span>
              </span>
              {salvamento.estado === 'erro' && (
                <button type="button" className="ml-2 font-semibold text-primary underline" onClick={() => void revisao.salvarAgora()}>
                  Tentar de novo
                </button>
              )}
            </p>
          </div>
          <Button
            className="shrink-0"
            disabled={bloqueiaConfirmar}
            loading={confirmando}
            aria-describedby={precisaAceite && salvamento.estado !== 'erro' ? motivoBloqueioId : undefined}
            onClick={() => void confirmar()}
          >
            {confirmando && revisao.progresso
              ? `Confirmando ${revisao.progresso.feitos} de ${revisao.progresso.total}…`
              : `Confirmar ${pluralize(paraConfirmar.length, 'item', 'itens')}`}
          </Button>
        </div>
      </div>
      </div>
      {guard.dialog}
    </div>
  );
}
