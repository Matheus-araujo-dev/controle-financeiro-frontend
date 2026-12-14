import {
  Avatar,
  Card,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Typography
} from 'antd';
import { Children, useEffect, useRef, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PlusOutlined } from '@ant-design/icons';
import {
  alterarPapelMembro,
  criarConvite,
  criarWorkspace,
  listarMinhasParticipacoes,
  obterMinhaFamilia,
  removerMembro,
  renomearFamilia,
  regenerarLinkConvite,
  revogarConvite,
  selecionarWorkspace,
  type ConviteFamiliaResponse
} from './familia-api';
import { notify } from '../../store/notification-store';
import { useAuthStore, useCurrentUser, useWorkspaceAtual } from '../../store/auth-store';
import { getApiErrorMessage } from '../../services/http/api-error';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';
import { RecorrenciaHorizonteCard } from '../financeiro/RecorrenciaHorizonteCard';

const MAX_WORKSPACES = 3;

const papelOptions = [
  { value: 'Administrador', label: 'Administrador' },
  { value: 'Membro', label: 'Membro' },
  { value: 'Visualizador', label: 'Visualizador' }
];

const papelClass: Record<string, string> = {
  Administrador: 'text-primary border-primary/40 bg-primary/10',
  Membro: 'text-warning border-warning/40 bg-warning/10',
  Visualizador: 'text-on-surface-variant border-on-surface/10 bg-on-surface/5'
};

function PapelBadge({ papel }: { papel: string }) {
  return (
    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${papelClass[papel] ?? papelClass['Visualizador']}`}>
      {papel}
    </span>
  );
}

/** Lista simples (substitui o `List` do antd, depreciado — CC-08). */
function ItemList({ empty, children }: { empty?: string; children: ReactNode }) {
  const hasItems = Children.count(children) > 0;
  if (!hasItems) return empty ? <p className="py-4 text-center text-sm text-on-surface-variant">{empty}</p> : null;
  return <ul className="divide-y divide-on-surface/5">{children}</ul>;
}

function ItemRow({ avatar, title, description, actions }: { avatar?: ReactNode; title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-3 py-3">
      {avatar ? <div className="shrink-0">{avatar}</div> : null}
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm text-on-surface">{title}</div>
        {description ? <div className="truncate text-xs text-on-surface-variant">{description}</div> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </li>
  );
}

function MinhasParticipacoes() {
  const queryClient = useQueryClient();
  const workspaceAtual = useWorkspaceAtual();
  const [switching, setSwitching] = useState<string | null>(null);
  const [creatingWorkspace, setCreatingWorkspace] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [nomeWorkspace, setNomeWorkspace] = useState('');

  const { data: participacoes = [], isLoading: loading } = useQuery({
    queryKey: ['participacoes', 'minhas'],
    queryFn: () => listarMinhasParticipacoes(),
    staleTime: 60_000
  });

  const handleCriarWorkspace = async () => {
    if (creatingWorkspace || participacoes.length >= MAX_WORKSPACES) return;
    setCreatingWorkspace(true);
    try {
      const resultado = await criarWorkspace(nomeWorkspace.trim() ? { nome: nomeWorkspace.trim() } : {});
      useAuthStore.getState().applyTokenResponse(resultado.sessao);
      await queryClient.invalidateQueries({ queryKey: ['participacoes', 'minhas'] });
      notify('success', 'Novo espaço criado');
      setModalOpen(false);
      setNomeWorkspace('');
      window.location.reload();
    } catch (err) {
      notify('error', 'Não foi possível criar o espaço', getApiErrorMessage(err));
    } finally {
      setCreatingWorkspace(false);
    }
  };

  const handleSelecionar = async (id: string) => {
    if (switching) return;
    setSwitching(id);
    try {
      const resultado = await selecionarWorkspace(id);
      useAuthStore.getState().applyTokenResponse(resultado.sessao);
      notify('success', 'Espaço ativo alterado');
      window.location.reload();
    } catch (err) {
      notify('error', 'Não foi possível trocar de espaço', getApiErrorMessage(err));
    } finally {
      setSwitching(null);
    }
  };

  const podeCriar = participacoes.length < MAX_WORKSPACES;

  return (
    <>
      <Card
        loading={loading}
        title={`Meus espaços (${participacoes.length}/${MAX_WORKSPACES})`}
        extra={
          <Space>
            <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${podeCriar ? 'text-primary border-primary/40 bg-primary/10' : 'text-error border-error/40 bg-error/10'}`}>
              {podeCriar ? `${MAX_WORKSPACES - participacoes.length} disponível(is)` : 'Limite atingido'}
            </span>
            {podeCriar && (
              <Button size="sm" icon={<PlusOutlined />} onClick={() => setModalOpen(true)}>
                Criar espaço
              </Button>
            )}
          </Space>
        }
      >
        <ItemList empty="Nenhum espaço encontrado.">
          {participacoes.map((p) => {
            const ativo = p.id === workspaceAtual?.id || p.ativa;
            return (
              <ItemRow
                key={p.id}
                avatar={
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-primary/10 border border-primary/20">
                    <span className="material-symbols-outlined text-base" style={{ color: '#2bf58e' }}>workspaces</span>
                  </div>
                }
                title={<span className={ativo ? 'font-bold' : undefined}>{p.nome}</span>}
                description={<PapelBadge papel={p.meuPapel} />}
                actions={
                  ativo ? (
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full border text-primary border-primary/40 bg-primary/10">
                      Ativo
                    </span>
                  ) : (
                    <Button size="sm" loading={switching === p.id} onClick={() => void handleSelecionar(p.id)}>
                      Usar este espaço
                    </Button>
                  )
                }
              />
            );
          })}
        </ItemList>
        {podeCriar && (
          <p className="text-xs text-on-surface-variant mt-3">
            Você pode criar um novo espaço ou ser convidado para um existente. Limite: {MAX_WORKSPACES} espaços.
          </p>
        )}
      </Card>

      <Modal
        open={modalOpen}
        title="Criar novo espaço"
        onCancel={() => { setModalOpen(false); setNomeWorkspace(''); }}
        onOk={() => void handleCriarWorkspace()}
        okText="Criar"
        cancelText="Cancelar"
        confirmLoading={creatingWorkspace}
        okButtonProps={{ disabled: creatingWorkspace }}
      >
        <Space orientation="vertical" style={{ width: '100%', marginTop: 8 }}>
          <Typography.Text>Escolha um nome para o seu novo espaço de trabalho.</Typography.Text>
          <Input
            autoFocus
            placeholder="Ex: Finanças pessoais, Família Silva..."
            value={nomeWorkspace}
            onChange={(e) => setNomeWorkspace(e.target.value)}
            onPressEnter={() => void handleCriarWorkspace()}
            maxLength={100}
          />
        </Space>
      </Modal>
    </>
  );
}

