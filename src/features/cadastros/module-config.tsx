import { todayIso } from '../../shared/date';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { enumLabel, enumOptions, TIPO_FORMA_PAGAMENTO_LABELS, TIPO_PESSOA_LABELS } from '../../shared/enum-labels';
import type { TableColumnsType } from '../../components/data/AppDataTable';
import type { ZodType } from 'zod';
import {
  BarChartOutlined,
  DeleteOutlined,
  EditOutlined,
  MergeCellsOutlined,
  PauseCircleOutlined,
  StarOutlined,
  PlayCircleOutlined
} from '@ant-design/icons';
import type { SummaryCardItem } from '../../components/data/ListSummaryCards';
import { StatusBadge } from '../../components/data/StatusBadge';
import type { ExportColumn } from '../../shared/export/exportListing';
import { cadastrosApi } from '../../services/http/cadastros-api';
import type { RecursoLote } from '../../services/http/lote-api';
import type {
  CartaoDetalhe,
  CartaoFilters,
  CartaoPayload,
  CartaoResumo,
  ContaBancariaDetalhe,
  ContaBancariaFilters,
  ContaBancariaPayload,
  ContaBancariaResumo,
  ContaGerencialDetalhe,
  ContaGerencialFilters,
  ContaGerencialPayload,
  ContaGerencialResumo,
  FormaPagamentoDetalhe,
  FormaPagamentoFilters,
  FormaPagamentoPayload,
  FormaPagamentoResumo,
  PagedCadastro,
  PessoaDetalhe,
  PessoaFilters,
  PessoaPayload,
  PessoaResumo
} from '../../types/cadastros';
import {
  cartaoSchema,
  contaBancariaSchema,
  contaGerencialSchema,
  formaPagamentoSchema,
  normalizarChavesPixPadrao,
  pessoaSchema
} from './schemas';
import { applyCpfCnpjMask, type InputMaskKind } from './input-masks';
import { formatCurrencyBRL } from '../../shared/currency';
import { filterContaGerencialLancavel, mapContaGerencialSelectOptionsWithData, buildContaGerencialOptionLabel, collectContaGerencialAncestors, sortContasGerenciaisByCodigo } from '../../shared/conta-gerencial';
import { isCartaoTipo } from './forma-pagamento';
import { CopiarCodigoButton } from '../../components/pagamento/CopiarCodigoButton';
import { loadAllItems } from '../../shared/load-all-pages';

export type SelectOption = {
  label: string;
  value: string | boolean;
  data?: Record<string, unknown>;
  /** Texto da cadeia hierárquica pai, exibido em cinza menor ao lado do label. */
  chain?: string;
};

export type FormFieldConfig<TPayload> = {
  name: keyof TPayload & string;
  label: string;
  kind: 'text' | 'textarea' | 'select' | 'switch' | 'number' | 'date' | 'bank-icon-picker' | 'color-picker';
  numberFormat?: 'currency';
  /** Campo monetário que aceita valor negativo (ex.: saldo inicial no cheque especial). */
  allowNegative?: boolean;
  mask?: InputMaskKind;
  nullable?: boolean;
  options?: SelectOption[];
  loadOptions?: () => Promise<SelectOption[]>;
  /** Carrega opções dinamicamente com base nos valores atuais do formulário. */
  loadOptionsWith?: (values: Record<string, unknown>) => Promise<SelectOption[]>;
  /** PERF-03: campos do formulário de que `loadOptionsWith` depende; só eles recarregam as opções. */
  dependsOn?: string[];
  placeholder?: string;
  min?: number;
  max?: number;
  step?: number;
};

export type FilterFieldConfig<TFilters> = {
  name: keyof TFilters & string;
  label: string;
  kind: 'text' | 'select' | 'multiselect';
  options?: SelectOption[];
  placeholder?: string;
};

export type RowAction<TSummary> = {
  key: string;
  label: string | ((record: TSummary) => string);
  icon?: ReactNode | ((record: TSummary) => ReactNode);
  href?: (record: TSummary) => string;
  /** Pode devolver o id da operação desfazível (aviso com "Desfazer"). */
  onClick?: (record: TSummary) => Promise<void | string | null>;
  /** Mensagem de sucesso exibida depois da ação (com "Desfazer" quando houver operação). */
  successMessage?: string;
  danger?: boolean;
  isVisible?: (record: TSummary) => boolean;
  disabled?: (record: TSummary) => boolean;
  /** Quando devolve um texto, a ação só roda depois de confirmada pelo usuário. */
  confirm?: (record: TSummary) => { title: string; body: string; confirmLabel?: string } | null;
  /** Elemento próprio no lugar do botão padrão (ex.: copiar Pix, igual às contas a pagar/receber). */
  render?: (record: TSummary) => ReactNode;
};

function confirmarInativacao(record: { nome?: string | null; descricao?: string | null }) {
  const nome = record.nome ?? record.descricao ?? 'este registro';
  return {
    title: 'Inativar cadastro',
    body: `Inativar "${nome}"? Ele deixa de aparecer nas opções de novos lançamentos.`,
    confirmLabel: 'Sim, inativar'
  };
}

/** ARQ-04: ação Ativar/Inativar de linha, igual em todos os cadastros (antes copiada cinco vezes). */
export function makeToggleStatusAction<TSummary extends { id: string; ativo: boolean; nome?: string | null; descricao?: string | null }>(api: {
  ativar: (id: string) => Promise<unknown>;
  inativar: (id: string) => Promise<unknown>;
}): RowAction<TSummary> {
  return {
    key: 'toggle-status',
    label: (record) => (record.ativo ? 'Inativar' : 'Ativar'),
    confirm: (record) => (record.ativo ? confirmarInativacao(record) : null),
    icon: (record) => (record.ativo ? <PauseCircleOutlined /> : <PlayCircleOutlined />),
    onClick: async (record) => {
      await (record.ativo ? api.inativar(record.id) : api.ativar(record.id));
    }
  };
}

export type MasterDataModuleConfig<
  TSummary extends { id: string } = { id: string },
  TDetail = unknown,
  TPayload = Record<string, unknown>,
  TFilters = Record<string, unknown>
