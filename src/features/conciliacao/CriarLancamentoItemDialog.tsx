import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';
import { ComboBox } from '../../components/forms/ComboBox';
import { FormField, formFieldClass, formLabelClass, formTextAreaClass } from '../../components/forms/FormPrimitives';
import { Button } from '../../components/ui/Button';
import { getApiErrorMessage } from '../../services/http/api-error';
import { cadastrosApi } from '../../services/http/cadastros-api';
import { conciliacoesApi } from '../../services/http/conciliacoes-api';
import { CurrencyInput } from '../../shared/CurrencyInput';
import { formatCurrencyBRL } from '../../shared/currency';
import { formatDateBR } from '../../shared/date';
import { loadAllItems } from '../../shared/load-all-pages';
import type { ItemConciliacao, LancamentoItemExtrato } from '../../types/conciliacao';

const LOOKUP = { pageSize: 200, search: '' } as const;
const STALE = 5 * 60_000;

type RateioForm = { key: number; contaGerencialId: string; valor: number | null };
type Erros = Partial<Record<'descricao' | 'contraparte' | 'forma' | 'rateios' | 'observacao', string>>;

const centavos = (valor: number) => Math.round(valor * 100);

/**
 * UX-W-22: cria a conta a pagar (débito) ou a receber (crédito) de um item do extrato que não tem
 * movimentação. O backend liquida a conta na conta bancária do extrato, na data e no valor do item,
 * e já concilia o item; por isso data e valor não são editáveis e o rateio precisa somar o valor.
 */
