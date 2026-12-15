import type {
  ConciliacaoFatura,
  ContaConciliacao,
  ItemFaturaConciliacao,
  ItemLoteFatura,
  OrigemPreenchimento
} from '../../types/conciliacao-fatura';
import { normalizeSearchText } from '../../shared/format';
import {
  centavos,
  criarRascunho,
  lerRascunho,
  montarCriacao,
  montarReembolso,
  normalizarEstabelecimento,
  podeGerarReembolso,
  ratearValor,
  type RascunhoLancamento
} from './conciliacao-fatura-form';

/** Abaixo disso a sugestão por IA não entra marcada para confirmar: o usuário precisa olhar. */
export const CONFIANCA_MINIMA_IA = 0.5;
export const VINCULO_NOVO = 'novo';
export const VINCULO_IGNORAR = 'ignorar';

export type Linhas = Record<string, RascunhoLancamento>;
export type SituacaoItem = 'pronto' | 'faltamDados' | 'conferir' | 'concluido';
export type AbaRevisao = SituacaoItem | 'todos';
export type AnaliseItem = { situacao: SituacaoItem; motivo?: string; acao?: ItemLoteFatura };
export type Analises = Record<string, AnaliseItem>;
export type OrdemRevisao = 'arquivo' | 'maior' | 'menor';

/** Texto de uma opção de cadastro pelo id ("Não informado" quando não há). */
export function nomeDaOpcao(options: { value: string; label: unknown; displayText?: string }[], id?: string | null) {
  const option = options.find((x) => x.value === id);
  if (!option) return 'Não informado';
  return option.displayText ?? (typeof option.label === 'string' ? option.label : 'Não informado');
}

// ── Origem do preenchimento ──────────────────────────────────────────────────

const ORIGENS: OrigemPreenchimento[] = ['memoria', 'historico', 'ia', 'cadastro'];
const ROTULO_ORIGEM: Record<OrigemPreenchimento, string> = { memoria: 'Memória', historico: 'Histórico', cadastro: 'Cadastro', ia: 'IA' };
const DESCRICAO_ORIGEM: Record<OrigemPreenchimento, string> = {
  memoria: 'Preenchido pelo que você já confirmou para este estabelecimento',
  historico: 'Preenchido pelos lançamentos anteriores deste estabelecimento',
  cadastro: 'Preenchido por um cadastro com o mesmo nome',
  ia: 'Sugestão da inteligência artificial'
};

export type OrigemItem = { origem: OrigemPreenchimento; confianca: number | null; rotulo: string; descricao: string; baixaConfianca: boolean };

/** De onde veio o preenchimento automático do item: memória/histórico têm prioridade sobre a sugestão. */
export function origemDoItem(item: Pick<ItemFaturaConciliacao, 'preferencias' | 'sugestao'>): OrigemItem | null {
  const bruta = item.preferencias?.origem ?? item.sugestao?.origem ?? null;
  const origem = ORIGENS.find((x) => x === bruta);
  if (!origem) return null;
  const valor = item.preferencias?.origem ? item.preferencias.confianca : item.sugestao?.confianca;
  const confianca = typeof valor === 'number' && Number.isFinite(valor) ? Math.min(1, Math.max(0, valor)) : null;
  const percentual = confianca === null ? '' : ` · ${Math.round(confianca * 100)}%`;
  return {
    origem,
    confianca,
    rotulo: `${ROTULO_ORIGEM[origem]}${percentual}`,
    descricao: `${DESCRICAO_ORIGEM[origem]}${confianca === null ? '' : ` (${Math.round(confianca * 100)}% de confiança)`}.`,
    baixaConfianca: origem === 'ia' && confianca !== null && confianca < CONFIANCA_MINIMA_IA
  };
}

// ── Linhas iniciais ──────────────────────────────────────────────────────────

const mesmaParcela = (item: ItemFaturaConciliacao, conta: ContaConciliacao) =>
  conta.numeroParcela === item.numeroParcela && conta.quantidadeParcelas === item.quantidadeParcelas;