> = {
  key: string;
  title: string;
  singularTitle: string;
  /** Rótulo de criação com o gênero certo ("Nova pessoa", "Novo cartão"); sem ele, "Novo cadastro" (UX-W-27). */
  createLabel?: string;
  routeBase: string;
  emptyMessage: string;
  /** Orientação do estado vazio: para que serve o cadastro (UX-W-18). */
  emptyDescription?: string;
  columns: TableColumnsType<TSummary>;
  filters: FilterFieldConfig<TFilters>[];
  fields: FormFieldConfig<TPayload>[];
  schema: ZodType<TPayload>;
  defaultFilters: TFilters;
  defaultValues: TPayload;
  list: (filters: TFilters) => Promise<PagedCadastro<TSummary>>;
  detail: (id: string) => Promise<TDetail>;
  create: (payload: TPayload) => Promise<TDetail>;
  update: (id: string, payload: TPayload) => Promise<TDetail>;
  toFormValues: (detail: TDetail) => TPayload;
  rowActions?: RowAction<TSummary>[];
  actionsColumnWidth?: number;
  buildSummaryItems?: (summary: unknown) => SummaryCardItem[];
  exportColumns?: ExportColumn<TSummary>[];
  checkDuplicate?: (nome: string, excludeId?: string) => Promise<Array<{ id: string; nome: string }> | null>;
  /** Seleção múltipla com ações em lote (uma confirmação, prévia e relatório por item). */
  lote?: ConfigLote;
  /** Ações extras no cabeçalho da lista (ex.: atalho para a revisão de pessoas). */
  headerExtra?: ReactNode;
};

export type AcaoLoteConfig = { acao: string; label: string; icon: string; danger?: boolean; sucesso: string };

export type ConfigLote = { recurso: RecursoLote; acoes: AcaoLoteConfig[] };

const statusOptions: SelectOption[] = [
  { label: 'Ativos', value: true },
  { label: 'Inativos', value: false }
];

const yesNoOptions: SelectOption[] = [
  { label: 'Sim', value: true },
  { label: 'Não', value: false }
];

const pessoaTipoOptions: SelectOption[] = enumOptions(TIPO_PESSOA_LABELS);

/** Situação da pessoa: avulsas só aparecem aqui quando filtradas (ficam fora da lista do cadastro). */
const pessoaStatusOptions: SelectOption[] = [
  { label: 'Cadastradas', value: 'Cadastrada' },
  { label: 'Avulsas', value: 'Avulsa' },
  { label: 'Arquivadas', value: 'Arquivada' }
];

function renderPessoaStatus(record: PessoaResumo) {
  if (record.status === 'Avulsa') return <StatusBadge label="Avulsa" tone="warning" />;
  return renderStatusTag(record.ativo);
}

const formaPagamentoTipoOptions: SelectOption[] = enumOptions(TIPO_FORMA_PAGAMENTO_LABELS);

const usoContaGerencialOptions: SelectOption[] = [
  { label: 'Lançável', value: true },
  { label: 'Estrutural', value: false }
];

const contaGerencialTipoOptions: SelectOption[] = [
  { label: 'Receita', value: 'Receita' },
  { label: 'Despesa', value: 'Despesa' }
];

function renderStatusTag(ativo: boolean) {
  return <StatusBadge label={ativo ? 'Ativo' : 'Inativo'} tone={ativo ? 'success' : 'neutral'} />;
}

function renderBooleanTag(value: boolean, trueLabel: string, falseLabel: string) {
  return <StatusBadge label={value ? trueLabel : falseLabel} tone={value ? 'success' : 'neutral'} />;
}

function renderCurrency(value: number | null | undefined) {
  return formatCurrencyBRL(value);
}

const OPTIONS_PAGE_SIZE = 200;

async function loadContaBancariaOptions() {
  const items = await loadAllItems((page) => cadastrosApi.contasBancarias.listar({
    page,
    pageSize: OPTIONS_PAGE_SIZE,
    search: ''
  }));

  return items.map((item) => ({
    label: `${item.nome} - ${item.banco}`,
    value: item.id
  }));
}

async function loadResponsavelPessoaOptions() {
  // Responsável da conta: pessoas ativas, fora as avulsas.
  const items = await loadAllItems((page) => cadastrosApi.pessoas.listar({
    page,
    pageSize: OPTIONS_PAGE_SIZE,
    search: '',
    ativo: true,
    incluirAvulsas: false
  }));

  return items.map((item) => ({ label: item.nome, value: item.id }));
}

async function loadContaGerencialOptions(filters?: Partial<ContaGerencialFilters>) {
  const items = await loadAllItems((page) => cadastrosApi.contasGerenciais.listar({
    page,
    pageSize: OPTIONS_PAGE_SIZE,
    search: '',
    // Categoria inativa não aparece nas opções, igual ao lançamento.
    ativo: true,
    ...filters
  }));

  return mapContaGerencialSelectOptionsWithData(items);
}

async function loadContaGerencialLancavelOptions(tipo: 'Despesa' | 'Receita') {
  const items = await loadAllItems((page) => cadastrosApi.contasGerenciais.listar({
    page,
    pageSize: OPTIONS_PAGE_SIZE,
    search: '',
    tipo,
    ativo: true
  }));

  const allById = new Map(items.map((item) => [item.id, item]));

  return sortContasGerenciaisByCodigo(filterContaGerencialLancavel(items)).map((item) => {
    const ancestors = collectContaGerencialAncestors(item, allById).map((ancestor) => buildContaGerencialOptionLabel(ancestor));
    return {
      label: buildContaGerencialOptionLabel(item),
      value: item.id,
      chain: ancestors.length > 0 ? `(${ancestors.join(', ')})` : undefined
    };
  });
}

async function loadContaGerencialContrariaOptions(values: Record<string, unknown>) {
  const tipo = values['tipo'] as 'Despesa' | 'Receita' | undefined;
  const tipoContrario: 'Despesa' | 'Receita' | undefined = tipo === 'Despesa' ? 'Receita' : tipo === 'Receita' ? 'Despesa' : undefined;
  return loadContaGerencialOptions(tipoContrario ? { tipo: tipoContrario } : undefined);
}

async function loadPessoaOptions() {
  const items = await loadAllItems((page) => cadastrosApi.pessoas.listar({
    page,
    pageSize: OPTIONS_PAGE_SIZE,
    search: '',
    ativo: true
  }));

  return items.map((item) => ({
    label: item.nome,
    value: item.id
  }));
}

