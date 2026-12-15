import { useState, type ReactNode } from 'react';
import { Select } from 'antd';
import { Checkbox } from '../../components/forms/Checkbox';
import { ComboBox, type ComboBoxOption } from '../../components/forms/ComboBox';
import { DateInput } from '../../components/forms/DateInput';
import { formInlineFieldClass } from '../../components/forms/FormPrimitives';
import { StatusBadge } from '../../components/data/StatusBadge';
import { Button } from '../../components/ui/Button';
import { CurrencyInput } from '../../shared/CurrencyInput';
import { formatCurrencyBRL } from '../../shared/currency';
import { formatDateBR } from '../../shared/date';
import type { ConciliacaoFatura, ContaConciliacao, ItemFaturaConciliacao } from '../../types/conciliacao-fatura';
import { camposMemoria, centavos, podeGerarReembolso, ratearValor, type RascunhoLancamento } from './conciliacao-fatura-form';
import { nomeDaOpcao, VINCULO_IGNORAR, VINCULO_NOVO, type Linhas } from './conciliacao-fatura-revisao';
import { PagadoresCell } from './PagadoresCell';
import { PreviaReembolsoCell } from './PreviaReembolsoCell';
import { RateiosCell } from './RateiosCell';

export type OpcoesConciliacao = {
  recebedores: ComboBoxOption[];
  pagadores: ComboBoxOption[];
  formas: (ComboBoxOption & { ehCartao?: boolean })[];
  despesas: (ComboBoxOption & { responsavelPadraoId?: string | null })[];
  receitas: ComboBoxOption[];
};

export type AcoesCriacao = {
  onAddRecebedor?: () => void;
  onAddPagador?: () => void;
  onAddContaGerencial?: () => void;
};

/** Área de texto com a aparência dos demais campos (fundo, contorno e foco). */
const TEXTAREA = `${formInlineFieldClass} h-auto min-h-control resize-y py-2.5`;

const ROTULOS_MEMORIA = ['Descrição', 'Pagador', 'Recebedor', 'Rateios', 'Recorrência', 'Gerar reembolso', 'Pagadores do reembolso', 'Pagadores adicionais'];

function Campo({ titulo, children, className = '' }: { titulo: string; children: ReactNode; className?: string }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <p className="mb-1 text-eyebrow font-bold uppercase tracking-wider text-on-surface-variant">{titulo}</p>
      {children}
    </div>
  );
}

/**
 * Campos que a memória guarda, como chips alternáveis (com espaço e área de toque própria).
 * No celular começa recolhido num resumo ("8 campos lembrados · Editar").
 */