/**
 * Monta a linha de cada item já preenchida: rascunho salvo, memória/histórico, sugestão e
 * pagador padrão do cartão (ou membro padrão da conta gerencial). O vínculo só vem pré-escolhido quando a correspondência é clara,
 * única na fatura e sem parcelamento divergente; item sem candidato vira "criar novo".
 */
export function criarLinhas(
  session: ConciliacaoFatura,
  contexto: { vencimento: string; formaPagamentoId: string; despesas?: Array<{ value: string; responsavelPadraoId?: string | null }> }
): Linhas {
  const disputas = new Map<string, number>();
  for (const item of session.itens)
    for (const c of item.candidatos) if (c.correspondenciaClara && !c.parcelamentoDivergente) disputas.set(c.contaId, (disputas.get(c.contaId) ?? 0) + 1);

  return Object.fromEntries(
    session.itens.map((item) => {
      const base = criarRascunho(item, contexto.vencimento, contexto.formaPagamentoId, { pagadorPadraoId: session.pagadorPadraoId, despesas: contexto.despesas });
      const clara = item.candidatos.find((c) => c.correspondenciaClara && !c.parcelamentoDivergente && disputas.get(c.contaId) === 1);
      const vinculo = item.contaPagarVinculadaId ?? base.vinculo ?? clara?.contaId ?? (item.candidatos.length === 0 ? VINCULO_NOVO : '');
      const selecionado = base.selecionado ?? !origemDoItem(item)?.baixaConfianca;
      return [item.id, { ...base, vinculo, selecionado, usarValor: base.usarValor ?? false, aceitarParcela: base.aceitarParcela ?? false }];
    })
  );
}

// ── Situação de cada item ────────────────────────────────────────────────────

const mensagem = (error: unknown) => (error instanceof Error ? error.message : 'Revise os dados desta linha.');

function analisarItem(item: ItemFaturaConciliacao, row: RascunhoLancamento | undefined, session: ConciliacaoFatura, ocupadas: Map<string, string>): AnaliseItem {
  if (item.status !== 'Pendente') return { situacao: 'concluido' };
  const vinculo = row?.vinculo ?? '';
  if (!row || !vinculo) {
    const divergente = item.candidatos.length > 0 && item.candidatos.every((c) => c.parcelamentoDivergente);
    return {
      situacao: 'conferir',
      motivo: divergente
        ? 'Há um lançamento parecido com parcelamento diferente. Confira antes de vincular.'
        : 'Escolha um lançamento existente, crie um novo ou ignore.'
    };
  }
  if (vinculo === VINCULO_IGNORAR) return { situacao: 'pronto', acao: { itemId: item.id, acao: 'ignorar' } };
  if (vinculo === VINCULO_NOVO) {
    try {
      return { situacao: 'pronto', acao: { itemId: item.id, acao: 'criar', criar: montarCriacao(item, row) } };
    } catch (error) {
      return { situacao: 'faltamDados', motivo: mensagem(error) };
    }
  }
  const conta = session.contasSistema.find((c) => c.id === vinculo);
  if (!conta) return { situacao: 'conferir', motivo: 'O lançamento escolhido não está mais disponível. Escolha outro.' };
  if (ocupadas.get(conta.id) !== item.id) return { situacao: 'conferir', motivo: 'Este lançamento já foi escolhido em outra linha.' };
  if (centavos(conta.valor) !== centavos(item.valor) && !row.usarValor)
    return { situacao: 'conferir', motivo: 'Os valores são diferentes: confirme o uso do valor da fatura.' };
  const parcelaDivergente = !mesmaParcela(item, conta);
  if (parcelaDivergente && !row.aceitarParcela)
    return { situacao: 'conferir', motivo: 'O parcelamento é diferente: confirme que é o mesmo lançamento.' };
  try {
    const reembolso = conta.grupoReembolsoId ? null : montarReembolso(row);
    return {
      situacao: 'pronto',
      acao: {
        itemId: item.id,
        acao: 'vincular',
        vincular: {
          contaPagarId: conta.id,
          valorEsperadoSistema: conta.valor,
          usarValorFatura: !!row.usarValor,
          aceitarParcelaDivergente: parcelaDivergente,
          aprender: row.aprender,
          camposParaAprender: row.camposParaAprender,
          reembolso
        }
      }
    };
  } catch (error) {
    return { situacao: 'faltamDados', motivo: mensagem(error) };
  }
}