/** Pessoas ativas marcadas como pagador (pagador padrão das compras do cartão). */
async function loadPagadorOptions() {
  const items = await loadAllItems((page) => cadastrosApi.pessoas.listar({
    page,
    pageSize: OPTIONS_PAGE_SIZE,
    search: '',
    ativo: true,
    ehPagador: true
  }));

  return items.map((item) => ({
    label: item.nome,
    value: item.id
  }));
}

async function loadFormaPagamentoOptions() {
  const items = await loadAllItems((page) => cadastrosApi.formasPagamento.listar({
    page,
    pageSize: OPTIONS_PAGE_SIZE,
    search: ''
  }));

  // ehCartao/baixarAutomaticamente acompanham a opção: a revisão de fatura escolhe a forma do cartão por eles.
  return items.map((item) => ({
    label: item.nome,
    value: item.id,
    ehCartao: item.ehCartao,
    baixarAutomaticamente: item.baixarAutomaticamente
  }));
}

/** Papel da pessoa nos lançamentos: quem paga, quem recebe ou os dois. */
export function pessoaPapelLabel(pessoa: Pick<PessoaResumo, 'ehPagador' | 'ehRecebedor'>) {
  const pagador = pessoa.ehPagador ?? true;
  const recebedor = pessoa.ehRecebedor ?? true;
  if (pagador && recebedor) return 'Ambos';
  if (pagador) return 'Pagador';
  if (recebedor) return 'Recebedor';
  return '-';
}

