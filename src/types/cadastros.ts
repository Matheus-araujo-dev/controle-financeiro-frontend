import type * as Api from './generated/api';
import type { ApiContract } from './api-contract';

import type { ListQueryBase, PagedResult } from './api';

export type PessoaTipo = Api.PessoaTipo;
/** Cadastrada (permanente), Avulsa (nome usado num lançamento; fora das opções, aparece na busca) ou Arquivada. */
export type PessoaStatus = Api.PessoaStatus;
export type PessoaChavePixTipo = Api.PessoaChavePixTipo;
export type FormaPagamentoTipo = Api.FormaPagamentoTipo;
export type ContaGerencialTipo = Api.ContaGerencialTipo;

export type { ListQueryBase };

export type PessoaResumo = Omit<ApiContract<Api.PessoaResumoResponse, 'cpfCnpj' | 'email' | 'telefone' | 'contaGerencialDespesaId' | 'contaGerencialReceitaId' | 'chavePixPadrao' | 'contaGerencialDespesaNome' | 'contaGerencialReceitaNome', 'status' | 'chavePixPadrao' | 'contaGerencialDespesaNome' | 'contaGerencialReceitaNome'>, 'tipoPessoa'> & {
  tipoPessoa: PessoaTipo;
};

export type PessoaChavePix = Omit<ApiContract<Api.PessoaChavePixResponse>, 'tipo' | 'padrao'> & {
  tipo: PessoaChavePixTipo;
  padrao?: boolean;
};

export type PessoaDetalhe = PessoaResumo & ApiContract<Pick<Api.PessoaDetalheResponse, 'observacao' | 'createdAtUtc' | 'updatedAtUtc'>, 'observacao'> & {
  chavesPix: PessoaChavePix[];
};

export type PessoaPayload = Omit<ApiContract<Api.CriarPessoaRequest>, 'tipoPessoa' | 'chavesPix'> & {
  tipoPessoa: PessoaTipo;
  chavesPix: PessoaChavePix[];
};

export type PessoaFilters = ListQueryBase & {
  tipoPessoa?: PessoaTipo;
  tiposPessoa?: PessoaTipo[];
  ativo?: boolean;
  status?: PessoaStatus[];
  /** false esconde as avulsas (lista do cadastro); omitido traz todas (combos marcam e escondem sem busca). */
  incluirAvulsas?: boolean;
  ehPagador?: boolean;
  ehRecebedor?: boolean;
  documento?: string;
  email?: string;
  telefone?: string;
};

export type PessoaListSummary = ApiContract<Api.PessoaListSummaryResponse, never, 'avulsas'>;

export type PessoaAvulsa = ApiContract<Api.PessoaAvulsaResponse>;
/** Referência à pessoa numa tabela/coluna, na prévia da junção. */
export type ReferenciaPessoa = ApiContract<Api.ReferenciaPessoaResponse>;
/** Conflito da junção: bloqueia=false é resolvido mantendo o do destino (o da origem é descartado). */
export type ConflitoMesclagemPessoa = ApiContract<Api.ConflitoMesclagemPessoaResponse>;
export type MesclagemPessoa = Omit<ApiContract<Api.MesclagemPessoaResponse>, 'referencias' | 'conflitos'> & {
  referencias: ReferenciaPessoa[];
  conflitos: ConflitoMesclagemPessoa[];
};
export type SugestaoPromocaoPessoa = ApiContract<Api.SugestaoPromocaoPessoaResponse>;
export type PessoaInativaCandidata = ApiContract<Api.PessoaInativaCandidataResponse, 'ultimaContaEm'>;

export type FormaPagamentoResumo = Omit<ApiContract<Api.FormaPagamentoResumoResponse>, 'tipo'> & {
  tipo: FormaPagamentoTipo;
};

export type FormaPagamentoDetalhe = FormaPagamentoResumo & ApiContract<Pick<Api.FormaPagamentoDetalheResponse, 'createdAtUtc' | 'updatedAtUtc'>>;

export type FormaPagamentoPayload = Omit<FormaPagamentoResumo, 'id'>;