/** Classifica todos os itens: pronto para confirmar, faltando dados, vínculo a conferir ou concluído. */
export function analisarSessao(session: ConciliacaoFatura, rows: Linhas): Analises {
  // Uma conta do sistema só pode ser vinculada a um item: vale o já conciliado, depois a primeira linha.
  const ocupadas = new Map<string, string>();
  for (const item of session.itens) if (item.status !== 'Pendente' && item.contaPagarVinculadaId) ocupadas.set(item.contaPagarVinculadaId, item.id);
  for (const item of session.itens) {
    const vinculo = rows[item.id]?.vinculo;
    if (item.status === 'Pendente' && vinculo && !ocupadas.has(vinculo)) ocupadas.set(vinculo, item.id);
  }
  return Object.fromEntries(session.itens.map((item) => [item.id, analisarItem(item, rows[item.id], session, ocupadas)]));
}

export type Contadores = Record<SituacaoItem, number> & { todos: number };

export function contarSituacoes(session: ConciliacaoFatura, analises: Analises): Contadores {
  const total: Contadores = { pronto: 0, faltamDados: 0, conferir: 0, concluido: 0, todos: session.itens.length };
  for (const item of session.itens) total[analises[item.id]?.situacao ?? 'conferir'] += 1;
  return total;
}

/** Aba em que a revisão abre: o que precisa de atenção primeiro; sem pendências, os prontos. */
export function abaInicial(contadores: Contadores): AbaRevisao {
  if (contadores.faltamDados) return 'faltamDados';
  if (contadores.conferir) return 'conferir';
  if (contadores.pronto) return 'pronto';
  return 'todos';
}

// ── Leitura parcial ──────────────────────────────────────────────────────────

export type ResumoLeituraParcial = { diferenca: number | null; totalImpresso: number | null; totalLido: number | null };

/**
 * Números da leitura parcial, sempre coerentes entre si. Pelo contrato, `diferencaLeitura` é o
 * total impresso no documento menos o que a leitura conseguiu somar (compras, saldo anterior e
 * pagamentos) — por isso o "lido" sai dessa conta, e não da soma dos itens da tela.
 */
export function resumoLeituraParcial(session: Pick<ConciliacaoFatura, 'diferencaLeitura' | 'totalDocumento'>): ResumoLeituraParcial {
  const diferenca = typeof session.diferencaLeitura === 'number' ? session.diferencaLeitura : null;
  const totalImpresso = typeof session.totalDocumento === 'number' ? session.totalDocumento : null;
  const totalLido = diferenca !== null && totalImpresso !== null ? Math.round((totalImpresso - diferenca) * 100) / 100 : null;
  return { diferenca, totalImpresso, totalLido };
}

/** Frases da faixa de leitura parcial: título com a diferença e detalhe com os dois totais. */
export function textoLeituraParcial(
  session: Pick<ConciliacaoFatura, 'diferencaLeitura' | 'totalDocumento'>,
  aceita: boolean,
  moeda: (valor: number) => string
): { titulo: string; detalhe: string } {
  const { diferenca, totalImpresso, totalLido } = resumoLeituraParcial(session);
  const inicio = aceita ? 'Leitura parcial aceita' : 'A leitura deste arquivo foi parcial';
  const titulo =
    diferenca === null || diferenca === 0
      ? `${inicio}.`
      : `${inicio}: ${diferenca > 0 ? 'faltam' : 'sobram'} ${moeda(Math.abs(diferenca))} em relação ao total da fatura.`;
  const totais = totalImpresso !== null && totalLido !== null ? `Total impresso na fatura: ${moeda(totalImpresso)} · lido no arquivo: ${moeda(totalLido)}. ` : '';
  const orientacao = aceita
    ? 'Você aceitou continuar com a diferença.'
    : 'Confira o arquivo: algum lançamento pode não ter sido lido. Para criar ou vincular itens é preciso aceitar a diferença.';
  return { titulo, detalhe: `${totais}${orientacao}` };
}

