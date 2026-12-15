import type * as Api from './generated/api';
import type { ApiContract } from './api-contract';

export type CampoManual = Omit<ApiContract<Api.CampoManual, 'valores' | 'padrao' | 'itens' | 'descricao'>, 'itens'> & {
  itens: CampoManual[] | null;
};

export type SecaoManual = ApiContract<Api.SecaoManual>;
export type ReceitaManual = ApiContract<Api.ReceitaManual>;
export type SecaoIndiceManual = ApiContract<Api.SecaoIndiceManual>;
export type EntradaIndiceManual = ApiContract<Api.EntradaIndiceManual>;

export type GrupoIndiceManual = Omit<ApiContract<Api.GrupoIndiceManual>, 'ferramentas'> & {
  ferramentas: EntradaIndiceManual[];
};

export type IndiceManual = Omit<ApiContract<Api.IndiceManual>, 'visaoGeral' | 'grupos'> & {
  visaoGeral: SecaoIndiceManual[];
  grupos: GrupoIndiceManual[];
};

export type ManualFerramenta = Omit<ApiContract<Api.ManualFerramenta>, 'secoes' | 'campos' | 'receitas'> & {
  secoes: SecaoManual[];
  campos: CampoManual[];
  receitas: ReceitaManual[];
};

/** Chave da página de visão geral (regras comuns a todas as ferramentas). */
export const VISAO_GERAL_MANUAL = 'visao_geral';