function EspacoAtivoNome({ nome, isAdmin, onRenomear }: { nome: string; isAdmin: boolean; onRenomear: (v: string) => void }) {
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState(nome);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { setValor(nome); }, [nome]);

  const confirmar = () => {
    setEditando(false);
    if (valor.trim() && valor.trim() !== nome) onRenomear(valor.trim());
    else setValor(nome);
  };

  if (editando) {
    return (
      <div className="flex items-center gap-2">
        <input
          ref={inputRef}
          autoFocus
          className="text-2xl font-bold bg-transparent border-b border-primary outline-none text-on-surface w-full"
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') confirmar(); if (e.key === 'Escape') { setEditando(false); setValor(nome); } }}
          onBlur={confirmar}
        />
        <button type="button" onClick={confirmar} aria-label="Salvar nome do espaço" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-primary hover:bg-primary/10">
          <span aria-hidden="true" className="material-symbols-outlined text-base">check</span>
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 group">
      <h3 className="text-2xl font-bold text-on-surface m-0">{nome}</h3>
      {isAdmin && (
        <button
          type="button"
          onClick={() => setEditando(true)}
          aria-label="Renomear espaço"
          // UX-M-14: em tela de toque (sem hover) o ícone fica sempre visível; no teclado, ao focar.
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-on-surface-variant opacity-0 transition-opacity hover:bg-on-surface/5 hover:text-primary focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-base">edit</span>
        </button>
      )}
    </div>
  );
}

function linkDoConvite(token: string) {
  return `${window.location.origin}/convite/${token}`;
}

