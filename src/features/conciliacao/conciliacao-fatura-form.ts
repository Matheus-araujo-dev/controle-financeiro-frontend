import { z } from 'zod';
import type { CriarItemFatura, ItemFaturaConciliacao, ReembolsoFatura, SugestaoItemConciliacao } from '../../types/conciliacao-fatura';
import { modoDivisaoPendente } from '../../shared/modo-divisao';

export const camposMemoria = ['descricao', 'pagadorId', 'recebedorId', 'rateios', 'ehRecorrente', 'gerarReembolso', 'reembolsoPagadoresIds', 'pagadoresAdicionaisIds'];
const rateioSchema = z.object({ contaGerencialId: z.string(), valor: z.number().finite() });
const rascunhoSchema = z.object({
  vinculo: z.string().optional(), selecionado: z.boolean().optional(), usarValor: z.boolean().optional(),
  aceitarParcela: z.boolean().optional(),
  // O pagador foi preenchido automaticamente (memória, membro padrão da conta, sugestão ou padrão do
  // cartão) e não escolhido pela pessoa: trocar a conta gerencial pode substituí-lo.
  pagadorAutomatico: z.boolean().optional(),
  descricao: z.string(), recebedorId: z.string(), pagadorId: z.string(), formaPagamentoId: z.string(),
  pagadoresAdicionaisIds: z.array(z.string()), pagadoresValores: z.array(z.number()),
  // Com 2+ pagadores: uma conta por pessoa ou conta única (sem padrão). Opcional para rascunhos antigos.
  modoDivisao: z.enum(['', 'ContaPorPessoa', 'ContaUnica']).optional(),
  rateios: z.array(rateioSchema), observacao: z.string(), aprender: z.boolean(), camposParaAprender: z.array(z.string()),
  ehRecorrente: z.boolean(), recorrenciaTipoDia: z.enum(['DiaFixo', 'DiaUtil']), recorrenciaDia: z.number(),
  recorrenciaInicio: z.string(), recorrenciaFim: z.string(), permiteEdicao: z.boolean(), recorrenciaObservacao: z.string(),
  gerarReembolso: z.boolean(), reembolso: z.object({ parcelarIgual: z.boolean(), valorTotal: z.number(), pagadoresIds: z.array(z.string()),
    formaPagamentoId: z.string(), dataVencimento: z.string(), descricao: z.string(), observacao: z.string(), rateios: z.array(rateioSchema) })
});
export type RascunhoLancamento = z.infer<typeof rascunhoSchema>;
/** Rascunho no formato da tela, ou `null` quando o conteúdo não é um rascunho completo. */
export function lerRascunho(dados: unknown): RascunhoLancamento | null {
  const lido = rascunhoSchema.safeParse(dados);
  return lido.success ? lido.data : null;
}
export const centavos = (value: number) => Math.round((value + Number.EPSILON * Math.sign(value)) * 100);

export function normalizarEstabelecimento(descricao: string): string {
  let text = descricao.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
  text = text.replace(/(?:JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)\s*\d{2,4}\s*$/, '');
  text = text.replace(/\s*\d{1,2}\/\d{1,3}\s*$/, '');
  return text.replace(/[^A-Z0-9]+/g, ' ').trim();
}

