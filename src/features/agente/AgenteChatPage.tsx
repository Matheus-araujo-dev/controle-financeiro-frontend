import { createElement, memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button, Dropdown, Input, Spin, Typography } from 'antd';
import type { TextAreaRef } from 'antd/es/input/TextArea';
import { SendOutlined, RobotOutlined, UserOutlined, ClearOutlined, FileOutlined, DownloadOutlined, PaperClipOutlined, CloseCircleOutlined, StopOutlined, ReloadOutlined, HistoryOutlined } from '@ant-design/icons';
import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import './agent-markdown.css';
import { agenteApi, isAbortError, type AgenteStreamEvent, type AgentFileOutputDto, type ConversaResumo } from '../../services/http/agente-api';
import { apiClient } from '../../services/http/api-client';
import { downloadBlob } from '../../shared/export/workbook';
import { API_ERROR_FALLBACK_MESSAGE, getApiErrorMessage, isLlmUnavailableError, LLM_INDISPONIVEL_MESSAGE } from '../../services/http/api-error';
import { resolveApiUrl, resolveSafeImageSrc } from './markdown-safety';
import { pedeConfirmacao } from './agente-confirmacao';
import { validarTamanhoAnexo } from './agente-anexo';
import { useCurrentUser } from '../../store/auth-store';
import { useInvalidateFinanceiro } from '../../shared/invalidate-financeiro';
import { agenteChatStorageKeys, clearLegacyAgenteChatStorage, type AgenteChatStorageKeys } from '../../shared/agente-chat-storage';

const { Text } = Typography;

function textoDoLink(children: ReactNode): string {
  return typeof children === 'string' ? children : Array.isArray(children) ? children.map(textoDoLink).join('') : '';
}