// ── Busca, ordenação e agrupamento ───────────────────────────────────────────

export function filtrarItens(
  itens: ItemFaturaConciliacao[],
  filtro: { aba: AbaRevisao; busca: string; analises: Analises; rows: Linhas; fixoId?: string | null }
): ItemFaturaConciliacao[] {
  const termo = normalizeSearchText(filtro.busca.trim());
  return itens.filter((item) => {
    // O item aberto continua na lista mesmo que mude de situação enquanto é editado.
    if (item.id === filtro.fixoId) return true;
    if (filtro.aba !== 'todos' && filtro.analises[item.id]?.situacao !== filtro.aba) return false;
    if (!termo) return true;
    return normalizeSearchText(`${item.descricaoOriginal} ${filtro.rows[item.id]?.descricao ?? ''}`).includes(termo);
  });
}

export function ordenarItens(itens: ItemFaturaConciliacao[], ordem: OrdemRevisao): ItemFaturaConciliacao[] {
  if (ordem === 'arquivo') return itens;
  const sinal = ordem === 'maior' ? -1 : 1;
  return [...itens].sort((a, b) => sinal * (Math.abs(a.valor) - Math.abs(b.valor)));
}

export type GrupoEstabelecimento = { chave: string; nome: string; itens: ItemFaturaConciliacao[]; total: number };

/** Agrupa pelo estabelecimento normalizado, na ordem em que cada um aparece pela primeira vez. */
export function agruparPorEstabelecimento(itens: ItemFaturaConciliacao[]): GrupoEstabelecimento[] {
  const grupos = new Map<string, GrupoEstabelecimento>();
  for (const item of itens) {
    const chave = normalizarEstabelecimento(item.descricaoOriginal) || item.id;
    const grupo = grupos.get(chave) ?? { chave, nome: item.descricaoOriginal, itens: [], total: 0 };
    grupo.itens.push(item);
    grupo.total += item.valor;
    grupos.set(chave, grupo);
  }
  return [...grupos.values()];
}

/** Outros itens pendentes do mesmo estabelecimento (os "irmãos" de um item). */
export function irmaosDoEstabelecimento(itens: ItemFaturaConciliacao[], itemId: string): ItemFaturaConciliacao[] {
  const origem = itens.find((i) => i.id === itemId);
  const chave = origem ? normalizarEstabelecimento(origem.descricaoOriginal) : '';
  if (!chave) return [];
  return itens.filter((i) => i.id !== itemId && i.status === 'Pendente' && normalizarEstabelecimento(i.descricaoOriginal) === chave);
}

// ── Preenchimento em lote ────────────────────────────────────────────────────

export type CamposLote = {
  vinculo?: typeof VINCULO_NOVO | typeof VINCULO_IGNORAR;
  pagadorId?: string;
  recebedorId?: string;
  contaGerencialId?: string;
  gerarReembolso?: boolean;
  reembolsoPagadorId?: string;
  reembolsoFormaPagamentoId?: string;
  reembolsoVencimento?: string;
  reembolsoContaGerencialId?: string;
};

export const temCamposLote = (campos: CamposLote) => Object.values(campos).some((v) => v !== undefined && v !== '');

type Despesa = { value: string; responsavelPadraoId?: string | null };

/**
 * Aplica vários campos de uma vez aos itens informados. Pagador, recebedor e conta gerencial só
 * entram em linhas que criam lançamento; campos de reembolso só em compras (estorno não gera
 * reembolso). Com `soVazios`, o que já está preenchido fica como está.
 */