export const pessoasModuleConfig: MasterDataModuleConfig<PessoaResumo, PessoaDetalhe, PessoaPayload, PessoaFilters> = {
  key: 'pessoas',
  title: 'Pessoas',
  singularTitle: 'Pessoa',
  createLabel: 'Nova pessoa',
  routeBase: '/pessoas',
  emptyMessage: 'Nenhuma pessoa cadastrada.',
  emptyDescription: 'Cadastre quem paga e quem recebe: membros da família, lojas, empregadores.',
  columns: [
    { title: 'Nome', dataIndex: 'nome', key: 'nome', mobileRole: 'title' },
    { title: 'Papel', key: 'papel', mobileRole: 'subtitle', render: (_, record) => pessoaPapelLabel(record) },
    {
      title: 'Conta gerencial de despesa',
      dataIndex: 'contaGerencialDespesaNome',
      key: 'contaGerencialDespesaNome',
      render: (value) => value ?? '-'
    },
    {
      title: 'Conta gerencial de receita',
      dataIndex: 'contaGerencialReceitaNome',
      key: 'contaGerencialReceitaNome',
      render: (value) => value ?? '-'
    },
    { title: 'Status', dataIndex: 'ativo', key: 'ativo', mobileRole: 'status', render: (_, record) => renderPessoaStatus(record) }
  ],
  filters: [
    { name: 'search', label: 'Busca', kind: 'text', placeholder: 'Nome, documento ou email' },
    { name: 'tiposPessoa', label: 'Tipo', kind: 'multiselect', options: pessoaTipoOptions },
    { name: 'status', label: 'Situação', kind: 'multiselect', options: pessoaStatusOptions },
    { name: 'documento', label: 'Documento', kind: 'text', placeholder: 'CPF ou CNPJ' },
    { name: 'email', label: 'E-mail', kind: 'text', placeholder: 'E-mail' },
    { name: 'telefone', label: 'Telefone', kind: 'text', placeholder: 'Telefone' }
  ],
  exportColumns: [
    { header: 'Nome', value: (p: PessoaResumo) => p.nome },
    { header: 'Tipo', value: (p: PessoaResumo) => p.tipoPessoa && enumLabel(TIPO_PESSOA_LABELS, p.tipoPessoa) },
    { header: 'Documento', value: (p: PessoaResumo) => (p.cpfCnpj ? applyCpfCnpjMask(p.cpfCnpj) : '') },
    { header: 'E-mail', value: (p: PessoaResumo) => p.email ?? '' },
    { header: 'Telefone', value: (p: PessoaResumo) => p.telefone ?? '' },
    { header: 'Papel', value: (p: PessoaResumo) => pessoaPapelLabel(p) },
    { header: 'Conta gerencial de despesa', value: (p: PessoaResumo) => p.contaGerencialDespesaNome ?? '' },
    { header: 'Conta gerencial de receita', value: (p: PessoaResumo) => p.contaGerencialReceitaNome ?? '' },
    { header: 'Chave Pix padrão', value: (p: PessoaResumo) => p.chavePixPadrao?.chave ?? '' },
    { header: 'Status', value: (p: PessoaResumo) => (p.status === 'Avulsa' ? 'Avulsa' : p.ativo ? 'Ativo' : 'Inativo') }
  ],
  fields: [
    { name: 'nome', label: 'Nome', kind: 'text', placeholder: 'Nome completo ou razão social' },
    { name: 'tipoPessoa', label: 'Tipo', kind: 'select', options: pessoaTipoOptions },
    { name: 'cpfCnpj', label: 'CPF/CNPJ', kind: 'text', mask: 'cpfCnpj' },
    { name: 'email', label: 'Email', kind: 'text' },
    { name: 'telefone', label: 'Telefone', kind: 'text', mask: 'phone' },
    { name: 'observacao', label: 'Observação', kind: 'textarea' },
    { name: 'ehPagador', label: 'Pagador', kind: 'switch' },
    { name: 'ehRecebedor', label: 'Recebedor', kind: 'switch' },
    {
      name: 'contaGerencialDespesaId',
      label: 'Conta gerencial de despesa padrão',
      kind: 'select',
      loadOptions: () => loadContaGerencialLancavelOptions('Despesa'),
      nullable: true
    },
    {
      name: 'contaGerencialReceitaId',
      label: 'Conta gerencial de receita padrão',
      kind: 'select',
      loadOptions: () => loadContaGerencialLancavelOptions('Receita'),
      nullable: true
    }
  ],
  schema: pessoaSchema,
  // Avulsas ficam fora da lista do cadastro (aparecem com o filtro de situação e na revisão).
  defaultFilters: { page: 1, pageSize: 20, search: '', incluirAvulsas: false, status: ['Cadastrada'] },
  headerExtra: (
    <Link to="/pessoas/revisao" className="inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm font-bold text-primary hover:bg-primary/10">
      <span aria-hidden="true" className="material-symbols-outlined text-base">fact_check</span>
      Revisar avulsas e sem uso
    </Link>
  ),
  defaultValues: {
    nome: '',
    tipoPessoa: 'Fisica',
    cpfCnpj: '',
    email: '',
    telefone: '',
    observacao: '',
    chavesPix: [],
    ehPagador: true,
    ehRecebedor: true,
    contaGerencialDespesaId: '',
    contaGerencialReceitaId: ''
  },
  list: cadastrosApi.pessoas.listar,
  detail: cadastrosApi.pessoas.obterPorId,
  create: (payload) =>
    cadastrosApi.pessoas.criar({
      ...payload,
      chavesPix: normalizarChavesPixPadrao(payload.chavesPix),
      contaGerencialDespesaId: payload.contaGerencialDespesaId || null,
      contaGerencialReceitaId: payload.contaGerencialReceitaId || null
    } as never),
  update: (id, payload) =>
    cadastrosApi.pessoas.atualizar(id, {
      ...payload,
      chavesPix: normalizarChavesPixPadrao(payload.chavesPix),
      contaGerencialDespesaId: payload.contaGerencialDespesaId || null,
      contaGerencialReceitaId: payload.contaGerencialReceitaId || null
    } as never),
  toFormValues: (detail) => ({
    nome: detail.nome,
    tipoPessoa: detail.tipoPessoa,
    cpfCnpj: detail.cpfCnpj ?? '',
    email: detail.email ?? '',
    telefone: detail.telefone ?? '',
    observacao: detail.observacao ?? '',
    chavesPix: detail.chavesPix ?? [],
    ehPagador: detail.ehPagador ?? true,
    ehRecebedor: detail.ehRecebedor ?? true,
    contaGerencialDespesaId: detail.contaGerencialDespesaId ?? '',
    contaGerencialReceitaId: detail.contaGerencialReceitaId ?? ''
  }),
  checkDuplicate: async (nome, excludeId) => {
    if (!nome.trim()) return null;
    const items = await loadAllItems((page) => cadastrosApi.pessoas.listar({ page, pageSize: OPTIONS_PAGE_SIZE, search: nome.trim() }));
    const matches = items.filter(
      (p) => p.nome.toLowerCase() === nome.trim().toLowerCase() && p.id !== excludeId
    );
    return matches.length > 0 ? matches.map((p) => ({ id: p.id, nome: p.nome })) : null;
  },
  rowActions: [
    {
      key: 'copiar-pix',
      label: 'Copiar Pix',
      isVisible: (record) => Boolean(record.chavePixPadrao?.chave),
      render: (record) => (
        <CopiarCodigoButton
          codigo={record.chavePixPadrao?.chave ?? ''}
          compact
          className="!h-8 !w-8"
          ariaLabel={`Copiar Pix de ${record.nome}`}
          mensagemSucesso="Chave Pix na área de transferência."
        />
      )
    },
    {
      key: 'editar',
      label: 'Editar',
      icon: <EditOutlined />,
      href: (record) => `/pessoas/${record.id}`
    },
    {
      key: 'resumo-financeiro',
      label: 'Resumo financeiro',
      icon: <BarChartOutlined />,
      href: (record) => `/pessoas/${record.id}/resumo-financeiro`
    },
    {
      key: 'promover',
      label: 'Promover a cadastrada',
      icon: <StarOutlined />,
      isVisible: (record) => record.status === 'Avulsa',
      confirm: (record) => ({
        title: 'Promover pessoa avulsa',
        body: `"${record.nome}" passa a ser uma pessoa cadastrada e volta a aparecer nas opções. Todos os lançamentos continuam ligados a ela.`,
        confirmLabel: 'Promover'
      }),
      successMessage: 'Pessoa promovida a cadastrada.',
      onClick: async (record) => {
        await cadastrosApi.pessoas.promover(record.id);
      }
    },
    {
      key: 'mesclar',
      label: 'Mesclar em outra pessoa',
      icon: <MergeCellsOutlined />,
      href: (record) => `/pessoas/${record.id}/mesclar`
    },
    makeToggleStatusAction(cadastrosApi.pessoas),
    {
      key: 'excluir',
      label: 'Excluir',
      icon: <DeleteOutlined />,
      danger: true,
      confirm: (record) => ({
        title: 'Excluir pessoa',
        body: `Mover "${record.nome}" para a lixeira? Dá para restaurar por 30 dias. Só funciona sem vínculo financeiro (lançamentos, reembolsos etc.); a memória de estabelecimento dela é removida junto. Com vínculo, o sistema recusa e o caminho é inativar.`,
        confirmLabel: 'Sim, excluir'
      }),
      successMessage: 'Pessoa movida para a lixeira.',
      onClick: (record) => cadastrosApi.pessoas.excluir(record.id)
    }
  ],
  lote: {
    recurso: 'pessoas',
    acoes: [
      { acao: 'arquivar', label: 'Arquivar', icon: 'toggle_off', sucesso: 'arquivada(s)' },
      { acao: 'promover', label: 'Promover avulsas', icon: 'star', sucesso: 'promovida(s) a cadastrada' },
      { acao: 'excluir', label: 'Excluir', icon: 'delete', danger: true, sucesso: 'movida(s) para a lixeira' }
    ]
  }
};

export const formasPagamentoModuleConfig: MasterDataModuleConfig<
  FormaPagamentoResumo,
  FormaPagamentoDetalhe,
  FormaPagamentoPayload,
  FormaPagamentoFilters
