import { useCallback, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/ui/Button';
import { PageState } from '../../components/states/PageState';
import { llmApi } from '../../services/http/llm-api';
import { notify } from '../../store/notification-store';
import { getApiErrorMessage } from '../../services/http/api-error';
import { PROVEDORES_LLM, type ConfiguracaoLlm, type ProvedorLlm, type SalvarConfiguracaoLlmPayload } from '../../types/llm';

function formatarDataHora(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('pt-BR', { timeZone: 'UTC' });
}

const inputClass =
  'w-full rounded-lg border border-outline/30 bg-surface-container px-3 py-2 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-emerald-500/50';

function CampoErro({ mensagem }: { mensagem?: string }) {
  if (!mensagem) return null;
  return <p className="mt-1 text-xs text-error">{mensagem}</p>;
}

export function ConfiguracaoLlmPage() {
  const qc = useQueryClient();
  const [provider, setProvider] = useState<ProvedorLlm>('Anthropic');
  const [baseUrl, setBaseUrl] = useState('');
  const [fastModel, setFastModel] = useState('');
  const [reasoningModel, setReasoningModel] = useState('');
  const [maxTokens, setMaxTokens] = useState('1024');
  const [enabled, setEnabled] = useState(false);
  // A chave vive apenas neste estado local: nunca vai para localStorage,
  // store persistida, cache de query, URL ou console. A chave salva no
  // servidor nunca é devolvida pela API, então aqui só aparecem os
  // últimos 4 dígitos dela.
  const [chave, setChave] = useState('');
  const [limparChave, setLimparChave] = useState(false);
  const [inicializado, setInicializado] = useState(false);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [confirmarSalvar, setConfirmarSalvar] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [confirmarRemover, setConfirmarRemover] = useState(false);
  const [removendo, setRemovendo] = useState(false);

  const {
    data: configuracao,
    isLoading,
    isError,
    error,
    refetch
  } = useQuery({
    queryKey: ['llm-configuracao'],
    queryFn: llmApi.obterConfiguracao
  });

  const aplicarConfiguracao = useCallback((cfg: ConfiguracaoLlm) => {
    setProvider(cfg.provider);
    setBaseUrl(cfg.baseUrl ?? '');
    setFastModel(cfg.fastModel);
    setReasoningModel(cfg.reasoningModel);
    setMaxTokens(String(cfg.maxTokens));
    setEnabled(cfg.enabled);
    setChave('');
    setLimparChave(false);
  }, []);

  useEffect(() => {
    if (configuracao && !inicializado) {
      aplicarConfiguracao(configuracao);
      setInicializado(true);
    }
  }, [configuracao, inicializado, aplicarConfiguracao]);

  // Ao sair da página a chave digitada some da memória junto com o componente.
  useEffect(() => {
    return () => {
      setChave('');
    };
  }, []);

  function validar(): boolean {
    const novosErros: Record<string, string> = {};
    if (!fastModel.trim()) novosErros.fastModel = 'Modelo rápido é obrigatório.';
    if (!reasoningModel.trim()) novosErros.reasoningModel = 'Modelo de raciocínio é obrigatório.';
    const tokens = Number(maxTokens);
    if (!Number.isInteger(tokens) || tokens < 1 || tokens > 8192) {
      novosErros.maxTokens = 'MaxTokens deve ser um número inteiro entre 1 e 8192.';
    }
    if (provider === 'OpenAiCompatible' && !baseUrl.trim()) {
      novosErros.baseUrl = 'BaseUrl é obrigatória para o provedor OpenAI-compatível.';
    }
    if (baseUrl.trim()) {
      try {
        const url = new URL(baseUrl.trim());
        if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('protocolo inválido');
      } catch {
        novosErros.baseUrl = 'BaseUrl deve ser uma URL absoluta válida.';
      }
    }
    setErros(novosErros);
    return Object.keys(novosErros).length === 0;
  }

  function montarPayload(): SalvarConfiguracaoLlmPayload {
    return {
      provider,
      baseUrl: baseUrl.trim() ? baseUrl.trim() : null,
      fastModel: fastModel.trim(),
      reasoningModel: reasoningModel.trim(),
      maxTokens: Number(maxTokens),
      enabled,
      chave: limparChave ? null : chave.trim() ? chave.trim() : null,
      limparChave
    };
  }

  async function confirmarSalvarConfiguracao() {
    if (salvando) return;
    setSalvando(true);
    try {
      const salva = await llmApi.salvarConfiguracao(montarPayload());
      aplicarConfiguracao(salva);
      setConfirmarSalvar(false);
      setErros({});
      await qc.invalidateQueries({ queryKey: ['llm-configuracao'] });
      notify('success', 'Configuração da LLM salva');
    } catch (err) {
      notify('error', 'Não foi possível salvar a configuração', getApiErrorMessage(err));
    } finally {
      setSalvando(false);
    }
  }

  async function confirmarRemoverConfiguracao() {
    if (removendo) return;
    setRemovendo(true);
    try {
      await llmApi.removerConfiguracao();
      setConfirmarRemover(false);
      // Aplica o resultado já atualizado (padrão do servidor) em vez de deixar o efeito
      // reaplicar o dado antigo do cache: um "Salvar" depois não recria a configuração removida.
      const atual = await qc.fetchQuery({ queryKey: ['llm-configuracao'], queryFn: llmApi.obterConfiguracao, staleTime: 0 });
      aplicarConfiguracao(atual);
      setInicializado(true);
      notify('success', 'Configuração removida', 'O espaço voltou a usar a configuração padrão do servidor.');
    } catch (err) {
      notify('error', 'Não foi possível remover a configuração', getApiErrorMessage(err));
    } finally {
      setRemovendo(false);
    }
  }

  if (isLoading) {
    return <PageState state="loading" title="Carregando configuração da LLM..." />;
  }

  if (isError) {
    return (
      <PageState
        state="error"
        title="Falha ao carregar configuração da LLM"
        subtitle={getApiErrorMessage(error)}
        actionLabel="Tentar novamente"
        onAction={() => void refetch()}
      />
    );
  }

  const cfg = configuracao;
  const provedorSelecionado = PROVEDORES_LLM.find((p) => p.valor === provider);
  const acaoChave = limparChave
    ? 'remover a chave salva'
    : chave.trim()
      ? 'cadastrar uma nova chave do provedor'
      : 'manter a chave atual';
  const usaBanco = cfg?.origemConfiguracao === 'banco';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-headline text-2xl font-bold text-on-surface">Configuração da LLM</h1>
        <p className="mt-1 max-w-2xl text-sm text-on-surface-variant">
          Define qual provedor de IA responde no chat financeiro do espaço. Somente administradores do
          espaço podem ver e alterar esta configuração. A troca de provedor vale imediatamente, sem
          reiniciar o servidor.
        </p>
      </div>

      {cfg ? (
        <div className="rounded-2xl border border-outline/10 bg-surface-container-low p-6">
          <h2 className="font-semibold text-on-surface">Configuração vigente</h2>
          <dl className="mt-3 space-y-1 text-sm text-on-surface-variant">
            <div className="flex flex-wrap gap-1">
              <dt className="font-medium text-on-surface">Origem:</dt>
              <dd>
                {usaBanco
                  ? 'salva neste espaço (prevalece sobre o padrão do servidor)'
                  : 'padrão do servidor — nenhuma configuração salva neste espaço'}
              </dd>
            </div>
            <div className="flex flex-wrap gap-1">
              <dt className="font-medium text-on-surface">Chave do provedor:</dt>
              <dd>
                {cfg.temChaveConfigurada
                  ? `configurada (termina em ••••${cfg.ultimos4DaChave ?? '????'})`
                  : 'não configurada'}
              </dd>
            </div>
            {usaBanco && cfg.atualizadoEm ? (
              <div className="flex flex-wrap gap-1">
                <dt className="font-medium text-on-surface">Última atualização:</dt>
                <dd>
                  {formatarDataHora(cfg.atualizadoEm)}
                  {cfg.atualizadoPor ? ` por ${cfg.atualizadoPor}` : ''}
                </dd>
              </div>
            ) : null}
          </dl>
          {provider === 'Muse' && cfg.solicitacoesMusePendentes > 0 ? (
            <p className="mt-3 rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-on-surface" role="status">
              Há {cfg.solicitacoesMusePendentes}{' '}
              {cfg.solicitacoesMusePendentes === 1 ? 'solicitação aguardando' : 'solicitações aguardando'}{' '}
              resposta do worker Muse.
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="rounded-2xl border border-outline/10 bg-surface-container-low p-6">
        <h2 className="font-semibold text-on-surface">Provedor e modelos</h2>
        <form
          className="mt-4 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (validar()) setConfirmarSalvar(true);
          }}
        >
          <div>
            <label htmlFor="llm-provider" className="mb-1 block text-sm font-medium text-on-surface">
              Provedor
            </label>
            <select
              id="llm-provider"
              value={provider}
              onChange={(e) => setProvider(e.target.value as ProvedorLlm)}
              className={inputClass}
            >
              {PROVEDORES_LLM.map((p) => (
                <option key={p.valor} value={p.valor}>
                  {p.rotulo}
                </option>
              ))}
            </select>
            {provedorSelecionado ? (
              <p className="mt-1 text-xs text-on-surface-variant">{provedorSelecionado.descricao}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="llm-base-url" className="mb-1 block text-sm font-medium text-on-surface">
              BaseUrl {provider === 'OpenAiCompatible' ? '' : '(opcional)'}
            </label>
            <input
              id="llm-base-url"
              type="url"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="Ex.: https://api.openai.com/v1"
              className={inputClass}
            />
            <p className="mt-1 text-xs text-on-surface-variant">
              Usada apenas pelo provedor OpenAI-compatível; para os demais provedores é ignorada.
            </p>
            <CampoErro mensagem={erros.baseUrl} />
          </div>

          <div>
            <label htmlFor="llm-fast-model" className="mb-1 block text-sm font-medium text-on-surface">
              Modelo rápido
            </label>
            <input
              id="llm-fast-model"
              type="text"
              value={fastModel}
              onChange={(e) => setFastModel(e.target.value)}
              placeholder="Ex.: claude-haiku-4-5-20251001"
              className={inputClass}
            />
            <CampoErro mensagem={erros.fastModel} />
          </div>

          <div>
            <label htmlFor="llm-reasoning-model" className="mb-1 block text-sm font-medium text-on-surface">
              Modelo de raciocínio
            </label>
            <input
              id="llm-reasoning-model"
              type="text"
              value={reasoningModel}
              onChange={(e) => setReasoningModel(e.target.value)}
              placeholder="Ex.: claude-sonnet-4-6"
              className={inputClass}
            />
            <CampoErro mensagem={erros.reasoningModel} />
          </div>

          <div>
            <label htmlFor="llm-max-tokens" className="mb-1 block text-sm font-medium text-on-surface">
              MaxTokens
            </label>
            <input
              id="llm-max-tokens"
              type="number"
              min={1}
              max={8192}
              step={1}
              value={maxTokens}
              onChange={(e) => setMaxTokens(e.target.value)}
              className="w-32 rounded-lg border border-outline/30 bg-surface-container px-3 py-2 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
            />
            <p className="mt-1 text-xs text-on-surface-variant">
              Limite de tokens por resposta, entre 1 e 8192.
            </p>
            <CampoErro mensagem={erros.maxTokens} />
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-sm text-on-surface">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-4 w-4 accent-emerald-500"
            />
            Habilitar o assistente de IA
          </label>

          <div>
            <label htmlFor="llm-chave" className="mb-1 block text-sm font-medium text-on-surface">
              Chave do provedor
            </label>
            <input
              id="llm-chave"
              type="password"
              autoComplete="new-password"
              value={chave}
              disabled={limparChave}
              onChange={(e) => setChave(e.target.value)}
              placeholder={
                cfg?.temChaveConfigurada ? 'Deixe em branco para manter a chave atual' : 'Cole a chave do provedor'
              }
              className={`${inputClass} disabled:opacity-50`}
            />
            <p className="mt-1 text-xs text-on-surface-variant">
              {provider === 'Muse'
                ? 'O provedor Muse não usa chave de provedor: as solicitações são respondidas pelo worker Muse.'
                : 'A chave é guardada criptografada no servidor e nunca é exibida novamente — depois de salva, só os últimos 4 dígitos ficam visíveis.'}
            </p>
            {cfg?.temChaveConfigurada ? (
              <label className="mt-2 flex cursor-pointer items-center gap-2 text-sm text-on-surface">
                <input
                  type="checkbox"
                  checked={limparChave}
                  onChange={(e) => {
                    setLimparChave(e.target.checked);
                    if (e.target.checked) setChave('');
                  }}
                  className="h-4 w-4 accent-emerald-500"
                />
                Remover a chave salva
              </label>
            ) : null}
          </div>

          <Button type="submit">Salvar configuração</Button>
        </form>

        {confirmarSalvar ? (
          <div className="mt-4 rounded-xl border border-outline/20 bg-surface-container p-4" data-testid="confirmar-salvar">
            <p className="text-sm text-on-surface">
              Salvar a configuração da LLM com o provedor{' '}
              <strong>{provedorSelecionado?.rotulo ?? provider}</strong>, modelo rápido{' '}
              <strong>{fastModel.trim()}</strong>, modelo de raciocínio{' '}
              <strong>{reasoningModel.trim()}</strong>, MaxTokens <strong>{Number(maxTokens)}</strong>, assistente{' '}
              <strong>{enabled ? 'habilitado' : 'desabilitado'}</strong> e {acaoChave}?
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button type="button" loading={salvando} onClick={() => void confirmarSalvarConfiguracao()}>
                Confirmar
              </Button>
              <Button type="button" variant="ghost" onClick={() => setConfirmarSalvar(false)}>
                Cancelar
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      {usaBanco ? (
        <div className="rounded-2xl border border-outline/10 bg-surface-container-low p-6">
          <h2 className="font-semibold text-on-surface">Voltar ao padrão do servidor</h2>
          <p className="mt-1 text-sm text-on-surface-variant">
            Remove a configuração salva neste espaço. O assistente volta a usar a configuração padrão do
            servidor, incluindo a chave cadastrada nele, se houver.
          </p>
          {confirmarRemover ? (
            <div className="mt-4 flex flex-wrap items-center gap-2" data-testid="confirmar-remover">
              <span className="text-sm text-on-surface">
                Remover a configuração da LLM deste espaço?
              </span>
              <Button
                type="button"
                variant="danger"
                size="sm"
                loading={removendo}
                onClick={() => void confirmarRemoverConfiguracao()}
              >
                Confirmar remoção
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmarRemover(false)}>
                Cancelar
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              variant="danger"
              size="sm"
              className="mt-4"
              onClick={() => setConfirmarRemover(true)}
            >
              Remover configuração
            </Button>
          )}
        </div>
      ) : null}
    </div>
  );
}