export function aplicarLote(
  rows: Linhas,
  itens: ItemFaturaConciliacao[],
  campos: CamposLote,
  opcoes: { soVazios?: boolean; despesas?: Despesa[] } = {}
): { rows: Linhas; alterados: string[] } {
  const next = { ...rows };
  const alterados: string[] = [];
  const vazio = (atual: string | undefined) => !opcoes.soVazios || !atual;
  for (const item of itens) {
    const atual = rows[item.id];
    if (!atual || item.status !== 'Pendente') continue;
    let row = atual;
    if (campos.vinculo && (!opcoes.soVazios || !row.vinculo)) row = { ...row, vinculo: campos.vinculo, selecionado: true };
    if (row.vinculo === VINCULO_NOVO) {
      if (campos.pagadorId && vazio(row.pagadorId)) row = { ...row, pagadorId: campos.pagadorId, pagadorAutomatico: false };
      if (campos.recebedorId && vazio(row.recebedorId)) row = { ...row, recebedorId: campos.recebedorId };
      if (campos.contaGerencialId && (!opcoes.soVazios || row.rateios.every((r) => !r.contaGerencialId))) {
        row = { ...row, rateios: [{ contaGerencialId: campos.contaGerencialId, valor: item.valor }] };
        const responsavel = opcoes.despesas?.find((d) => d.value === campos.contaGerencialId)?.responsavelPadraoId;
        if (responsavel && (!row.pagadorId || row.pagadorAutomatico) && !campos.pagadorId) row = { ...row, pagadorId: responsavel, pagadorAutomatico: true };
      }
    }
    if (podeGerarReembolso(item.valor) && row.vinculo !== VINCULO_IGNORAR) {
      const ligar = campos.gerarReembolso ?? (campos.reembolsoPagadorId ? true : undefined);
      if (ligar !== undefined && ligar !== row.gerarReembolso) row = { ...row, gerarReembolso: ligar };
      let reembolso = row.reembolso;
      if (campos.reembolsoPagadorId && (!opcoes.soVazios || !reembolso.pagadoresIds.length)) reembolso = { ...reembolso, pagadoresIds: [campos.reembolsoPagadorId] };
      if (campos.reembolsoFormaPagamentoId && vazio(reembolso.formaPagamentoId)) reembolso = { ...reembolso, formaPagamentoId: campos.reembolsoFormaPagamentoId };
      if (campos.reembolsoVencimento && vazio(reembolso.dataVencimento)) reembolso = { ...reembolso, dataVencimento: campos.reembolsoVencimento };
      if (campos.reembolsoContaGerencialId && (!opcoes.soVazios || reembolso.rateios.every((r) => !r.contaGerencialId)))
        reembolso = { ...reembolso, rateios: [{ contaGerencialId: campos.reembolsoContaGerencialId, valor: reembolso.valorTotal }] };
      if (reembolso !== row.reembolso) row = { ...row, reembolso };
    }
    if (row !== atual) {
      next[item.id] = row;
      alterados.push(item.id);
    }
  }
  return { rows: next, alterados };
}

const proporcoes = (rateios: RascunhoLancamento['rateios']) => rateios.map((r) => ({ contaGerencialId: r.contaGerencialId, proporcao: r.valor }));

/**
 * "Aplicar a todos deste estabelecimento": copia a decisão de um item (criar/ignorar, descrição
 * ajustada, pagadores, recebedor, rateios, recorrência e reembolso) para os outros itens
 * pendentes do mesmo estabelecimento, sobrescrevendo o que houver. Linhas já vinculadas a um
 * lançamento existente não mudam.
 */