export function applySmartFill(
  rows: Record<string, RascunhoLancamento>, itemId: string, patch: Partial<RascunhoLancamento>,
  itens: ItemFaturaConciliacao[], despesas?: Array<{ value: string; responsavelPadraoId?: string | null }>
): Record<string, RascunhoLancamento> {
  let next = rows;
  if ('pagadorId' in patch) {
    // Pagador escolhido pela pessoa: não é mais substituído ao trocar a conta.
    if (next[itemId]?.pagadorAutomatico) next = { ...next, [itemId]: { ...next[itemId], pagadorAutomatico: false } };
  } else if (patch.rateios && next[itemId]) {
    const membro = membroPadraoComum(patch.rateios, despesas);
    const linha = next[itemId];
    if (membro && (!linha.pagadorId || linha.pagadorAutomatico) && linha.pagadorId !== membro)
      next = { ...next, [itemId]: { ...linha, pagadorId: membro, pagadorAutomatico: true } };
  }
  const propagaveis = ['pagadorId', 'recebedorId', 'rateios', 'gerarReembolso', 'pagadoresAdicionaisIds', 'modoDivisao'];
  if (!propagaveis.some(c => c in patch)) return next;
  const item = itens.find(i => i.id === itemId);
  if (!item) return next;
  const key = normalizarEstabelecimento(item.descricaoOriginal);
  if (!key) return next;
  for (const sib of itens) {
    if (sib.id === itemId || sib.status !== 'Pendente') continue;
    if (normalizarEstabelecimento(sib.descricaoOriginal) !== key) continue;
    const sr = next[sib.id];
    if (!sr) continue;
    const sp: Partial<RascunhoLancamento> = {};
    if (patch.pagadorId && !sr.pagadorId) { sp.pagadorId = patch.pagadorId; sp.pagadorAutomatico = true; }
    if (patch.recebedorId && !sr.recebedorId) sp.recebedorId = patch.recebedorId;
    if (patch.rateios && sr.rateios.every(r => !r.contaGerencialId)) {
      sp.rateios = ratearValor(sib.valor, patch.rateios.map(r => ({ contaGerencialId: r.contaGerencialId, proporcao: r.valor })));
      const membro = membroPadraoComum(patch.rateios, despesas);
      if (membro && (!sr.pagadorId || sr.pagadorAutomatico) && !sp.pagadorId) { sp.pagadorId = membro; sp.pagadorAutomatico = true; }
    }
    if (patch.pagadoresAdicionaisIds?.length && !sr.pagadoresAdicionaisIds.length)
      sp.pagadoresAdicionaisIds = [...patch.pagadoresAdicionaisIds];
    // A escolha conta por pessoa/conta única acompanha os irmãos que ainda não escolheram.
    if (patch.modoDivisao && !sr.modoDivisao) sp.modoDivisao = patch.modoDivisao;
    if (patch.gerarReembolso !== undefined && sr.gerarReembolso !== patch.gerarReembolso && sib.valor > 0)
      sp.gerarReembolso = patch.gerarReembolso;
    if (Object.keys(sp).length) next = { ...next, [sib.id]: { ...sr, ...sp } };
  }
  return next;
}

type DespesaComMembro = { value: string; responsavelPadraoId?: string | null };

/**
 * Membro padrão das contas gerenciais preenchidas: com uma conta, o dela; dividido em várias, só quando
 * todas as partes têm o mesmo membro padrão. Partes ainda sem conta não contam.
 */
export function membroPadraoComum(rateios: Array<{ contaGerencialId: string }>, despesas?: DespesaComMembro[]): string | null {
  const contas = rateios.map(r => r.contaGerencialId).filter(Boolean);
  if (!contas.length || !despesas) return null;
  const membros = new Set(contas.map(id => despesas.find(d => d.value === id)?.responsavelPadraoId ?? ''));
  const [membro] = [...membros];
  return membros.size === 1 && membro ? membro : null;
}

export function ratearValor(valor: number, parcelas: { contaGerencialId: string; proporcao: number }[]) {
  const total = centavos(valor);
  const pesos = parcelas.map(r => Math.abs(r.proporcao));
  const soma = pesos.reduce((sum, n) => sum + n, 0);
  if (!parcelas.length || !soma) return [{ contaGerencialId: '', valor }];
  const valores = pesos.map(p => Math.trunc(Math.abs(total) * p / soma));
  let restante = Math.abs(total) - valores.reduce((sum, n) => sum + n, 0);
  for (let i = 0; restante > 0; i = (i + 1) % valores.length, restante--) valores[i]++;
  return parcelas.map((p, i) => ({ contaGerencialId: p.contaGerencialId, valor: Math.sign(total) * valores[i] / 100 }));
}

/**
 * Rascunho inicial de um item. Ordem de preenchimento (contrato da revisão): o que o usuário já
 * salvou (`rascunho`) → memória/histórico (`preferencias`) → sugestão automática (`sugestao`,
 * só nos campos ainda vazios). O pagador segue a ordem: memória → membro padrão da conta gerencial →
 * histórico/sugestão → padrão do cartão (ou único pagador), vinda pronta do servidor em
 * `pagadorSugeridoId`.
 */