> = {
  key: 'formas-pagamento',
  title: 'Formas de pagamento',
  singularTitle: 'Forma de pagamento',
  createLabel: 'Nova forma de pagamento',
  routeBase: '/formas-pagamento',
  emptyMessage: 'Nenhuma forma de pagamento cadastrada.',
  emptyDescription: 'Pix, boleto, cartão: cada conta a pagar ou a receber usa uma forma de pagamento.',
  columns: [
    { title: 'Nome', dataIndex: 'nome', key: 'nome', mobileRole: 'title' },
    { title: 'Tipo', dataIndex: 'tipo', key: 'tipo', mobileRole: 'subtitle', render: (value: string) => enumLabel(TIPO_FORMA_PAGAMENTO_LABELS, value) },
    { title: 'Cartão', dataIndex: 'ehCartao', key: 'ehCartao', render: (_, record) => renderBooleanTag(record.ehCartao, 'Sim', 'Não') },
    {
      title: 'Baixa automática',
      dataIndex: 'baixarAutomaticamente',
      key: 'baixarAutomaticamente',
      render: (_, record) => renderBooleanTag(record.baixarAutomaticamente, 'Sim', 'Não')
    },
    { title: 'Status', dataIndex: 'ativo', key: 'ativo', mobileRole: 'status', render: (_, record) => renderStatusTag(record.ativo) }
  ],
  filters: [
    { name: 'search', label: 'Busca', kind: 'text', placeholder: 'Nome da forma de pagamento' },
    { name: 'tipos', label: 'Tipo', kind: 'multiselect', options: formaPagamentoTipoOptions },
    { name: 'ehCartao', label: 'Cartão', kind: 'multiselect', options: yesNoOptions },
    { name: 'baixarAutomaticamente', label: 'Baixa automática', kind: 'multiselect', options: yesNoOptions },
    { name: 'ativo', label: 'Status', kind: 'multiselect', options: statusOptions }
  ],
  fields: [
    { name: 'nome', label: 'Nome', kind: 'text' },
    { name: 'tipo', label: 'Tipo', kind: 'select', options: formaPagamentoTipoOptions },
    { name: 'baixarAutomaticamente', label: 'Baixar automaticamente', kind: 'switch' },
    { name: 'ativo', label: 'Ativo', kind: 'switch' }
  ],
  schema: formaPagamentoSchema,
  defaultFilters: { page: 1, pageSize: 20, search: '' },
  defaultValues: {
    nome: '',
    tipo: 'Pix',
    ehCartao: false,
    baixarAutomaticamente: false,
    ativo: true
  },
  list: cadastrosApi.formasPagamento.listar,
  detail: cadastrosApi.formasPagamento.obterPorId,
  create: (payload) => cadastrosApi.formasPagamento.criar({
    ...payload,
    ehCartao: isCartaoTipo(payload.tipo)
  }),
  update: (id, payload) => cadastrosApi.formasPagamento.atualizar(id, {
    ...payload,
    ehCartao: isCartaoTipo(payload.tipo)
  }),
  toFormValues: (detail) => ({
    nome: detail.nome,
    tipo: detail.tipo,
    ehCartao: detail.ehCartao,
    baixarAutomaticamente: detail.baixarAutomaticamente,
    ativo: detail.ativo
  }),
  exportColumns: [
    { header: 'Nome', value: (r: FormaPagamentoResumo) => r.nome },
    { header: 'Tipo', value: (r: FormaPagamentoResumo) => enumLabel(TIPO_FORMA_PAGAMENTO_LABELS, r.tipo) },
    { header: 'É cartão', value: (r: FormaPagamentoResumo) => (r.ehCartao ? 'Sim' : 'Não') },
    { header: 'Baixa automática', value: (r: FormaPagamentoResumo) => (r.baixarAutomaticamente ? 'Sim' : 'Não') },
    { header: 'Status', value: (r: FormaPagamentoResumo) => (r.ativo ? 'Ativo' : 'Inativo') }
  ],
  rowActions: [
    {
      key: 'editar',
      label: 'Editar',
      icon: <EditOutlined />,
      href: (record) => `/formas-pagamento/${record.id}`
    },
    makeToggleStatusAction(cadastrosApi.formasPagamento)
  ]
};

export const contasBancariasModuleConfig: MasterDataModuleConfig<
  ContaBancariaResumo,
  ContaBancariaDetalhe,
  ContaBancariaPayload,
  ContaBancariaFilters
