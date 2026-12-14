import { apiClient } from './api-client';
import { nomeDoContentDisposition } from './importacoes-whatsapp-api';
import { downloadBlob } from '../../shared/export/workbook';
import { todayIso } from '../../shared/date';
import type { ExclusaoDadosResultado, ExclusaoPayload } from '../../types/privacidade';

/** O ZIP da família traz todas as tabelas e os anexos (até 200 MB): pode demorar bem mais que uma consulta. */
const EXPORTACAO_FAMILIA_TIMEOUT_MS = 5 * 60_000;
const EXPORTACAO_PESSOAL_TIMEOUT_MS = 60_000;

async function baixar(url: string, nomePadrao: string, timeout: number): Promise<string> {
  const response = await apiClient.get<Blob>(url, { responseType: 'blob', timeout });
  const nome = nomeDoContentDisposition(response.headers?.['content-disposition']) ?? nomePadrao;
  downloadBlob(response.data, nome);
  return nome;
}

/**
 * Direitos do titular (LGPD). Todas as rotas têm limite de 5 requisições por minuto e não aceitam
 * chave de API. As exclusões são imediatas e não têm como desfazer.
 */
export const privacidadeApi = {
  /** JSON com os dados pessoais de quem está logado. Devolve o nome do arquivo baixado. */
  exportarMeusDados: () => baixar('/privacidade/exportacao', `meus-dados-${todayIso()}.json`, EXPORTACAO_PESSOAL_TIMEOUT_MS),

  /** ZIP com os dados do espaço ativo (só administrador). */
  exportarDadosDaFamilia: () =>
    baixar('/privacidade/exportacao/familia', `familia-${todayIso()}.zip`, EXPORTACAO_FAMILIA_TIMEOUT_MS),

  /** A resposta apaga o cookie de sessão: depois dela só resta ir para o login. */
  excluirConta: async (payload: ExclusaoPayload): Promise<ExclusaoDadosResultado> => {
    const { data } = await apiClient.post<ExclusaoDadosResultado>('/privacidade/exclusao-conta', payload, { withCredentials: true });
    return data;
  },

  /** O espaço ativo deixa de existir e a sessão atual passa a responder 401. */
  excluirFamilia: async (payload: ExclusaoPayload): Promise<ExclusaoDadosResultado> => {
    const { data } = await apiClient.post<ExclusaoDadosResultado>('/privacidade/exclusao-familia', payload, { withCredentials: true });
    return data;
  }
};