export function criarRascunho(
  item: ItemFaturaConciliacao, vencimento: string, formaPagamentoId: string,
  extras: { pagadorPadraoId?: string | null; despesas?: Array<{ value: string; responsavelPadraoId?: string | null }> } = {}
): RascunhoLancamento {
  const saved = rascunhoSchema.safeParse(item.rascunho);
  // Rascunho gravado antes de a forma do cartão ser conhecida: completa com a forma atual.
  if (saved.success) return saved.data.formaPagamentoId || !formaPagamentoId ? saved.data : { ...saved.data, formaPagamentoId };
  const p = item.preferencias;
  const podeReembolsar = podeGerarReembolso(item.valor);
  const valorReembolso = Math.abs(item.valor);
  const base: RascunhoLancamento = {
    descricao: p?.descricao ?? item.descricaoOriginal, recebedorId: p?.recebedorId ?? '', pagadorId: p?.pagadorId ?? '',
    formaPagamentoId, pagadoresAdicionaisIds: p?.pagadoresAdicionaisIds ?? [], pagadoresValores: [],
    rateios: ratearValor(item.valor, p?.rateios ?? []), observacao: '', aprender: true, camposParaAprender: [...camposMemoria],
    ehRecorrente: !!p?.ehRecorrente && item.quantidadeParcelas === 1 && item.valor > 0, recorrenciaTipoDia: 'DiaFixo',
    recorrenciaDia: Number(item.data.slice(8, 10)), recorrenciaInicio: item.data, recorrenciaFim: '', permiteEdicao: true, recorrenciaObservacao: '',
    gerarReembolso: !!p?.gerarReembolso && podeReembolsar,
    reembolso: { parcelarIgual: false, valorTotal: valorReembolso, pagadoresIds: p?.reembolsoPagadoresIds ?? [],
      formaPagamentoId: p?.reembolsoFormaPagamentoId ?? '', dataVencimento: vencimento, descricao: `Reembolso: ${p?.descricao ?? item.descricaoOriginal}`,
      observacao: '',
      rateios: p?.reembolsoRateios?.length ? ratearValor(valorReembolso, p.reembolsoRateios) : [{ contaGerencialId: '', valor: valorReembolso }] }
  };
  const sugerido = item.sugestao ? aplicarSugestaoIA({ ...base, pagadorId: '' }, item.sugestao, item.valor, item.descricaoOriginal) : { ...base, pagadorId: '' };
  // O servidor já resolve o pagador do item (pagadorSugeridoId), com a mesma ordem do agente.
  if (item.pagadorSugeridoId !== undefined)
    return { ...sugerido, pagadorId: item.pagadorSugeridoId ?? '', pagadorAutomatico: !!item.pagadorSugeridoId };
  // Resposta sem o campo: a mesma ordem aplicada aqui — memória do estabelecimento, membro padrão da
  // conta gerencial preenchida, pagador do histórico ou da sugestão, padrão do cartão.
  const daMemoria = p?.origem === 'memoria' ? p.pagadorId : null;
  const pagadorId = daMemoria || membroPadraoComum(sugerido.rateios, extras.despesas)
    || p?.pagadorId || item.sugestao?.pagadorId || extras.pagadorPadraoId || '';
  return { ...sugerido, pagadorId, pagadorAutomatico: !!pagadorId };
}