> = {
  key: 'contas-bancarias',
  title: 'Contas bancárias',
  singularTitle: 'Conta bancária',
  createLabel: 'Nova conta bancária',
  routeBase: '/contas-bancarias',
  emptyMessage: 'Nenhuma conta bancária cadastrada.',
  emptyDescription: 'Cadastre as contas de onde saem e para onde vão os pagamentos.',
  columns: [
    { title: 'Nome', dataIndex: 'nome', key: 'nome', mobileRole: 'title' },
    { title: 'Banco', dataIndex: 'banco', key: 'banco', mobileRole: 'subtitle' },
    { title: 'Conta', dataIndex: 'numeroConta', key: 'numeroConta', render: (value) => value ?? '-' },
    { title: 'Responsável', dataIndex: 'responsavelNome', key: 'responsavelNome', render: (value) => (value as string | null | undefined) ?? '-' },
    {
      title: 'Saldo inicial',
      dataIndex: 'saldoInicial',
      key: 'saldoInicial',
      mobileRole: 'value',
      render: (value) => renderCurrency(value as number | null | undefined)
    },
    {
      title: 'Limite compartilhado',
      dataIndex: 'limiteCartoesCompartilhado',
      key: 'limiteCartoesCompartilhado',
      mobileRole: 'hidden',
      render: (value) => renderCurrency(value as number | null | undefined)
    },
    {
      title: 'Disponível',
      dataIndex: 'limiteCartoesDisponivel',
      key: 'limiteCartoesDisponivel',
      mobileRole: 'hidden',
      render: (value) => renderCurrency(value as number | null | undefined)
    },
    { title: 'Status', dataIndex: 'ativo', key: 'ativo', mobileRole: 'status', render: (_, record) => renderStatusTag(record.ativo) }
  ],
  filters: [
    { name: 'search', label: 'Busca', kind: 'text', placeholder: 'Nome, banco ou número da conta' },
    { name: 'banco', label: 'Banco', kind: 'text' },
    { name: 'agencia', label: 'Agência', kind: 'text' },
    { name: 'numeroConta', label: 'Número da conta', kind: 'text' },
    { name: 'tipoConta', label: 'Tipo da conta', kind: 'text' },
    { name: 'ativo', label: 'Status', kind: 'multiselect', options: statusOptions }
  ],
  fields: [
    { name: 'nome', label: 'Nome', kind: 'text' },
    { name: 'banco', label: 'Banco', kind: 'text' },
    { name: 'agencia', label: 'Agência', kind: 'text' },
    { name: 'numeroConta', label: 'Número da conta', kind: 'text' },
    { name: 'tipoConta', label: 'Tipo da conta', kind: 'text' },
    { name: 'saldoInicial', label: 'Saldo inicial', kind: 'number', step: 0.01, numberFormat: 'currency', allowNegative: true },
    { name: 'dataSaldoInicial', label: 'Data do saldo inicial', kind: 'date' },
    { name: 'responsavelPessoaId', label: 'Responsável', kind: 'select', loadOptions: loadResponsavelPessoaOptions, nullable: true, placeholder: 'Sem responsável' },
    { name: 'limiteCartoesCompartilhado', label: 'Limite compartilhado dos cartões', kind: 'number', step: 0.01, nullable: true, numberFormat: 'currency' },
    { name: 'ativo', label: 'Ativo', kind: 'switch' },
    { name: 'icone', label: 'Ícone', kind: 'bank-icon-picker' },
    { name: 'cor', label: 'Cor', kind: 'color-picker' }
  ],
  schema: contaBancariaSchema,
  defaultFilters: { page: 1, pageSize: 20, search: '' },
  defaultValues: {
    nome: '',
    banco: '',
    agencia: '',
    numeroConta: '',
    tipoConta: '',
    saldoInicial: 0,
    // Padrão "hoje" (S23): é o caso comum ao cadastrar a conta com o saldo que ela tem agora.
    dataSaldoInicial: todayIso(),
    limiteCartoesCompartilhado: null,
    responsavelPessoaId: '',
    ativo: true,
    icone: null,
    cor: null
  },
  list: cadastrosApi.contasBancarias.listar,
  detail: cadastrosApi.contasBancarias.obterPorId,
  // Select vazio = sem responsável (null limpa no backend).
  create: (payload) => cadastrosApi.contasBancarias.criar({ ...payload, responsavelPessoaId: payload.responsavelPessoaId || null }),
  update: (id, payload) =>
    cadastrosApi.contasBancarias.atualizar(id, { ...payload, responsavelPessoaId: payload.responsavelPessoaId || null }),
  toFormValues: (detail) => ({
    nome: detail.nome,
    banco: detail.banco,
    agencia: detail.agencia ?? '',
    numeroConta: detail.numeroConta ?? '',
    tipoConta: detail.tipoConta ?? '',
    saldoInicial: detail.saldoInicial,
    dataSaldoInicial: detail.dataSaldoInicial,
    limiteCartoesCompartilhado: detail.limiteCartoesCompartilhado,
    responsavelPessoaId: detail.responsavelPessoaId ?? '',
    ativo: detail.ativo,
    icone: detail.icone ?? null,
    cor: detail.cor ?? null
  }),
  exportColumns: [
    { header: 'Nome', value: (r: ContaBancariaResumo) => r.nome },
    { header: 'Banco', value: (r: ContaBancariaResumo) => r.banco },
    { header: 'Agência', value: (r: ContaBancariaResumo) => r.agencia ?? '' },
    { header: 'Número da conta', value: (r: ContaBancariaResumo) => r.numeroConta ?? '' },
    { header: 'Tipo da conta', value: (r: ContaBancariaResumo) => r.tipoConta ?? '' },
    { header: 'Saldo inicial', value: (r: ContaBancariaResumo) => r.saldoInicial ?? 0 },
    { header: 'Limite compartilhado', value: (r: ContaBancariaResumo) => r.limiteCartoesCompartilhado ?? '' },
    { header: 'Status', value: (r: ContaBancariaResumo) => (r.ativo ? 'Ativo' : 'Inativo') },
    { header: 'Responsável', value: (r: ContaBancariaResumo) => r.responsavelNome ?? '' }
  ],
  rowActions: [
    {
      key: 'editar',
      label: 'Editar',
      icon: <EditOutlined />,
      href: (record) => `/contas-bancarias/${record.id}`
    },
    makeToggleStatusAction(cadastrosApi.contasBancarias)
  ]
};