export function MemoriaCampos({ value, disabled, onChange }: { value: string[]; disabled: boolean; onChange: (v: string[]) => void }) {
  const [editando, setEditando] = useState(false);
  const opcoes = camposMemoria.map((campo, i) => ({ value: campo, label: ROTULOS_MEMORIA[i] }));
  const resumo = value.length === 1 ? '1 campo lembrado' : `${value.length} campos lembrados`;
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 md:hidden">
        <span className="text-xs text-on-surface-variant">{resumo}</span>
        <button
          type="button"
          aria-expanded={editando}
          className="tap-44 text-xs font-semibold text-primary"
          onClick={() => setEditando((v) => !v)}
        >
          {editando ? 'Concluir' : 'Editar'}
        </button>
      </div>
      <div role="group" aria-label="Campos para lembrar" className={`flex-wrap gap-2 ${editando ? 'flex' : 'max-md:hidden md:flex'}`}>
        {opcoes.map((o) => {
          const ativo = value.includes(o.value);
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={ativo}
              disabled={disabled}
              onClick={() => onChange(ativo ? value.filter((v) => v !== o.value) : [...value, o.value])}
              className={`inline-flex min-h-8 items-center gap-1 rounded-full border px-3 text-xs font-semibold transition-colors disabled:opacity-60 ${
                ativo ? 'border-primary/40 bg-primary/12 text-primary' : 'border-on-surface/12 text-on-surface-variant hover:border-on-surface/25'
              }`}
            >
              <span aria-hidden="true" className="material-symbols-outlined text-sm leading-none">{ativo ? 'check' : 'add'}</span>
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

type Props = {
  item: ItemFaturaConciliacao;
  row: RascunhoLancamento;
  rows: Linhas;
  session: ConciliacaoFatura;
  options: OpcoesConciliacao;
  bloqueado: boolean;
  irmaos: number;
  acoes?: AcoesCriacao;
  onUpdate: (itemId: string, patch: Partial<RascunhoLancamento>) => void;
  onAplicarEstabelecimento: (itemId: string) => void;
};

/** Editor de um item aberto: o que fazer com ele (criar, vincular ou ignorar) e os dados do lançamento. */
export function RevisaoFaturaCampos({ item, row, rows, session, options, bloqueado, irmaos, acoes, onUpdate, onAplicarEstabelecimento }: Props) {
  const update = (patch: Partial<RascunhoLancamento>) => onUpdate(item.id, patch);
  const refund = (patch: Partial<RascunhoLancamento['reembolso']>) => update({ reembolso: { ...row.reembolso, ...patch } });
  const vinculo = row.vinculo ?? '';
  const novo = vinculo === VINCULO_NOVO;
  const ignorar = vinculo === VINCULO_IGNORAR;
  const conta = session.contasSistema.find((c) => c.id === vinculo);
  const reembolsavel = podeGerarReembolso(item.valor) && !ignorar;
  const reembolsoGerado = !!conta?.grupoReembolsoId;
  const parcelaDivergente = (c: ContaConciliacao) => c.numeroParcela !== item.numeroParcela || c.quantidadeParcelas !== item.quantidadeParcelas;
  const ocupada = (contaId: string) =>
    session.itens.some((other) => other.id !== item.id && (other.contaPagarVinculadaId === contaId || (other.status === 'Pendente' && rows[other.id]?.vinculo === contaId)));
  const escolher = (contaId: string) => update({ vinculo: contaId, selecionado: true, usarValor: false, aceitarParcela: false });
  const candidatos = item.candidatos
    .map((c) => ({ candidato: c, conta: session.contasSistema.find((x) => x.id === c.contaId) }))
    .filter((x): x is { candidato: (typeof item.candidatos)[number]; conta: ContaConciliacao } => !!x.conta);
  const impedeRecorrencia = item.quantidadeParcelas > 1 || item.valor < 0;
  const diferenca = conta ? centavos(item.valor) - centavos(conta.valor) : 0;

  return (
    <div className="space-y-4">
      <Campo titulo="O que fazer com este item">
        {candidatos.length > 0 && (
          <ul className="mb-2 space-y-1.5" aria-label="Lançamentos parecidos já no sistema">
            {candidatos.map(({ candidato, conta: c }) => {
              const escolhido = vinculo === c.id;
              const indisponivel = !escolhido && ocupada(c.id);
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    aria-pressed={escolhido}
                    disabled={bloqueado || indisponivel}
                    onClick={() => escolher(c.id)}
                    className={`flex min-h-11 w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border px-3 py-2 text-left text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-60 ${
                      escolhido ? 'border-primary/50 bg-primary/10' : 'border-on-surface/10 bg-surface-container hover:border-on-surface/25'
                    }`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-on-surface">
                        {escolhido ? 'Vinculado a' : 'Vincular a'}: {c.descricao}
                      </span>
                      <span className="block text-xs text-on-surface-variant">
                        {formatDateBR(c.dataCompra)} · {formatCurrencyBRL(c.valor)} · parcela {c.numeroParcela}/{c.quantidadeParcelas} · {candidato.motivo} (
                        {candidato.pontos} pontos)
                      </span>
                    </span>
                    {candidato.parcelamentoDivergente ? (
                      <StatusBadge tone="warning" label="A conferir: parcelamento diferente" />
                    ) : candidato.correspondenciaClara ? (
                      <StatusBadge tone="success" label="Correspondência clara" />
                    ) : (
                      <StatusBadge tone="neutral" label="Possível" />
                    )}
                    {indisponivel && <span className="text-xs text-on-surface-variant">Já escolhido em outra linha</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <div className="max-w-xl">
          <ComboBox
            compact
            aria-label={`Destino de ${item.descricaoOriginal}`}
            value={vinculo}
            disabled={bloqueado}
            placeholder="Criar novo, ignorar ou escolher um lançamento"
            options={[
              { value: VINCULO_NOVO, label: 'Criar novo lançamento' },
              { value: VINCULO_IGNORAR, label: 'Ignorar item' },
              ...session.contasSistema
                .filter((c) => Math.sign(c.valor) === Math.sign(item.valor))
                .sort((a, b) => Number(parcelaDivergente(a)) - Number(parcelaDivergente(b)) || Math.abs(b.valor) - Math.abs(a.valor))
                .map((c) => ({
                  value: c.id,
                  label: `${c.descricao} · ${formatCurrencyBRL(c.valor)}${parcelaDivergente(c) ? ` · parcela ${c.numeroParcela}/${c.quantidadeParcelas}` : ''}`,
                  disabled: c.id !== vinculo && ocupada(c.id)
                }))
            ]}
            onChange={escolher}
          />
        </div>
        {conta && (
          <div className="mt-2 space-y-2 text-sm">
            <p className="text-xs text-on-surface-variant">
              Ao vincular, o lançamento mantém descrição, pagador, rateios, recorrência e reembolso que já tem no sistema.
            </p>
            {diferenca !== 0 && (
              <Checkbox checked={!!row.usarValor} disabled={bloqueado} onChange={(e) => update({ usarValor: e.target.checked })}>
                Usar o valor da fatura (diferença de {formatCurrencyBRL(diferenca / 100)})
              </Checkbox>
            )}
            {parcelaDivergente(conta) && (
              <Checkbox checked={!!row.aceitarParcela} disabled={bloqueado} onChange={(e) => update({ aceitarParcela: e.target.checked })}>
                É o mesmo lançamento, mesmo com parcelamento diferente (sistema: {conta.numeroParcela}/{conta.quantidadeParcelas}; fatura:{' '}
                {item.numeroParcela}/{item.quantidadeParcelas})
              </Checkbox>
            )}
          </div>
        )}
        {ignorar && <p className="mt-2 text-xs text-on-surface-variant">Nada será criado para este item.</p>}
      </Campo>

      {novo && (
        <div className="grid grid-cols-1 gap-x-4 gap-y-3 md:grid-cols-2">
          <Campo titulo="Descrição">
            <input
              type="text"
              className={formInlineFieldClass}
              aria-label={`Descrição de ${item.descricaoOriginal}`}
              maxLength={200}
              value={row.descricao}
              disabled={bloqueado}
              onChange={(e) => update({ descricao: e.target.value })}
            />
          </Campo>
          <Campo titulo="Recebedor">
            <ComboBox
              compact
              aria-label={`Recebedor de ${item.descricaoOriginal}`}
              options={options.recebedores}
              value={row.recebedorId}
              disabled={bloqueado}
              onChange={(recebedorId) => update({ recebedorId })}
              onAddNew={acoes?.onAddRecebedor}
              addNewLabel="Novo recebedor"
            />
          </Campo>
          <Campo titulo="Pagadores">
            <PagadoresCell
              pagadorId={row.pagadorId}
              adicionaisIds={row.pagadoresAdicionaisIds}
              modoDivisao={row.modoDivisao ?? ''}
              idPrefix={`item-${item.id}`}
              valores={row.pagadoresValores}
              total={item.valor}
              options={options.pagadores}
              disabled={bloqueado}
              onChange={update}
              onAddNew={acoes?.onAddPagador}
            />
          </Campo>
          <Campo titulo="Conta gerencial / rateios">
            <RateiosCell
              value={row.rateios}
              total={item.valor}
              options={options.despesas}
              disabled={bloqueado}
              onChange={(rateios) => update({ rateios })}
              onAddContaGerencial={acoes?.onAddContaGerencial}
            />
          </Campo>
        </div>
      )}

      {conta && (
        <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-eyebrow font-bold uppercase tracking-wider text-on-surface-variant">Pagador</dt>
            <dd>{nomeDaOpcao(options.pagadores, conta.pagadorId)}</dd>
          </div>
          <div>
            <dt className="text-eyebrow font-bold uppercase tracking-wider text-on-surface-variant">Recebedor</dt>
            <dd>{nomeDaOpcao(options.recebedores, conta.recebedorId)}</dd>
          </div>
          <div>
            <dt className="text-eyebrow font-bold uppercase tracking-wider text-on-surface-variant">Conta gerencial</dt>
            <dd>
              {conta.rateios.map((r) => `${nomeDaOpcao(options.despesas, r.contaGerencialId)} (${formatCurrencyBRL(r.valor)})`).join(', ') || 'Não informado'}
            </dd>
          </div>
        </dl>
      )}

      {(novo || conta) && (
        <details className="group max-md:-mx-1 max-md:border-y max-md:border-on-surface/8 md:rounded-xl md:border md:border-on-surface/8 md:bg-surface-container/40" open={row.gerarReembolso || row.ehRecorrente || !!row.observacao || undefined}>
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-xl px-1 py-2 md:px-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold leading-5 text-on-surface">Mais opções</span>
              <span className="block text-xs leading-4 text-on-surface-variant">
                Reembolso{novo ? ', recorrência, observação' : ''} e memória
              </span>
            </span>
            <span aria-hidden="true" className="material-symbols-outlined shrink-0 text-xl leading-none text-on-surface-variant transition-transform group-open:rotate-180">
              expand_more
            </span>
          </summary>
          <div className="grid grid-cols-1 gap-x-4 gap-y-5 border-t border-on-surface/8 px-1 pb-4 pt-4 md:grid-cols-2 md:px-3">
            <Campo titulo="Reembolso" className="md:col-span-2">
              {reembolsoGerado ? (
                <p className="text-sm text-on-surface-variant">Este lançamento já tem reembolso gerado.</p>
              ) : (
                <div className="space-y-3">
                  <Checkbox checked={row.gerarReembolso} disabled={bloqueado || !reembolsavel} onChange={(e) => update({ gerarReembolso: e.target.checked })}>
                    Gerar reembolso (outra pessoa devolve este valor)
                  </Checkbox>
                  {!podeGerarReembolso(item.valor) && <p className="text-xs text-on-surface-variant">Estorno não gera reembolso.</p>}
                  {row.gerarReembolso && (
                    <div className="grid grid-cols-1 gap-x-4 gap-y-3 md:grid-cols-2">
                      <Campo titulo="Quem devolve">
                        <Select
                          mode="multiple"
                          className="w-full"
                          aria-label={`Pagadores do reembolso de ${item.descricaoOriginal}`}
                          disabled={bloqueado}
                          value={row.reembolso.pagadoresIds}
                          options={options.pagadores}
                          placeholder="Escolha quem devolve"
                          onChange={(pagadoresIds) => refund({ pagadoresIds })}
                        />
                      </Campo>
                      <Campo titulo="Valor do reembolso">
                        <CurrencyInput
                          className={`${formInlineFieldClass} text-right tabular-nums`}
                          aria-label="Valor do reembolso"
                          commitOn="blur"
                          disabled={bloqueado}
                          value={row.reembolso.valorTotal}
                          onChange={(v) => {
                            const valorTotal = Number(v ?? 0);
                            refund({
                              valorTotal,
                              rateios: ratearValor(
                                valorTotal,
                                row.reembolso.rateios.map((x) => ({ contaGerencialId: x.contaGerencialId, proporcao: x.valor }))
                              )
                            });
                          }}
                        />
                      </Campo>
                      <Campo titulo="Forma de recebimento">
                        <ComboBox
                          compact
                          aria-label="Forma do reembolso"
                          options={options.formas}
                          value={row.reembolso.formaPagamentoId}
                          disabled={bloqueado}
                          onChange={(formaPagamentoId) => refund({ formaPagamentoId })}
                        />
                      </Campo>
                      <Campo titulo="Vencimento do reembolso">
                        <DateInput
                          compact
                          ariaLabel="Vencimento do reembolso"
                          value={row.reembolso.dataVencimento}
                          disabled={bloqueado || row.reembolso.parcelarIgual}
                          onChange={(dataVencimento) => refund({ dataVencimento })}
                        />
                        <Checkbox
                          className="mt-2"
                          checked={row.reembolso.parcelarIgual}
                          disabled={bloqueado || item.quantidadeParcelas === 1}
                          onChange={(e) => refund({ parcelarIgual: e.target.checked })}
                        >
                          Acompanhar as parcelas da compra
                        </Checkbox>
                      </Campo>
                      <Campo titulo="Conta de receita / rateios">
                        <RateiosCell
                          value={row.reembolso.rateios}
                          total={row.reembolso.valorTotal}
                          options={options.receitas}
                          disabled={bloqueado}
                          onChange={(rateios) => refund({ rateios })}
                        />
                      </Campo>
                      <Campo titulo="Descrição do reembolso">
                        <input
                          type="text"
                          className={formInlineFieldClass}
                          aria-label="Descrição do reembolso"
                          maxLength={200}
                          value={row.reembolso.descricao}
                          disabled={bloqueado}
                          onChange={(e) => refund({ descricao: e.target.value })}
                        />
                        <textarea
                          className={`${TEXTAREA} mt-2`}
                          aria-label="Observação do reembolso"
                          placeholder="Observação (opcional)"
                          maxLength={500}
                          rows={2}
                          value={row.reembolso.observacao}
                          disabled={bloqueado}
                          onChange={(e) => refund({ observacao: e.target.value })}
                        />
                      </Campo>
                      <Campo titulo="Prévia do reembolso" className="md:col-span-2">
                        <PreviaReembolsoCell
                          faturaId={session.faturaId}
                          sessionId={session.id}
                          itemId={item.id}
                          request={{
                            contaPagarId: conta?.id ?? null,
                            parcelarIgual: row.reembolso.parcelarIgual,
                            valorTotal: row.reembolso.valorTotal,
                            pagadoresIds: row.reembolso.pagadoresIds,
                            dataVencimento: row.reembolso.dataVencimento
                          }}
                        />
                      </Campo>
                    </div>
                  )}
                </div>
              )}
            </Campo>

            {novo && (
              <Campo titulo="Recorrência">
                <div className="space-y-2">
                  <Checkbox checked={row.ehRecorrente} disabled={bloqueado || impedeRecorrencia} onChange={(e) => update({ ehRecorrente: e.target.checked })}>
                    Repete todo mês
                  </Checkbox>
                  {impedeRecorrencia && (
                    <p className="text-xs text-on-surface-variant">
                      {item.quantidadeParcelas > 1 ? 'Não disponível para itens parcelados.' : 'Não disponível para estornos.'}
                    </p>
                  )}
                  {row.ehRecorrente && (
                    <>
                      <ComboBox
                        compact
                        aria-label="Tipo de dia da recorrência"
                        value={row.recorrenciaTipoDia}
                        disabled={bloqueado}
                        options={[
                          { value: 'DiaFixo', label: 'Dia fixo' },
                          { value: 'DiaUtil', label: 'Dia útil' }
                        ]}
                        onChange={(v) => update({ recorrenciaTipoDia: v as 'DiaFixo' | 'DiaUtil' })}
                      />
                      <div className="grid grid-cols-[6rem_1fr] gap-2">
                        <Campo titulo="Dia">
                          <input
                            type="number"
                            inputMode="numeric"
                            className={formInlineFieldClass}
                            aria-label="Dia da recorrência"
                            min={1}
                            max={31}
                            value={row.recorrenciaDia}
                            disabled={bloqueado}
                            onChange={(e) => update({ recorrenciaDia: Math.min(31, Math.max(1, Number(e.target.value) || 1)) })}
                          />
                        </Campo>
                        <Campo titulo="Começa em">
                          <DateInput
                            compact
                            ariaLabel="Início da recorrência"
                            value={row.recorrenciaInicio}
                            disabled={bloqueado}
                            onChange={(v) => update({ recorrenciaInicio: v })}
                          />
                        </Campo>
                      </div>
                      <Campo titulo="Termina em (opcional)">
                        <DateInput compact ariaLabel="Fim da recorrência" placeholder="Sem data final" value={row.recorrenciaFim} disabled={bloqueado} onChange={(v) => update({ recorrenciaFim: v })} />
                      </Campo>
                      <Checkbox checked={row.permiteEdicao} disabled={bloqueado} onChange={(e) => update({ permiteEdicao: e.target.checked })}>
                        Permitir edição individual
                      </Checkbox>
                      <Campo titulo="Observação da recorrência (opcional)">
                        <input
                          type="text"
                          className={formInlineFieldClass}
                          aria-label="Observação da recorrência"
                          placeholder="Vale para todas as contas geradas"
                          value={row.recorrenciaObservacao}
                          disabled={bloqueado}
                          onChange={(e) => update({ recorrenciaObservacao: e.target.value })}
                        />
                      </Campo>
                    </>
                  )}
                </div>
              </Campo>
            )}

            {novo && (
              <Campo titulo="Observação deste lançamento">
                <textarea
                  className={TEXTAREA}
                  aria-label={`Observação de ${item.descricaoOriginal}`}
                  maxLength={500}
                  rows={2}
                  value={row.observacao}
                  disabled={bloqueado}
                  onChange={(e) => update({ observacao: e.target.value })}
                />
              </Campo>
            )}

            <Campo titulo="Memória">
              <div className="space-y-2">
                <Checkbox checked={row.aprender} disabled={bloqueado} onChange={(e) => update({ aprender: e.target.checked })}>
                  Lembrar desta decisão nas próximas faturas
                </Checkbox>
                {row.aprender ? (
                  <MemoriaCampos value={row.camposParaAprender} disabled={bloqueado} onChange={(camposParaAprender) => update({ camposParaAprender })} />
                ) : (
                  <p className="text-xs text-on-surface-variant">Somente desta vez.</p>
                )}
              </div>
            </Campo>
          </div>
        </details>
      )}

      {irmaos > 0 && (novo || ignorar) && (
        <Button variant="secondary" size="sm" disabled={bloqueado} onClick={() => onAplicarEstabelecimento(item.id)}>
          Aplicar a todos deste estabelecimento ({irmaos})
        </Button>
      )}
    </div>
  );
}