function loadFromStorage<T>(key: string | undefined, fallback: T): T {
  if (!key) return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

interface Mensagem {
  papel: 'user' | 'assistant';
  conteudo: string;
  tokensUsados?: number;
  arquivos?: AgentFileOutputDto[] | null;
  nomeArquivoEnviado?: string;
}

/** Pergunta que falhou ou foi interrompida: o anexo fica guardado para reenviar (API-09). */
interface Pendente {
  texto: string;
  arquivo: File | null;
}

const RESPOSTA_INTERROMPIDA = 'Resposta interrompida. Você pode tentar novamente.';

function progressoDoEvento(evento: AgenteStreamEvent): string | null {
  if (evento.tipo === 'processando') return evento.dados || 'Processando...';
  if (evento.tipo === 'ferramenta') return `Consultando: ${evento.dados.replace(/_/g, ' ')}`;
  return null;
}

const REMARK_PLUGINS = [remarkGfm];
const apiBaseUrl = apiClient.defaults.baseURL;

// Fora do render (R2-FE-21): com o objeto recriado a cada tecla, o Markdown de todas as
// mensagens era reprocessado enquanto o usuário digitava ou a resposta chegava em partes.
const MARKDOWN_COMPONENTS: Components = {
                    // SEG-04: imagens só da própria API ou data:; o resto vira texto (sem GET automático).
                    img: ({ src, alt }) => {
                      const seguro = resolveSafeImageSrc(typeof src === 'string' ? src : '', apiBaseUrl);
                      return seguro ? (
                        <img src={seguro} alt={alt ?? ''} className="max-w-full rounded-lg" />
                      ) : (
                        <span className="text-xs opacity-70" title="Imagem externa não carregada por segurança">
                          [imagem externa bloqueada{alt ? `: ${alt}` : ''}]
                        </span>
                      );
                    },
                    // Tabela larga rola dentro do balão em vez de vazar para fora (UX-M-09).
                    // (createElement: tabela de conteúdo Markdown, não listagem — ver table-standard.test.)
                    table: ({ children }) => (
                      <div className="agent-markdown__table-scroll overflow-x-auto">{createElement('table', null, children)}</div>
                    ),
                    // Links para fora da API ficam como texto: o endereço pode carregar dados no query string.
                    a: ({ href, children }) => {
                      const seguro = resolveApiUrl(href, apiBaseUrl);
                      if (seguro) {
                        return (
                          <a href={seguro} target="_blank" rel="noopener noreferrer">
                            {children}
                          </a>
                        );
                      }
                      const endereco = /^https?:\/\//i.test(href ?? '') ? href : undefined;
                      return (
                        <span title="Link externo desativado por segurança">
                          {children}
                          {endereco && textoDoLink(children) !== endereco ? <span className="break-all opacity-70"> ({endereco})</span> : null}
                        </span>
                      );
                    },
};

/** Uma mensagem da conversa; só rerenderiza quando a própria mensagem muda. */
const MensagemItem = memo(function MensagemItem({ msg, onBaixar }: { msg: Mensagem; onBaixar: (url: string, nome: string) => void }) {
  return (
          <div
            className={`flex gap-3 ${msg.papel === 'user' ? 'flex-row-reverse' : 'flex-row'}`}
          >
            {/* Avatar */}
            <div
              className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-sm ${
                msg.papel === 'user'
                  ? 'bg-secondary-container text-on-secondary-container'
                  : 'bg-primary-container text-on-primary-container'
              }`}
            >
              {msg.papel === 'user' ? <UserOutlined /> : <RobotOutlined />}
            </div>

            {/* Balão */}
            <div
              className={`min-w-0 max-w-[90%] rounded-2xl px-3 py-2.5 text-sm leading-relaxed sm:max-w-[75%] sm:px-4 ${
                msg.papel === 'user'
                  ? 'bg-secondary-container text-on-secondary-container rounded-tr-sm whitespace-pre-wrap'
                  : 'bg-surface-container text-on-surface rounded-tl-sm agent-markdown'
              }`}
            >
              {msg.nomeArquivoEnviado && (
                <div className="flex items-center gap-1.5 mb-1.5 text-xs opacity-70">
                  <PaperClipOutlined />
                  <span className="truncate">{msg.nomeArquivoEnviado}</span>
                </div>
              )}
              {msg.papel === 'assistant' ? (
                <Markdown
                  remarkPlugins={REMARK_PLUGINS}
                  components={MARKDOWN_COMPONENTS}
                >{msg.conteudo}</Markdown>
              ) : (
                msg.conteudo
              )}
              {msg.arquivos && msg.arquivos.length > 0 && (
                <div className="mt-2 flex flex-col gap-1.5">
                  {msg.arquivos.map((arq, i) => {
                    const url = resolveApiUrl(arq.url, apiBaseUrl);
                    if (!url) {
                      return (
                        <span key={i} className="text-xs opacity-70">
                          <FileOutlined /> {arq.nome} (endereço fora da API, não carregado)
                        </span>
                      );
                    }
                    return arq.mimeType.startsWith('image/') ? (
                      <div key={i} className="relative group">
                        <img src={url} alt={arq.nome} className="max-w-full rounded-lg" />
                        <button
                          type="button"
                          onClick={() => onBaixar(url, arq.nome)}
                          aria-label={`Baixar imagem ${arq.nome}`}
                          title="Baixar imagem"
                          className="absolute right-2 top-2 grid h-11 w-11 place-items-center rounded-full bg-surface/80 text-on-surface opacity-0 transition-opacity hover:bg-surface focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
                        >
                          <DownloadOutlined />
                        </button>
                      </div>
                    ) : (
                      <button
                        key={i}
                        type="button"
                        onClick={() => onBaixar(url, arq.nome)}
                        aria-label={`Baixar ${arq.nome}`}
                        className="flex min-h-11 items-center gap-2 rounded-lg border border-outline-variant bg-surface px-3 py-2 text-left text-xs text-on-surface transition-colors hover:border-primary"
                      >
                        <FileOutlined className="text-primary shrink-0" />
                        <span className="truncate flex-1">{arq.nome}</span>
                        <DownloadOutlined className="text-on-surface-variant shrink-0" />
                      </button>
                    );
                  })}
                </div>
              )}
              {msg.tokensUsados !== undefined && (
                <div className="mt-1 text-xs opacity-40 text-right">{msg.tokensUsados} tokens</div>
              )}
            </div>
          </div>
  );
});

/** Teto do histórico guardado no aparelho; o restante continua no servidor ("Conversas anteriores"). */
const MAX_MENSAGENS_LOCAIS = 50;

export function AgenteChatPage() {
  const currentUser = useCurrentUser();
  const userId = currentUser?.userId;
  const espacoId = currentUser?.workspace?.id ?? currentUser?.familia?.id;
  const storageKeys = useMemo(
    () => agenteChatStorageKeys(userId ? { userId, workspace: espacoId ? { id: espacoId } : null } : null),
    [userId, espacoId]
  );

  useEffect(() => {
    clearLegacyAgenteChatStorage();
  }, []);

  // A `key` remonta o chat quando o usuário ou o espaço ativo muda: cada escopo tem o próprio histórico.
  return <AgenteChat key={storageKeys?.mensagens ?? 'sem-sessao'} storageKeys={storageKeys} />;
}

function AgenteChat({ storageKeys }: { storageKeys: AgenteChatStorageKeys | null }) {
  const [mensagens, setMensagens] = useState<Mensagem[]>(() => loadFromStorage(storageKeys?.mensagens, []));
  const [entrada, setEntrada] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [conversaId, setConversaId] = useState<string | undefined>(() => loadFromStorage(storageKeys?.conversaId, undefined));
  const [erro, setErro] = useState<string | null>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [progresso, setProgresso] = useState<string | null>(null);
  const [parcial, setParcial] = useState<string | null>(null);
  const [pendente, setPendente] = useState<Pendente | null>(null);
  const [conversas, setConversas] = useState<ConversaResumo[] | null>(null);
  const [carregandoConversas, setCarregandoConversas] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<TextAreaRef>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Sair da tela cancela a resposta em andamento.
  useEffect(() => () => abortRef.current?.abort(), []);

  useEffect(() => {
    if (!storageKeys) return;
    try {
      localStorage.setItem(storageKeys.mensagens, JSON.stringify(mensagens.slice(-MAX_MENSAGENS_LOCAIS)));
      if (conversaId) localStorage.setItem(storageKeys.conversaId, JSON.stringify(conversaId));
      else localStorage.removeItem(storageKeys.conversaId);
    } catch { /* quota exceeded — ignore */ }
  }, [mensagens, conversaId, storageKeys]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [mensagens, enviando, parcial]);

  const invalidateFinanceiro = useInvalidateFinanceiro();
  /**
   * API-09: resposta por SSE (progresso, texto parcial, "Parar"). Em erro ou interrupção o texto e o anexo
   * ficam em `pendente` para "Tentar novamente", sem repetir a mensagem do usuário na conversa.
   */
  const enviar = useCallback(async (textoRapido?: string, reenvio?: Pendente) => {
    const texto = (reenvio?.texto ?? textoRapido ?? entrada).trim();
    if (!texto || enviando) return;

    const arquivoAtual = reenvio ? reenvio.arquivo : textoRapido ? null : arquivo;
    if (!textoRapido && !reenvio) {
      setEntrada('');
      setArquivo(null);
    }
    setErro(null);
    setPendente(null);
    setProgresso(null);
    setParcial(null);
    if (!reenvio) {
      setMensagens((prev) => [...prev, { papel: 'user', conteudo: texto, nomeArquivoEnviado: arquivoAtual?.name }]);
    }
    setEnviando(true);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await agenteApi.perguntarStream(
        { mensagem: texto, conversaId, arquivo: arquivoAtual },
        {
          signal: controller.signal,
          onEvent: (evento) => {
            const etapa = progressoDoEvento(evento);
            if (etapa) setProgresso(etapa);
            if (evento.tipo === 'texto') setParcial(evento.dados);
          },
        }
      );
      setConversaId(res.conversaId);
      // O agente pode ter gravado (ex.: editar "esta e as futuras" de uma recorrência): as telas abertas
      // rebuscam em vez de mostrar o valor antigo do cache.
      invalidateFinanceiro();
      setMensagens((prev) => [
        ...prev,
        { papel: 'assistant', conteudo: res.resposta, tokensUsados: res.tokensUsados, arquivos: res.arquivos },
      ]);
    } catch (err) {
      setPendente({ texto, arquivo: arquivoAtual });
      if (isAbortError(err) || controller.signal.aborted) {
        setErro(RESPOSTA_INTERROMPIDA);
      } else {
        // 503 LLM_UNAVAILABLE traz a orientação do backend (ex.: trocar a chave); o texto fixo é só reserva.
        const mensagem = getApiErrorMessage(err);
        setErro(isLlmUnavailableError(err) && mensagem === API_ERROR_FALLBACK_MESSAGE ? LLM_INDISPONIVEL_MESSAGE : mensagem);
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setEnviando(false);
      setProgresso(null);
      setParcial(null);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [entrada, enviando, conversaId, arquivo, invalidateFinanceiro]);

  const parar = () => abortRef.current?.abort();

  const carregarConversas = async () => {
    setCarregandoConversas(true);
    try {
      setConversas(await agenteApi.listarConversas());
    } catch (err) {
      setErro(getApiErrorMessage(err));
    } finally {
      setCarregandoConversas(false);
    }
  };

  /** Abre uma conversa salva no servidor (de outro aparelho ou anterior à limpeza local). */
  const abrirConversa = async (id: string) => {
    try {
      const detalhe = await agenteApi.obterConversa(id);
      setMensagens(
        detalhe.mensagens
          .filter((m) => (m.papel === 'user' || m.papel === 'assistant') && m.conteudo.trim())
          .map((m) => ({ papel: m.papel as Mensagem['papel'], conteudo: m.conteudo }))
      );
      setConversaId(detalhe.id);
      setErro(null);
      setPendente(null);
    } catch (err) {
      setErro(getApiErrorMessage(err));
    }
  };

  const ultima = mensagens[mensagens.length - 1];
  const aguardandoConfirmacao = !enviando && ultima?.papel === 'assistant' && pedeConfirmacao(ultima.conteudo);

  const limpar = () => {
    setMensagens([]);
    setConversaId(undefined);
    setErro(null);
    setPendente(null);
    setEntrada('');
    setArquivo(null);
    if (storageKeys) {
      try { localStorage.removeItem(storageKeys.mensagens); localStorage.removeItem(storageKeys.conversaId); } catch { /* ignore */ }
    }
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  /**
   * Baixa o arquivo gerado pelo agente com a sessão da API (UX-M-14): o atributo `download` é ignorado
   * em link de outra origem e abriria o arquivo em vez de salvar.
   */
  const baixarArquivo = useCallback((url: string, nome: string) => {
    void apiClient
      .get<Blob>(url, { responseType: 'blob' })
      .then(({ data }) => downloadBlob(data, nome))
      .catch((err: unknown) => setErro(getApiErrorMessage(err)));
  }, []);

  // Altura pela posição real do chat (avisos acima dele, como o de convites, mudam o topo): a conversa
  // termina logo acima da barra inferior no celular e do rodapé no desktop.
  const chatRef = useRef<HTMLDivElement>(null);
  const [chatTop, setChatTop] = useState<number | null>(null);
  useEffect(() => {
    const medir = () => {
      const el = chatRef.current;
      if (el) setChatTop(Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY)));
    };
    medir();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(medir) : null;
    // Avisos inseridos acima do chat aumentam algum ancestral; observar a cadeia toda pega isso.
    for (let el = chatRef.current?.parentElement; el; el = el.parentElement) observer?.observe(el);
    window.addEventListener('resize', medir);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', medir);
    };
  }, []);

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      enviar();
    }
  };

  return (
    // UX-M-09: a conversa ocupa a altura útil entre o cabeçalho do app e a barra inferior (ou o rodapé
    // no desktop); a lista rola e o compositor fica sempre embaixo.
    <div
      ref={chatRef}
      data-testid="agente-chat"
      style={chatTop !== null ? { height: `calc(100dvh - ${chatTop}px - var(--chat-bottom-reserve))` } : undefined}
      className="flex h-[calc(100dvh-var(--shell-header-h)-8rem)] min-h-[22rem] flex-col overflow-hidden rounded-card border border-outline-variant/40 bg-surface-container-low [--chat-bottom-reserve:6rem] lg:[--chat-bottom-reserve:2rem]"
    >
      {/* Cabeçalho */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-outline-variant px-3 py-2 sm:px-6">
        <div className="flex min-w-0 items-center gap-2">
          <RobotOutlined className="text-primary text-xl" />
          <span className="truncate font-headline text-base font-semibold text-on-surface">
            Assistente financeiro
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Dropdown
            trigger={['click']}
            onOpenChange={(aberto) => { if (aberto) void carregarConversas(); }}
            menu={{
              items: conversas && conversas.length > 0
                ? conversas.map((c) => ({
                    key: c.id,
                    label: `${new Date(c.ultimaMensagemUtc ?? c.criadaEmUtc).toLocaleDateString('pt-BR')} · ${c.ultimaMensagemResumo ?? 'Conversa'}`,
                  }))
                : [{ key: 'vazio', label: carregandoConversas ? 'Carregando...' : 'Nenhuma conversa salva', disabled: true }],
              onClick: ({ key }) => { if (key !== 'vazio') void abrirConversa(key); },
            }}
          >
            <Button
              type="text"
              size="small"
              icon={<HistoryOutlined />}
              disabled={enviando}
              className="text-on-surface-variant hover:text-on-surface"
            >
              Conversas
            </Button>
          </Dropdown>
          {mensagens.length > 0 && (
            <Button
              type="text"
              size="small"
              icon={<ClearOutlined />}
              onClick={limpar}
              disabled={enviando}
              className="text-on-surface-variant hover:text-on-surface"
            >
              Nova conversa
            </Button>
          )}
        </div>
      </div>

      {/* Lista de mensagens */}
      <div
        ref={listRef}
        className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-4 sm:px-6"
      >
        {mensagens.length === 0 && !enviando && (
          <div className="flex flex-col items-center justify-center h-full gap-3 text-on-surface-variant">
            <RobotOutlined style={{ fontSize: 48, opacity: 0.3 }} />
            <p className="text-sm text-center max-w-sm">
              Olá! Sou seu assistente financeiro. Posso responder perguntas como:
            </p>
            <div className="flex w-full max-w-sm flex-col gap-2 text-sm">
              {[
                '"Como estão as finanças esse mês?"',
                '"Quanto gastei em alimentação?"',
                '"Qual meu saldo atual?"',
                '"Liste as categorias disponíveis."',
              ].map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => { setEntrada(ex.replace(/"/g, '')); inputRef.current?.focus(); }}
                  className="min-h-11 rounded-control border border-outline-variant px-3 py-2 text-left text-on-surface-variant transition-colors hover:border-primary hover:text-primary"
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>
        )}

        {mensagens.map((msg, idx) => (
          <MensagemItem key={idx} msg={msg} onBaixar={baixarArquivo} />
        ))}

        {enviando && (
          <div className="flex gap-3">
            <div className="shrink-0 w-8 h-8 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center text-sm">
              <RobotOutlined />
            </div>
            <div className="max-w-[90%] px-4 py-3 bg-surface-container sm:max-w-[75%] rounded-2xl rounded-tl-sm text-sm" aria-live="polite">
              {parcial ? (
                <div className="agent-markdown whitespace-pre-wrap">{parcial}</div>
              ) : (
                <div className="flex items-center gap-2 text-on-surface-variant">
                  <Spin size="small" />
                  {progresso && <span className="text-xs">{progresso}</span>}
                </div>
              )}
            </div>
          </div>
        )}

        {aguardandoConfirmacao && (
          <div className="flex flex-wrap gap-2 pl-11" role="group" aria-label="Responder ao pedido de confirmação">
            <Button size="small" type="primary" onClick={() => enviar('Sim, pode confirmar.')}>
              Confirmar
            </Button>
            <Button size="small" onClick={() => enviar('Não, cancele essa operação.')}>
              Cancelar
            </Button>
          </div>
        )}

        {erro && (
          <div role="alert" className="flex flex-wrap items-center gap-2 px-4 py-2.5 bg-error-container text-on-error-container rounded-xl text-sm">
            <span className="flex-1 min-w-0">{erro}</span>
            {pendente && (
              <Button size="small" icon={<ReloadOutlined />} onClick={() => void enviar(undefined, pendente)}>
                Tentar novamente{pendente.arquivo ? ' (com o anexo)' : ''}
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Área de entrada */}
      <div className="shrink-0 border-t border-outline-variant px-3 py-3 sm:px-6">
        {arquivo && (
          <div className="flex items-center gap-2 mb-2 px-3 py-1.5 rounded-lg bg-surface-container text-on-surface text-xs max-w-fit">
            <PaperClipOutlined className="text-primary" />
            <span className="truncate max-w-[200px]">{arquivo.name}</span>
            <button
              type="button"
              aria-label={`Remover anexo ${arquivo.name}`}
              onClick={() => setArquivo(null)}
              className="tap-44 text-on-surface-variant transition-colors hover:text-error"
            >
              <CloseCircleOutlined />
            </button>
          </div>
        )}
        <div className="flex gap-2 items-end">
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            accept="image/*,.pdf,.csv,.xlsx,.xls,.json,.txt"
            onChange={(e) => {
              const f = e.target.files?.[0];
              const problema = f ? validarTamanhoAnexo(f) : null;
              if (problema) setErro(problema);
              else if (f) setArquivo(f);
              e.target.value = '';
            }}
          />
          <Button
            type="text"
            icon={<PaperClipOutlined />}
            onClick={() => fileInputRef.current?.click()}
            disabled={enviando}
            title="Anexar arquivo"
            aria-label="Anexar arquivo"
            className="!h-11 !w-11 shrink-0 text-on-surface-variant hover:text-primary"
          />
          <Input.TextArea
            ref={inputRef}
            value={entrada}
            onChange={(e) => setEntrada(e.target.value)}
            onKeyDown={onKeyDown}
            aria-label="Mensagem para o assistente"
            placeholder="Digite sua pergunta…"
            enterKeyHint="send"
            autoSize={{ minRows: 1, maxRows: 5 }}
            disabled={enviando}
            className="min-w-0 flex-1 !min-h-11"
            style={{ resize: 'none' }}
          />
          {enviando ? (
            <Button danger icon={<StopOutlined />} onClick={parar} aria-label="Parar resposta" className="!h-11 shrink-0">
              <span className="max-sm:sr-only">Parar</span>
            </Button>
          ) : (
            <Button
              type="primary"
              icon={<SendOutlined />}
              onClick={() => enviar()}
              disabled={!entrada.trim()}
              aria-label="Enviar"
              className="!h-11 shrink-0"
            >
              <span className="max-sm:sr-only">Enviar</span>
            </Button>
          )}
        </div>
        <Text className="mt-1 block text-xs text-on-surface-variant max-sm:hidden">
          Responde só sobre as finanças do espaço. Enter envia; Shift+Enter quebra a linha.
        </Text>
      </div>
    </div>
  );
}
