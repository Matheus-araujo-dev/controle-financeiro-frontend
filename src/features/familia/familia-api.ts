import { apiClient } from '../../services/http/api-client';
import type { AuthTokenResponse } from '../../types/auth';
import type * as Api from '../../types/generated/api';
import type { ApiContract } from '../../types/api-contract';

// API-08: derivados do contrato gerado (antes escritos à mão).
export type MembroFamiliaResponse = ApiContract<Api.MembroFamiliaResponse, 'avatarUrl'>;

export type ConviteFamiliaResponse = ApiContract<Api.ConviteFamiliaResponse>;

export type FamiliaDetalheResponse = Omit<ApiContract<Api.FamiliaDetalheResponse>, 'membros' | 'convitesPendentes'> & {
  membros: MembroFamiliaResponse[];
  convitesPendentes: ConviteFamiliaResponse[];
};

export type ParticipacaoWorkspaceResponse = ApiContract<Api.ParticipacaoFamiliaResponse>;

export type SelecionarWorkspaceResponse = {
  sessao: AuthTokenResponse;
};

export type CriarWorkspaceRequest = ApiContract<Api.CriarWorkspaceRequest, never, 'nome'>;

export type ConviteCriadoResponse = ApiContract<Api.ConviteCriadoResponse>;

export type ConviteDetalhePublicoResponse = ApiContract<Api.ConviteDetalhePublicoResponse>;

export type ConviteRecebidoResponse = ApiContract<Api.ConviteRecebidoResponse>;

/**
 * Convites pendentes para o e-mail do usuário logado (SEG-22): o login não os aceita mais
 * sozinho; a pessoa vê de qual espaço é cada convite e aceita explicitamente.
 */
export async function listarConvitesRecebidos(): Promise<ConviteRecebidoResponse[]> {
  const { data } = await apiClient.get<ConviteRecebidoResponse[]>('/familias/convites-recebidos');
  return Array.isArray(data) ? data : [];
}

/** 404 quando o convite expirou, foi revogado ou é de outro e-mail. */
export async function aceitarConviteRecebido(id: string): Promise<FamiliaDetalheResponse> {
  const { data } = await apiClient.post<FamiliaDetalheResponse>(`/familias/convites-recebidos/${encodeURIComponent(id)}/aceitar`);
  return data;
}

export async function listarMinhasParticipacoes(): Promise<ParticipacaoWorkspaceResponse[]> {
  const { data } = await apiClient.get<ParticipacaoWorkspaceResponse[]>('/familias');
  return data;
}

export async function selecionarWorkspace(id: string): Promise<SelecionarWorkspaceResponse> {
  // API-12: a resposta grava um refresh token novo em cookie; sem `withCredentials` o navegador o descarta
  // e o token antigo segue valendo (o novo fica órfão no banco).
  const { data } = await apiClient.post<SelecionarWorkspaceResponse>(`/familias/${id}/selecionar`, undefined, { withCredentials: true });
  return data;
}

export async function criarWorkspace(payload: CriarWorkspaceRequest = {}): Promise<SelecionarWorkspaceResponse> {
  const { data } = await apiClient.post<SelecionarWorkspaceResponse>('/familias', payload, { withCredentials: true });
  return data;
}

export async function obterMinhaFamilia(): Promise<FamiliaDetalheResponse> {
  const { data } = await apiClient.get<FamiliaDetalheResponse>('/familias/minha');
  return data;
}

export async function renomearFamilia(nome: string): Promise<FamiliaDetalheResponse> {
  const { data } = await apiClient.put<FamiliaDetalheResponse>('/familias/minha', { nome });
  return data;
}

export async function criarConvite(email: string, papel: string): Promise<ConviteCriadoResponse> {
  const { data } = await apiClient.post<ConviteCriadoResponse>('/familias/convites', { email, papel });
  return data;
}

export async function revogarConvite(id: string): Promise<void> {
  await apiClient.delete(`/familias/convites/${id}`);
}

/**
 * UX-W-29: o backend guarda só o hash do token, então o link de um convite pendente não pode ser
 * reexibido. Só o administrador gera um token novo; o link anterior deixa de valer e a validade recomeça.
 */
export async function regenerarLinkConvite(id: string): Promise<ConviteCriadoResponse> {
  const { data } = await apiClient.post<ConviteCriadoResponse>(`/familias/convites/${id}/regenerar-link`);
  return data;
}

export async function obterConvite(token: string): Promise<ConviteDetalhePublicoResponse> {
  const { data } = await apiClient.get<ConviteDetalhePublicoResponse>(`/familias/convites/${token}`);
  return data;
}

export async function aceitarConvite(token: string): Promise<FamiliaDetalheResponse> {
  const { data } = await apiClient.post<FamiliaDetalheResponse>(`/familias/convites/${token}/aceitar`);
  return data;
}

export async function alterarPapelMembro(membroId: string, papel: string): Promise<void> {
  await apiClient.put(`/familias/membros/${membroId}/papel`, { papel });
}

export async function removerMembro(membroId: string): Promise<void> {
  await apiClient.delete(`/familias/membros/${membroId}`);
}