export const cartoesModuleConfig: MasterDataModuleConfig<CartaoResumo, CartaoDetalhe, CartaoPayload, CartaoFilters> = {
  key: 'cartoes',
  title: 'Cartões',
  singularTitle: 'Cartão',
  createLabel: 'Novo cartão',
  routeBase: '/cartoes',
  emptyMessage: 'Nenhum cartão cadastrado.',
  emptyDescription: 'Cadastre os cartões de crédito para controlar faturas e parcelas.',
  columns: [
    { title: 'Nome', dataIndex: 'nome', key: 'nome', mobileRole: 'title' },
    { title: 'Bandeira', dataIndex: 'bandeira', key: 'bandeira', mobileRole: 'subtitle' },
    { title: 'Final', dataIndex: 'numeroFinal', key: 'numeroFinal', mobileRole: 'subtitle' },
    { title: 'Fechamento', dataIndex: 'diaFechamentoFatura', key: 'diaFechamentoFatura' },
    { title: 'Vencimento', dataIndex: 'diaVencimentoFatura', key: 'diaVencimentoFatura' },
    {
      title: 'Origem limite',
      dataIndex: 'usaLimiteCompartilhado',
      key: 'usaLimiteCompartilhado',
      mobileRole: 'hidden',
      render: (_, record) => renderBooleanTag(record.usaLimiteCompartilhado, 'Compartilhado', 'Individual')
    },
    {
      title: 'Limite efetivo',
      dataIndex: 'limiteEfetivo',
      key: 'limiteEfetivo',
      mobileRole: 'value',
      render: (value) => renderCurrency(value as number | null | undefined)
    },
    {
      title: 'Disponível',
      dataIndex: 'limiteDisponivel',
      key: 'limiteDisponivel',
      mobileRole: 'hidden',
      render: (value) => renderCurrency(value as number | null | undefined)
    },
    { title: 'Status', dataIndex: 'ativo', key: 'ativo', mobileRole: 'status', render: (_, record) => renderStatusTag(record.ativo) }
  ],
  filters: [
    { name: 'search', label: 'Busca', kind: 'text', placeholder: 'Nome, bandeira ou final' },
    { name: 'bandeira', label: 'Bandeira', kind: 'text' },
    { name: 'numeroFinal', label: 'Número final', kind: 'text' },
    { name: 'diaFechamentoFatura', label: 'Fechamento', kind: 'text', placeholder: 'Dia' },
    { name: 'diaVencimentoFatura', label: 'Vencimento', kind: 'text', placeholder: 'Dia' },
    { name: 'ativo', label: 'Status', kind: 'multiselect', options: statusOptions }
  ],
  fields: [
    { name: 'nome', label: 'Nome', kind: 'text' },
    { name: 'bandeira', label: 'Bandeira', kind: 'text' },
    { name: 'numeroFinal', label: 'Número final', kind: 'text' },
    { name: 'diaFechamentoFatura', label: 'Dia de fechamento', kind: 'number', min: 1, max: 31, step: 1 },
    { name: 'diaVencimentoFatura', label: 'Dia de vencimento', kind: 'number', min: 1, max: 31, step: 1 },
    {
      name: 'contaBancariaPagamentoPadraoId',
      label: 'Conta bancária padrão',
      kind: 'select',
      loadOptions: loadContaBancariaOptions,
      nullable: true
    },
    { name: 'limiteCredito', label: 'Limite individual', kind: 'number', step: 0.01, nullable: true, numberFormat: 'currency' },
    { name: 'ativo', label: 'Ativo', kind: 'switch' },
    { name: 'icone', label: 'Ícone', kind: 'bank-icon-picker' },
    { name: 'cor', label: 'Cor', kind: 'color-picker' },
    {
      name: 'recebedorPadraoFaturaId',
      label: 'Recebedor padrão da fatura',
      kind: 'select',
      loadOptions: loadPessoaOptions,
      nullable: true,
      placeholder: 'Opcional — instituição que recebe o pagamento'
    },
    {
      name: 'formaPagamentoPadraoFaturaId',
      label: 'Forma de pagamento padrão da fatura',
      kind: 'select',
      loadOptions: loadFormaPagamentoOptions,
      nullable: true,
      placeholder: 'Opcional — forma usada ao gerar a conta a pagar'
    },
    {
      name: 'pagadorPadraoId',
      label: 'Pagador padrão das compras',
      kind: 'select',
      loadOptions: loadPagadorOptions,
      nullable: true,
      placeholder: 'Opcional — já vem preenchido ao importar a fatura'
    }
  ],
  schema: cartaoSchema,
  defaultFilters: { page: 1, pageSize: 20, search: '' },
  defaultValues: {
    nome: '',
    bandeira: '',
    numeroFinal: '',
    diaFechamentoFatura: 1,
    diaVencimentoFatura: 1,
    contaBancariaPagamentoPadraoId: '',
    limiteCredito: null,
    ativo: true,
    icone: 'credit_card',
    cor: '#2bf58e',
    recebedorPadraoFaturaId: '',
    formaPagamentoPadraoFaturaId: '',
    pagadorPadraoId: ''
  },
  list: cadastrosApi.cartoes.listar,
  detail: cadastrosApi.cartoes.obterPorId,
  create: (payload) =>
    cadastrosApi.cartoes.criar({
      ...payload,
      contaBancariaPagamentoPadraoId: payload.contaBancariaPagamentoPadraoId || null,
      recebedorPadraoFaturaId: payload.recebedorPadraoFaturaId || null,
      formaPagamentoPadraoFaturaId: payload.formaPagamentoPadraoFaturaId || null,
      pagadorPadraoId: payload.pagadorPadraoId || null
    }),
  update: (id, payload) =>
    cadastrosApi.cartoes.atualizar(id, {
      ...payload,
      contaBancariaPagamentoPadraoId: payload.contaBancariaPagamentoPadraoId || null,
      recebedorPadraoFaturaId: payload.recebedorPadraoFaturaId || null,
      formaPagamentoPadraoFaturaId: payload.formaPagamentoPadraoFaturaId || null,
      pagadorPadraoId: payload.pagadorPadraoId || null
    }),
  toFormValues: (detail) => ({
    nome: detail.nome,
    bandeira: detail.bandeira,
    numeroFinal: detail.numeroFinal,
    diaFechamentoFatura: detail.diaFechamentoFatura,
    diaVencimentoFatura: detail.diaVencimentoFatura,
    contaBancariaPagamentoPadraoId: detail.contaBancariaPagamentoPadraoId ?? '',
    limiteCredito: detail.limiteCredito,
    ativo: detail.ativo,
    icone: detail.icone ?? 'credit_card',
    cor: detail.cor ?? '#2bf58e',
    recebedorPadraoFaturaId: detail.recebedorPadraoFaturaId ?? '',
    formaPagamentoPadraoFaturaId: detail.formaPagamentoPadraoFaturaId ?? '',
    pagadorPadraoId: detail.pagadorPadraoId ?? ''
  }),
  exportColumns: [
    { header: 'Nome', value: (r: CartaoResumo) => r.nome },
    { header: 'Bandeira', value: (r: CartaoResumo) => r.bandeira },
    { header: 'Final', value: (r: CartaoResumo) => r.numeroFinal },
    { header: 'Dia fechamento', value: (r: CartaoResumo) => r.diaFechamentoFatura },
    { header: 'Dia vencimento', value: (r: CartaoResumo) => r.diaVencimentoFatura },
    { header: 'Origem limite', value: (r: CartaoResumo) => (r.usaLimiteCompartilhado ? 'Compartilhado' : 'Individual') },
    { header: 'Limite efetivo', value: (r: CartaoResumo) => r.limiteEfetivo ?? '' },
    { header: 'Disponível', value: (r: CartaoResumo) => r.limiteDisponivel ?? '' },
    { header: 'Status', value: (r: CartaoResumo) => (r.ativo ? 'Ativo' : 'Inativo') }
  ],
  rowActions: [
    {
      key: 'editar',
      label: 'Editar',
      icon: <EditOutlined />,
      href: (record) => `/cartoes/${record.id}`
    },
    makeToggleStatusAction(cadastrosApi.cartoes)
  ]
};

export const contasGerenciaisModuleConfig: MasterDataModuleConfig<
  ContaGerencialResumo,
  ContaGerencialDetalhe,
  ContaGerencialPayload,
  ContaGerencialFilters