function validarRateios(rateios: RascunhoLancamento['rateios'], valor: number) {
  if (!rateios.length || rateios.some(r => !r.contaGerencialId || !Number.isFinite(r.valor) || Math.sign(r.valor) !== Math.sign(valor))
      || rateios.reduce((sum, r) => sum + centavos(r.valor), 0) !== centavos(valor))
    throw new Error('Preencha os rateios gerenciais para fechar o valor da linha.');
}
/** Estornos (valor ≤ 0) não geram pedido de reembolso: `|valor|` viraria um valor a receber (BUG-45). */
export function podeGerarReembolso(valorItem: number) {
  return valorItem > 0;
}
export function montarReembolso(draft: RascunhoLancamento): ReembolsoFatura | null {
  if (!draft.gerarReembolso) return null;
  const r = draft.reembolso;
  if (!r.pagadoresIds.length) throw new Error('Informe ao menos um pagador do reembolso.');
  if (!r.formaPagamentoId || !r.dataVencimento || !r.descricao.trim() || r.descricao.length > 200 || r.valorTotal <= 0)
    throw new Error('Complete valor, forma de pagamento, vencimento e descrição do reembolso.');
  validarRateios(r.rateios, r.valorTotal);
  return { ...r, pagadoresIds: [...new Set(r.pagadoresIds)], observacao: r.observacao || null };
}
/** Campos obrigatórios ainda vazios, na ordem em que aparecem no item. */
export function camposFaltando(
  draft: Pick<RascunhoLancamento, 'descricao' | 'recebedorId' | 'pagadorId' | 'formaPagamentoId'> &
    Partial<Pick<RascunhoLancamento, 'pagadoresAdicionaisIds' | 'modoDivisao'>>
): string[] {
  return [
    !draft.descricao.trim() && 'descrição',
    !draft.recebedorId && 'recebedor',
    !draft.pagadorId && 'pagador',
    modoDivisaoPendente(quantidadePagadores(draft), draft.modoDivisao) && '1 conta para cada pessoa ou 1 conta com todos',
    !draft.formaPagamentoId && 'forma de pagamento'
  ].filter((x): x is string => !!x);
}
/** Pagador principal + adicionais, sem repetição. */
export function quantidadePagadores(draft: Pick<RascunhoLancamento, 'pagadorId'> & Partial<Pick<RascunhoLancamento, 'pagadoresAdicionaisIds'>>) {
  return new Set([draft.pagadorId, ...(draft.pagadoresAdicionaisIds ?? [])].filter(Boolean)).size;
}
function juntarLista(itens: string[]) {
  return itens.length === 1 ? itens[0] : `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
}
export function montarCriacao(item: ItemFaturaConciliacao, draft: RascunhoLancamento): CriarItemFatura {
  if (draft.descricao.length > 200) throw new Error('A descrição pode ter até 200 caracteres.');
  const faltando = camposFaltando(draft);
  if (faltando.length) throw new Error(`Complete ${juntarLista(faltando)}.`);
  validarRateios(draft.rateios, item.valor);
  if (draft.ehRecorrente && (item.quantidadeParcelas !== 1 || item.valor <= 0)) throw new Error('Recorrência não pode ser combinada com parcelamento ou estorno.');
  if (draft.gerarReembolso && !podeGerarReembolso(item.valor)) throw new Error('Estorno não gera reembolso: desmarque "Gerar reembolso" nesta linha.');
  return { descricao: draft.descricao.trim(), recebedorId: draft.recebedorId, pagadorId: draft.pagadorId,
    formaPagamentoId: draft.formaPagamentoId, pagadoresAdicionaisIds: draft.pagadoresAdicionaisIds.length ? draft.pagadoresAdicionaisIds : undefined,
    valoresPorPagador: draft.pagadoresValores.length ? draft.pagadoresValores : undefined,
    ...(quantidadePagadores(draft) >= 2 && draft.modoDivisao ? { modoDivisao: draft.modoDivisao } : {}),
    rateios: draft.rateios, observacao: draft.observacao || null,
    aprender: draft.aprender, camposParaAprender: draft.camposParaAprender,
    recorrencia: draft.ehRecorrente ? { tipoPeriodicidade: 'Mensal', tipoDia: draft.recorrenciaTipoDia, diaOrdemMensal: draft.recorrenciaDia,
      dataInicio: draft.recorrenciaInicio || item.data, dataFim: draft.recorrenciaFim || null,
      permiteEdicaoOcorrenciaIndividual: draft.permiteEdicao, observacao: draft.recorrenciaObservacao || null } : null,
    reembolso: montarReembolso(draft) };
}

/** Aplica a sugestão automática apenas nos campos ainda vazios, sem desfazer decisões do usuário (UX-W-20). */
export function aplicarSugestaoIA(row: RascunhoLancamento, s: Pick<SugestaoItemConciliacao, 'descricao' | 'recebedorId' | 'pagadorId' | 'contaGerencialId'>, valor: number, descricaoOriginal?: string): RascunhoLancamento {
  const next = { ...row };
  const descricaoVazia = !row.descricao.trim() || (descricaoOriginal != null && row.descricao === descricaoOriginal);
  if (s.descricao && descricaoVazia) next.descricao = s.descricao;
  if (s.recebedorId && !row.recebedorId) next.recebedorId = s.recebedorId;
  if (s.pagadorId && !row.pagadorId) next.pagadorId = s.pagadorId;
  if (s.contaGerencialId && row.rateios.every(r => !r.contaGerencialId)) next.rateios = [{ contaGerencialId: s.contaGerencialId, valor }];
  return next;
}