export function aplicarAoEstabelecimento(rows: Linhas, origemId: string, itens: ItemFaturaConciliacao[]): { rows: Linhas; alterados: string[] } {
  const origemItem = itens.find((i) => i.id === origemId);
  const origem = rows[origemId];
  if (!origemItem || !origem || (origem.vinculo !== VINCULO_NOVO && origem.vinculo !== VINCULO_IGNORAR)) return { rows, alterados: [] };
  const next = { ...rows };
  const alterados: string[] = [];
  const descricaoAjustada = origem.descricao.trim() && origem.descricao !== origemItem.descricaoOriginal;
  for (const irmao of irmaosDoEstabelecimento(itens, origemId)) {
    const atual = rows[irmao.id];
    if (!atual || (atual.vinculo && atual.vinculo !== VINCULO_NOVO && atual.vinculo !== VINCULO_IGNORAR)) continue;
    if (origem.vinculo === VINCULO_IGNORAR) {
      next[irmao.id] = { ...atual, vinculo: VINCULO_IGNORAR, selecionado: true };
      alterados.push(irmao.id);
      continue;
    }
    const reembolsavel = podeGerarReembolso(irmao.valor);
    const valorReembolso = Math.abs(irmao.valor);
    next[irmao.id] = {
      ...atual,
      vinculo: VINCULO_NOVO,
      selecionado: true,
      descricao: descricaoAjustada ? origem.descricao : atual.descricao,
      pagadorId: origem.pagadorId,
      pagadoresAdicionaisIds: [...origem.pagadoresAdicionaisIds],
      pagadoresValores: [],
      modoDivisao: origem.modoDivisao ?? '',
      recebedorId: origem.recebedorId,
      rateios: ratearValor(irmao.valor, proporcoes(origem.rateios)),
      aprender: origem.aprender,
      camposParaAprender: [...origem.camposParaAprender],
      ehRecorrente: origem.ehRecorrente && irmao.quantidadeParcelas === 1 && irmao.valor > 0,
      gerarReembolso: origem.gerarReembolso && reembolsavel,
      reembolso: {
        ...atual.reembolso,
        pagadoresIds: [...origem.reembolso.pagadoresIds],
        formaPagamentoId: origem.reembolso.formaPagamentoId,
        dataVencimento: origem.reembolso.dataVencimento,
        rateios: ratearValor(valorReembolso, proporcoes(origem.reembolso.rateios)).map((r) => ({ ...r, valor: Math.abs(r.valor) })),
        valorTotal: valorReembolso
      }
    };
    alterados.push(irmao.id);
  }
  return { rows: next, alterados };
}

// ── Confirmação em lote ──────────────────────────────────────────────────────

/** Itens pendentes, marcados e prontos, na ordem do arquivo. */
export function itensParaConfirmar(session: ConciliacaoFatura, rows: Linhas, analises: Analises): ItemFaturaConciliacao[] {
  return session.itens.filter((item) => item.status === 'Pendente' && rows[item.id]?.selecionado && analises[item.id]?.situacao === 'pronto');
}

export function montarLote(session: ConciliacaoFatura, rows: Linhas, analises: Analises): ItemLoteFatura[] {
  return itensParaConfirmar(session, rows, analises).map((item) => analises[item.id].acao!);
}

export function emBlocos<T>(lista: T[], tamanho: number): T[][] {
  const blocos: T[][] = [];
  for (let i = 0; i < lista.length; i += tamanho) blocos.push(lista.slice(i, i + tamanho));
  return blocos;
}

// ── Cópia local do rascunho (por sessão) ─────────────────────────────────────

export const COPIA_LOCAL_PREFIX = 'conciliacao-fatura-rascunho';

/** Linhas ainda não gravadas no servidor, guardadas no navegador para sobreviver a um fechamento. */
export function lerCopiaLocal(key: string | null): Linhas {
  if (!key) return {};
  try {
    const raw = JSON.parse(window.localStorage.getItem(key) ?? 'null') as { rows?: unknown } | null;
    if (!raw || typeof raw.rows !== 'object' || raw.rows === null) return {};
    const linhas: Linhas = {};
    for (const [itemId, dados] of Object.entries(raw.rows)) {
      const linha = lerRascunho(dados);
      if (linha) linhas[itemId] = linha;
    }
    return linhas;
  } catch {
    // Cópia ilegível ou armazenamento indisponível: vale o que veio do servidor.
    return {};
  }
}

/** Devolve `false` quando o navegador recusou a gravação (cota ou modo privado). */
export function gravarCopiaLocal(key: string | null, rows: Linhas): boolean {
  if (!key) return false;
  try {
    if (Object.keys(rows).length) window.localStorage.setItem(key, JSON.stringify({ salvoEm: new Date().toISOString(), rows }));
    else window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