> = {
  key: 'contas-gerenciais',
  title: 'Contas gerenciais',
  singularTitle: 'Conta gerencial',
  createLabel: 'Nova conta gerencial',
  routeBase: '/contas-gerenciais',
  emptyMessage: 'Nenhuma conta gerencial cadastrada.',
  emptyDescription: 'As categorias que organizam despesas e receitas nos relatórios. O dashboard oferece um plano padrão pronto.',
  columns: [
    { title: 'Código', dataIndex: 'codigo', key: 'codigo', mobileRole: 'subtitle', render: (value) => value ?? '-' },
    { title: 'Descrição', dataIndex: 'descricao', key: 'descricao', mobileRole: 'title' },
    { title: 'Tipo', dataIndex: 'tipo', key: 'tipo', mobileRole: 'status' },
    { title: 'Conta pai', dataIndex: 'contaPaiDescricao', key: 'contaPaiDescricao', render: (value) => value ?? '-' },
    { title: 'Membro padrão', dataIndex: 'membroPadraoNome', key: 'membroPadraoNome', render: (value) => value ?? '-' },
    {
      title: 'Uso',
      dataIndex: 'aceitaLancamentos',
      key: 'aceitaLancamentos',
      mobileRole: 'hidden',
      render: (_, record) => renderBooleanTag(record.aceitaLancamentos, 'Lançável', 'Estrutural')
    },
    {
      title: 'Receb. fatura',
      dataIndex: 'ehPadraoRecebimentoFaturaCartao',
      key: 'ehPadraoRecebimentoFaturaCartao',
      mobileRole: 'hidden',
      render: (_, record) => renderBooleanTag(record.ehPadraoRecebimentoFaturaCartao, 'Padrão', 'Não')
    },
    { title: 'Status', dataIndex: 'ativo', key: 'ativo', mobileRole: 'hidden', render: (_, record) => renderStatusTag(record.ativo) }
  ],
  filters: [
    { name: 'search', label: 'Busca', kind: 'text', placeholder: 'Código ou descrição' },
    { name: 'tipos', label: 'Tipo', kind: 'multiselect', options: contaGerencialTipoOptions },
    { name: 'contaPai', label: 'Conta pai', kind: 'text' },
    { name: 'membroPadrao', label: 'Membro padrão', kind: 'text' },
    { name: 'aceitaLancamentos', label: 'Uso', kind: 'multiselect', options: usoContaGerencialOptions },
    { name: 'ehPadraoRecebimentoFaturaCartao', label: 'Receb. fatura', kind: 'multiselect', options: yesNoOptions },
    { name: 'ativo', label: 'Status', kind: 'multiselect', options: statusOptions }
  ],
  fields: [
    { name: 'contaPaiId', label: 'Conta pai', kind: 'select', loadOptions: loadContaGerencialOptions, nullable: true },
    { name: 'codigo', label: 'Código', kind: 'text' },
    { name: 'descricao', label: 'Descrição', kind: 'text' },
    { name: 'tipo', label: 'Tipo', kind: 'select', options: contaGerencialTipoOptions },
    { name: 'membroPadraoId', label: 'Membro padrão', kind: 'select', loadOptions: loadPessoaOptions, nullable: true },
    { name: 'contaGerencialContrariaId', label: 'Conta de reembolso', kind: 'select', loadOptionsWith: loadContaGerencialContrariaOptions, dependsOn: ['tipo'], nullable: true },
    { name: 'ehPadraoRecebimentoFaturaCartao', label: 'Padrão para recebimento de fatura', kind: 'switch' },
    { name: 'ativo', label: 'Ativo', kind: 'switch' }
  ],
  schema: contaGerencialSchema,
  defaultFilters: { page: 1, pageSize: 20, search: '', sortBy: 'codigo', sortDirection: 'Asc' },
  defaultValues: {
    codigo: '',
    descricao: '',
    tipo: 'Despesa',
    contaPaiId: '',
    membroPadraoId: '',
    contaGerencialContrariaId: '',
    ehPadraoRecebimentoFaturaCartao: false,
    ativo: true
  },
  list: cadastrosApi.contasGerenciais.listar,
  detail: cadastrosApi.contasGerenciais.obterPorId,
  create: (payload) =>
    cadastrosApi.contasGerenciais.criar({
      ...payload,
      contaPaiId: payload.contaPaiId || null,
      membroPadraoId: payload.membroPadraoId || null,
      contaGerencialContrariaId: payload.contaGerencialContrariaId || null
    }),
  update: (id, payload) =>
    cadastrosApi.contasGerenciais.atualizar(id, {
      ...payload,
      contaPaiId: payload.contaPaiId || null,
      membroPadraoId: payload.membroPadraoId || null,
      contaGerencialContrariaId: payload.contaGerencialContrariaId || null
    }),
  toFormValues: (detail) => ({
    codigo: detail.codigo ?? '',
    descricao: detail.descricao,
    tipo: detail.tipo,
    contaPaiId: detail.contaPaiId ?? '',
    membroPadraoId: detail.membroPadraoId ?? '',
    contaGerencialContrariaId: detail.contaGerencialContrariaId ?? '',
    ehPadraoRecebimentoFaturaCartao: detail.ehPadraoRecebimentoFaturaCartao,
    ativo: detail.ativo
  }),
  exportColumns: [
    { header: 'Código', value: (r: ContaGerencialResumo) => r.codigo ?? '' },
    { header: 'Descrição', value: (r: ContaGerencialResumo) => r.descricao },
    { header: 'Tipo', value: (r: ContaGerencialResumo) => r.tipo },
    { header: 'Conta pai', value: (r: ContaGerencialResumo) => r.contaPaiDescricao ?? '' },
    { header: 'Membro padrão', value: (r: ContaGerencialResumo) => r.membroPadraoNome ?? '' },
    { header: 'Uso', value: (r: ContaGerencialResumo) => (r.aceitaLancamentos ? 'Lançável' : 'Estrutural') },
    { header: 'Status', value: (r: ContaGerencialResumo) => (r.ativo ? 'Ativo' : 'Inativo') }
  ],
  rowActions: [
    {
      key: 'editar',
      label: 'Editar',
      icon: <EditOutlined />,
      href: (record) => `/contas-gerenciais/${record.id}`
    },
    makeToggleStatusAction(cadastrosApi.contasGerenciais),
    {
      key: 'excluir',
      label: 'Excluir',
      icon: <DeleteOutlined />,
      danger: true,
      confirm: (record) => ({
        title: 'Excluir categoria',
        body: `Mover "${record.descricao}" para a lixeira? Dá para restaurar por 30 dias. Com subcategorias, lançamentos, metas ou regras usando a categoria, o sistema recusa e o caminho é arquivar (inativar).`,
        confirmLabel: 'Sim, excluir'
      }),
      successMessage: 'Categoria movida para a lixeira.',
      onClick: (record) => cadastrosApi.contasGerenciais.excluir(record.id)
    }
  ],
  lote: {
    recurso: 'contas-gerenciais',
    acoes: [
      { acao: 'excluir', label: 'Excluir', icon: 'delete', danger: true, sucesso: 'movida(s) para a lixeira' },
      { acao: 'arquivar', label: 'Arquivar', icon: 'toggle_off', sucesso: 'arquivada(s)' }
    ]
  }
};