export function CriarLancamentoItemDialog({
  conciliacaoId,
  item,
  onClose,
  onCreated
}: {
  conciliacaoId: string;
  item: ItemConciliacao | null;
  onClose: () => void;
  onCreated: (resultado: LancamentoItemExtrato) => void;
}) {
  const open = !!item;
  const debito = item?.tipo === 'Debito';
  const valorItem = item ? Math.abs(item.valor) : 0;

  const [descricao, setDescricao] = useState('');
  const [contraparteId, setContraparteId] = useState('');
  const [formaPagamentoId, setFormaPagamentoId] = useState('');
  const [responsavelId, setResponsavelId] = useState('');
  const [observacao, setObservacao] = useState('');
  const [rateios, setRateios] = useState<RateioForm[]>([]);
  const [proximaChave, setProximaChave] = useState(1);
  const [erros, setErros] = useState<Erros>({});
  const [erroApi, setErroApi] = useState<string | null>(null);

  // Reabrir para outro item recomeça o formulário com os dados dele.
  useEffect(() => {
    if (!item) return;
    setDescricao(item.descricao.slice(0, 200));
    setContraparteId('');
    setFormaPagamentoId('');
    setResponsavelId('');
    setObservacao('');
    setRateios([{ key: 0, contaGerencialId: '', valor: Math.abs(item.valor) }]);
    setProximaChave(1);
    setErros({});
    setErroApi(null);
  }, [item]);

  const { data: pessoas = [] } = useQuery({
    queryKey: ['conciliacao-lancamento', 'pessoas', debito ? 'recebedores' : 'pagadores'],
    enabled: open,
    staleTime: STALE,
    queryFn: () =>
      loadAllItems((page) =>
        cadastrosApi.pessoas.listar({ ...LOOKUP, page, ativo: true, ...(debito ? { ehRecebedor: true } : { ehPagador: true }) })
      )
  });
  const { data: membros = [] } = useQuery({
    queryKey: ['conciliacao-lancamento', 'membros'],
    enabled: open,
    staleTime: STALE,
    queryFn: () => loadAllItems((page) => cadastrosApi.pessoas.listar({ ...LOOKUP, page, ativo: true, ehPagador: true, ehRecebedor: true }))
  });
  const { data: formas = [] } = useQuery({
    queryKey: ['conciliacao-lancamento', 'formas'],
    enabled: open,
    staleTime: STALE,
    queryFn: () => loadAllItems((page) => cadastrosApi.formasPagamento.listar({ ...LOOKUP, page, ativo: true }))
  });
  const { data: contas = [] } = useQuery({
    queryKey: ['conciliacao-lancamento', 'contas', debito ? 'Despesa' : 'Receita'],
    enabled: open,
    staleTime: STALE,
    queryFn: () =>
      loadAllItems((page) =>
        cadastrosApi.contasGerenciais.listar({ ...LOOKUP, page, ativo: true, aceitaLancamentos: true, tipo: debito ? 'Despesa' : 'Receita' })
      )
  });

  const opcoesPessoas = useMemo(() => pessoas.map((p) => ({ value: p.id, label: p.nome })), [pessoas]);
  const opcoesMembros = useMemo(() => membros.map((p) => ({ value: p.id, label: p.nome })), [membros]);
  // Cartão não serve: a compra no cartão não sai da conta bancária no dia (o backend recusa com 400).
  const opcoesFormas = useMemo(() => formas.filter((f) => !f.ehCartao).map((f) => ({ value: f.id, label: f.nome })), [formas]);
  const opcoesContas = useMemo(
    () => contas.map((c) => ({ value: c.id, label: c.codigo ? `${c.codigo} · ${c.descricao}` : c.descricao })),
    [contas]
  );

  const somaRateios = rateios.reduce((total, r) => total + (r.valor ?? 0), 0);
  const diferenca = valorItem - somaRateios;

  const mutation = useMutation({
    mutationFn: () =>
      conciliacoesApi.criarLancamento(conciliacaoId, item!.id, {
        descricao: descricao.trim(),
        contraparteId,
        formaPagamentoId,
        rateios: rateios.map((r) => ({ contaGerencialId: r.contaGerencialId, valor: r.valor ?? 0 })),
        ...(responsavelId ? { responsavelId } : {}),
        ...(observacao.trim() ? { observacao: observacao.trim() } : {})
      }),
    onSuccess: (resultado) => onCreated(resultado),
    onError: (error) => setErroApi(getApiErrorMessage(error))
  });

  function validar(): Erros {
    const novos: Erros = {};
    if (!descricao.trim()) novos.descricao = 'Informe a descrição.';
    if (!contraparteId) novos.contraparte = debito ? 'Informe quem recebeu o pagamento.' : 'Informe quem fez o pagamento.';
    if (!formaPagamentoId) novos.forma = 'Informe a forma de pagamento.';
    if (observacao.length > 500) novos.observacao = 'Use no máximo 500 caracteres.';
    if (rateios.some((r) => !r.contaGerencialId || !r.valor || r.valor <= 0)) {
      novos.rateios = 'Escolha a conta gerencial e o valor de cada rateio.';
    } else if (centavos(somaRateios) !== centavos(valorItem)) {
      novos.rateios = `O rateio precisa somar ${formatCurrencyBRL(valorItem)}, o valor do item.`;
    }
    return novos;
  }

  function salvar() {
    const novos = validar();
    setErros(novos);
    setErroApi(null);
    if (Object.keys(novos).length === 0) mutation.mutate();
  }

  function atualizarRateio(key: number, campos: Partial<RateioForm>) {
    setRateios((atual) => atual.map((r) => (r.key === key ? { ...r, ...campos } : r)));
  }

  function adicionarRateio() {
    setRateios((atual) => [...atual, { key: proximaChave, contaGerencialId: '', valor: diferenca > 0 ? Math.round(diferenca * 100) / 100 : null }]);
    setProximaChave((k) => k + 1);
  }

  return (
    <ConfirmDialog
      open={open}
      eyebrow="Item do extrato"
      icon="receipt_long"
      title="Criar lançamento"
      body={
        item ? (
          <>
            <span className="block font-medium text-on-surface">
              {formatDateBR(item.data)} · {debito ? '-' : ''}
              {formatCurrencyBRL(valorItem)}
            </span>
            {debito
              ? 'Vira uma conta a pagar já paga nesta conta bancária, na data e no valor do item, e o item fica conciliado.'
              : 'Vira uma conta a receber já recebida nesta conta bancária, na data e no valor do item, e o item fica conciliado.'}
          </>
        ) : (
          ''
        )
      }
      confirmLabel="Criar e conciliar"
      loading={mutation.isPending}
      onClose={onClose}
      onConfirm={salvar}
    >
      <FormField label="Descrição" error={erros.descricao}>
        {(control) => (
          <input {...control} className={formFieldClass} value={descricao} maxLength={200} onChange={(e) => setDescricao(e.target.value)} />
        )}
      </FormField>
      <FormField label={debito ? 'Quem recebeu' : 'Quem pagou'} error={erros.contraparte}>
        {(control) => (
          <ComboBox
            id={control.id}
            aria-label={debito ? 'Quem recebeu' : 'Quem pagou'}
            value={contraparteId}
            onChange={setContraparteId}
            options={opcoesPessoas}
            placeholder="Selecione a pessoa"
          />
        )}
      </FormField>
      <FormField label="Forma de pagamento" error={erros.forma} hint="Cartões não aparecem: a compra no cartão não sai da conta no dia.">
        {(control) => (
          <ComboBox
            id={control.id}
            aria-label="Forma de pagamento"
            value={formaPagamentoId}
            onChange={setFormaPagamentoId}
            options={opcoesFormas}
            placeholder="Selecione a forma de pagamento"
          />
        )}
      </FormField>

      <fieldset className="space-y-3">
        <legend className={formLabelClass}>Rateio por conta gerencial</legend>
        {rateios.map((rateio, index) => (
          <div key={rateio.key} className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[1fr_9rem_auto]">
            <div className="col-span-2 sm:col-span-1">
              <ComboBox
                aria-label={`Conta gerencial do rateio ${index + 1}`}
                value={rateio.contaGerencialId}
                onChange={(value) => atualizarRateio(rateio.key, { contaGerencialId: value })}
                options={opcoesContas}
                placeholder={debito ? 'Conta de despesa' : 'Conta de receita'}
              />
            </div>
            <CurrencyInput
              aria-label={`Valor do rateio ${index + 1}`}
              className={formFieldClass}
              inputMode="decimal"
              value={rateio.valor}
              onChange={(valor) => atualizarRateio(rateio.key, { valor })}
            />
            <Button
              type="button"
              variant="ghost"
              icon={<span aria-hidden="true" className="material-symbols-outlined text-xl">delete</span>}
              aria-label={`Remover rateio ${index + 1}`}
              className="h-control-lg w-control-lg"
              disabled={rateios.length === 1}
              onClick={() => setRateios((atual) => atual.filter((r) => r.key !== rateio.key))}
            />
          </div>
        ))}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            type="button"
            variant="secondary"
            icon={<span aria-hidden="true" className="material-symbols-outlined text-lg">add</span>}
            onClick={adicionarRateio}
          >
            Adicionar rateio
          </Button>
          <p className={`text-xs ${centavos(diferenca) === 0 ? 'text-on-surface-variant' : 'font-bold text-error'}`} aria-live="polite">
            Rateado {formatCurrencyBRL(somaRateios)} de {formatCurrencyBRL(valorItem)}
          </p>
        </div>
        {erros.rateios ? <p className="ml-1 text-xs font-bold text-error">{erros.rateios}</p> : null}
      </fieldset>

      <FormField label="Responsável (opcional)">
        {(control) => (
          <ComboBox
            id={control.id}
            aria-label="Responsável"
            value={responsavelId}
            onChange={setResponsavelId}
            options={opcoesMembros}
            placeholder="Membro responsável"
            clearable
          />
        )}
      </FormField>
      <FormField label="Observação (opcional)" error={erros.observacao}>
        {(control) => (
          <textarea {...control} rows={2} className={formTextAreaClass} value={observacao} maxLength={500} onChange={(e) => setObservacao(e.target.value)} />
        )}
      </FormField>

      {erroApi ? (
        <p role="alert" className="rounded-xl border border-error/30 bg-error/10 px-4 py-3 text-sm text-on-surface">
          Nada foi criado: {erroApi}
        </p>
      ) : null}
    </ConfirmDialog>
  );
}