export type FormaPagamentoFilters = ListQueryBase & {
  tipo?: FormaPagamentoTipo;
  tipos?: FormaPagamentoTipo[];
  ehCartao?: boolean;
  baixarAutomaticamente?: boolean;
  ativo?: boolean;
};

export type ContaBancariaResumo = ApiContract<Api.ContaBancariaResumoResponse, 'agencia' | 'numeroConta' | 'tipoConta' | 'limiteCartoesCompartilhado' | 'limiteCartoesDisponivel' | 'icone' | 'cor' | 'responsavelPessoaId' | 'responsavelNome', 'responsavelPessoaId' | 'responsavelNome'>;

export type ContaBancariaDetalhe = ContaBancariaResumo & ApiContract<Pick<Api.ContaBancariaDetalheResponse, 'createdAtUtc' | 'updatedAtUtc'>>;

export type ContaBancariaPayload = ApiContract<Api.CriarContaBancariaRequest, 'limiteCartoesCompartilhado' | 'icone' | 'cor' | 'responsavelPessoaId', 'icone' | 'cor' | 'responsavelPessoaId'>;

export type ContaBancariaFilters = ListQueryBase & {
  banco?: string;
  agencia?: string;
  numeroConta?: string;
  tipoConta?: string;
  ativo?: boolean;
  tiposConta?: string[];
};

export type ContaBancariaListSummary = ApiContract<Api.ContaBancariaListSummaryResponse>;

export type CartaoResumo = ApiContract<Api.CartaoResumoResponse, 'contaBancariaPagamentoPadraoId' | 'limiteCredito' | 'limiteEfetivo' | 'limiteDisponivel' | 'icone' | 'cor' | 'recebedorPadraoFaturaId' | 'formaPagamentoPadraoFaturaId' | 'pagadorPadraoId', 'pagadorPadraoId'>;

export type CartaoDetalhe = CartaoResumo & ApiContract<Pick<Api.CartaoDetalheResponse, 'createdAtUtc' | 'updatedAtUtc'>>;

export type CartaoPayload = ApiContract<Api.CriarCartaoRequest, 'contaBancariaPagamentoPadraoId' | 'limiteCredito' | 'icone' | 'cor' | 'recebedorPadraoFaturaId' | 'formaPagamentoPadraoFaturaId' | 'pagadorPadraoId', 'icone' | 'cor' | 'recebedorPadraoFaturaId' | 'formaPagamentoPadraoFaturaId' | 'pagadorPadraoId'>;

export type CartaoFilters = ListQueryBase & {
  bandeira?: string;
  numeroFinal?: string;
  diaFechamentoFatura?: number | string;
  diaVencimentoFatura?: number | string;
  contaBancariaPagamentoPadraoId?: string;
  ativo?: boolean;
};

export type ContaGerencialResumo = Omit<ApiContract<Api.ContaGerencialResumoResponse, 'codigo' | 'contaPaiId' | 'contaPaiDescricao' | 'membroPadraoId' | 'membroPadraoNome' | 'contaGerencialContrariaId' | 'contaGerencialContrariaNome'>, 'tipo'> & {
  tipo: ContaGerencialTipo;
};

export type ContaGerencialDetalhe = ContaGerencialResumo & ApiContract<Pick<Api.ContaGerencialDetalheResponse, 'createdAtUtc' | 'updatedAtUtc'>>;

export type ContaGerencialPayload = Omit<
  ContaGerencialResumo,
  'id' | 'contaPaiDescricao' | 'membroPadraoNome' | 'aceitaLancamentos' | 'contaGerencialContrariaNome'
>;

export type ContaGerencialFilters = ListQueryBase & {
  tipo?: ContaGerencialTipo;
  tipos?: ContaGerencialTipo[];
  contaPaiId?: string;
  contaPai?: string;
  membroPadraoId?: string;
  membroPadrao?: string;
  ativo?: boolean;
  aceitaLancamentos?: boolean;
  ehPadraoRecebimentoFaturaCartao?: boolean;
};

export type PagedCadastro<T> = PagedResult<T>;