export function FamiliaPage() {
  const queryClient = useQueryClient();
  const currentUser = useCurrentUser();
  const [conviteLink, setConviteLink] = useState<string | null>(null);
  const [conviteLinkNovo, setConviteLinkNovo] = useState(false);
  const [regenerando, setRegenerando] = useState<ConviteFamiliaResponse | null>(null);
  const [regenerandoLoading, setRegenerandoLoading] = useState(false);
  const [conviteForm] = Form.useForm<{ email: string; papel: string }>();

  const { data: familia, isLoading: loading, error: familiaError } = useQuery({
    queryKey: ['familia', 'current'],
    queryFn: () => obterMinhaFamilia(),
    staleTime: 60_000
  });

  const error = familiaError ? getApiErrorMessage(familiaError) : null;
  const isAdmin = familia?.meuPapel === 'Administrador';

  const invalidateFamilia = () => queryClient.invalidateQueries({ queryKey: ['familia', 'current'] });

  const handleCriarConvite = async (values: { email: string; papel: string }) => {
    try {
      const convite = await criarConvite(values.email, values.papel);
      setConviteLinkNovo(false);
      setConviteLink(linkDoConvite(convite.token));
      conviteForm.resetFields();
      await invalidateFamilia();
    } catch (err) {
      notify('error', 'Não foi possível criar o convite', getApiErrorMessage(err));
    }
  };

  const handleRevogar = async (id: string) => {
    try {
      await revogarConvite(id);
      notify('success', 'Convite revogado');
      await invalidateFamilia();
    } catch (err) {
      notify('error', 'Não foi possível revogar o convite', getApiErrorMessage(err));
    }
  };

  const handleAlterarPapel = async (membroId: string, papel: string) => {
    try {
      await alterarPapelMembro(membroId, papel);
      notify('success', 'Papel atualizado');
      await invalidateFamilia();
    } catch (err) {
      notify('error', 'Não foi possível alterar o papel', getApiErrorMessage(err));
    }
  };

  const handleRemover = async (membroId: string) => {
    try {
      await removerMembro(membroId);
      notify('success', 'Membro removido');
      await invalidateFamilia();
    } catch (err) {
      notify('error', 'Não foi possível remover o membro', getApiErrorMessage(err));
    }
  };

  // UX-W-29: "Link copiado" só quando a cópia funcionou (clipboard pode ser negado/indisponível).
  const copiarLink = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link);
      notify('success', 'Link copiado');
    } catch {
      notify('error', 'Não foi possível copiar o link', 'Selecione e copie manualmente o link exibido.');
    }
  };
  const copiarLinkConvite = async () => {
    if (conviteLink) await copiarLink(conviteLink);
  };

  // UX-W-29: o link antigo não pode ser reexibido (só o hash fica salvo); gera um novo, copia e mostra.
  const handleRegenerarLink = async () => {
    if (!regenerando) return;
    setRegenerandoLoading(true);
    try {
      const convite = await regenerarLinkConvite(regenerando.id);
      const link = linkDoConvite(convite.token);
      setRegenerando(null);
      setConviteLinkNovo(true);
      setConviteLink(link);
      await copiarLink(link);
      await invalidateFamilia();
    } catch (err) {
      notify('error', 'Não foi possível gerar um novo link', getApiErrorMessage(err));
    } finally {
      setRegenerandoLoading(false);
    }
  };

  const handleRenomear = async (nome: string) => {
    try {
      const atualizada = await renomearFamilia(nome);
      queryClient.setQueryData(['familia', 'current'], atualizada);
      notify('success', 'Espaço renomeado');
    } catch (err) {
      notify('error', 'Não foi possível renomear o espaço', getApiErrorMessage(err));
    }
  };

  return (
    <Space orientation="vertical" size={24} style={{ width: '100%' }}>
      <p className="text-sm text-on-surface-variant">Gerencie seus espaços, membros e convites.</p>

      <MinhasParticipacoes />

      {error ? (
        // UX-M-10: no celular o botão vai para baixo do texto, em largura total.
        <div role="alert" className="flex flex-col gap-3 rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 sm:flex-row sm:items-start">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <span aria-hidden="true" className="material-symbols-outlined text-warning mt-0.5 text-base">warning</span>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-warning">Espaço ativo indisponível</p>
              <p className="text-xs text-on-surface-variant mt-0.5">{error}</p>
            </div>
          </div>
          <Button size="sm" className="max-sm:w-full max-sm:min-h-11" onClick={() => void invalidateFamilia()}>Tentar novamente</Button>
        </div>
      ) : (
        <>
          <Card loading={loading} title="Espaço ativo">
            {familia ? (
              <div className="flex flex-col gap-3">
                <EspacoAtivoNome nome={familia.nome} isAdmin={isAdmin} onRenomear={(v) => void handleRenomear(v)} />
                <p className="text-sm text-on-surface-variant">
                  Seu papel: <PapelBadge papel={familia.meuPapel} />
                </p>
              </div>
            ) : null}
          </Card>

          {familia ? <RecorrenciaHorizonteCard isAdmin={isAdmin} /> : null}

          <Card loading={loading} title="Membros">
            <ItemList empty="Nenhum membro.">
              {(familia?.membros ?? []).map((membro) => (
                <ItemRow
                  key={membro.id}
                  avatar={<Avatar src={membro.avatarUrl ?? undefined}>{membro.nome.charAt(0)}</Avatar>}
                  title={membro.nome}
                  description={membro.email}
                  actions={
                    isAdmin && membro.usuarioId !== currentUser?.userId ? (
                      <>
                        <Select
                          size="small"
                          aria-label={`Papel de ${membro.nome}`}
                          value={membro.papel}
                          options={papelOptions}
                          style={{ width: 150 }}
                          onChange={(papel) => void handleAlterarPapel(membro.id, papel)}
                        />
                        <Popconfirm title="Remover este membro do espaço?" onConfirm={() => void handleRemover(membro.id)}>
                          <Button variant="danger" size="sm">
                            Remover
                          </Button>
                        </Popconfirm>
                      </>
                    ) : (
                      <PapelBadge papel={membro.papel} />
                    )
                  }
                />
              ))}
            </ItemList>
          </Card>

          {isAdmin ? (
            <Card title="Convidar para o espaço">
              <div className="flex items-start gap-3 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 mb-4">
                <span className="material-symbols-outlined text-primary mt-0.5 text-base">info</span>
                <div>
                  <p className="text-sm font-semibold text-on-surface">Limite de participações</p>
                  <p className="text-xs text-on-surface-variant mt-0.5">O convidado só pode aceitar se ainda não estiver em 3 espaços.</p>
                </div>
              </div>
              <Form form={conviteForm} layout="inline" onFinish={(values) => void handleCriarConvite(values)}>
                <Form.Item
                  name="email"
                  rules={[
                    { required: true, message: 'Informe o e-mail.' },
                    { type: 'email', message: 'E-mail inválido.' }
                  ]}
                >
                  <Input placeholder="email@exemplo.com" style={{ width: 260 }} />
                </Form.Item>
                <Form.Item name="papel" initialValue="Membro">
                  <Select options={papelOptions} style={{ width: 160 }} />
                </Form.Item>
                <Form.Item>
                  <Button type="submit" icon={<PlusOutlined />}>
                    Gerar convite
                  </Button>
                </Form.Item>
              </Form>

              {(familia?.convitesPendentes.length ?? 0) > 0 ? (
                <div className="mt-4">
                  <p className="mb-2 text-sm font-semibold text-on-surface">Convites pendentes</p>
                  <ItemList>
                    {(familia?.convitesPendentes ?? []).map((convite) => (
                      <ItemRow
                        key={convite.id}
                        title={convite.emailConvidado}
                        description={`${convite.papel} · expira em ${new Date(convite.expiraEmUtc).toLocaleString('pt-BR')}`}
                        actions={
                          <>
                            <Button
                              variant="secondary"
                              aria-label={`Gerar novo link e copiar o convite de ${convite.emailConvidado}`}
                              onClick={() => setRegenerando(convite)}
                            >
                              Gerar novo link e copiar
                            </Button>
                            <Button variant="danger" onClick={() => void handleRevogar(convite.id)}>
                              Revogar
                            </Button>
                          </>
                        }
                      />
                    ))}
                  </ItemList>
                </div>
              ) : null}
            </Card>
          ) : null}
        </>
      )}

      <ConfirmDialog
        open={!!regenerando}
        eyebrow="Convite"
        icon="link"
        title="Gerar um novo link?"
        body={
          regenerando
            ? `O link enviado antes para ${regenerando.emailConvidado} deixa de valer. O novo link é copiado e vale por mais tempo a partir de agora.`
            : ''
        }
        confirmLabel="Gerar novo link e copiar"
        loading={regenerandoLoading}
        onClose={() => setRegenerando(null)}
        onConfirm={() => void handleRegenerarLink()}
      />

      <Modal
        open={!!conviteLink}
        title={conviteLinkNovo ? 'Novo link do convite' : 'Convite criado'}
        onCancel={() => setConviteLink(null)}
        footer={[
          <Button
            key="copiar"
            onClick={() => void copiarLinkConvite()}
          >
            Copiar link
          </Button>,
          <Button key="fechar" onClick={() => setConviteLink(null)}>
            Fechar
          </Button>
        ]}
      >
        <Typography.Paragraph>
          Envie este link para a pessoa convidada. Ela precisa entrar com a conta Google e aceitar o convite.
        </Typography.Paragraph>
        <Typography.Paragraph copyable={{ text: conviteLink ?? '' }} code>
          {conviteLink}
        </Typography.Paragraph>
      </Modal>
    </Space>
  );
}
