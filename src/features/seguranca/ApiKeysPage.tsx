import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { DateInput } from '../../components/forms/DateInput';
import { Button } from '../../components/ui/Button';
import { PageState } from '../../components/states/PageState';
import { apiKeysApi } from '../../services/http/api-keys-api';
import { notify } from '../../store/notification-store';
import { getApiErrorMessage } from '../../services/http/api-error';
import type { ApiKey, ApiKeyCriada, ApiKeyEscopo, ApiKeyEscopoCriacao } from '../../types/api-keys';
import { addDaysIso, formatDateBR, todayIso } from '../../shared/date';

function formatarData(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'UTC' });
}

/** Validade máxima aceita pelo backend: 1 ano (o servidor tolera 366 dias). */
const VALIDADE_MAXIMA_DIAS = 365;

/**
 * Datas aceitas para a expiração (yyyy-mm-dd), no dia de Brasília: de amanhã até daqui a 1 ano.
 */
function limitesExpiracao(agora: Date = new Date()) {
  const hoje = todayIso(agora);
  return { min: addDaysIso(hoje, 1), max: addDaysIso(hoje, VALIDADE_MAXIMA_DIAS) };
}

/**
 * A chave vale até o fim do dia escolhido em Brasília (R2-FE-54). Antes ia como meia-noite UTC e
 * expirava às 21h do dia anterior.
 */
function fimDoDiaBrasiliaUtc(dia: string) {
  return new Date(`${dia}T23:59:59-03:00`).toISOString();
}

const ESCOPOS: Array<{ value: ApiKeyEscopoCriacao; label: string; descricao: string }> = [
  { value: 'Leitura', label: 'Leitura', descricao: 'Só consulta dados. Qualquer tentativa de criar, alterar ou excluir é recusada.' },
  { value: 'Escrita', label: 'Escrita', descricao: 'Consulta e altera dados do espaço, como um agente que lança contas.' },
  { value: 'Worker', label: 'Worker', descricao: 'Só processa a fila do assistente (Muse). Não acessa o restante da API.' }
];

const ESCOPO_ROTULO: Record<ApiKeyEscopo, string> = {
  Leitura: 'Leitura',
  Escrita: 'Escrita',
  Worker: 'Worker',
  Legado: 'Legado'
};

function rotuloEscopo(escopo: string | null | undefined) {
  return ESCOPO_ROTULO[(escopo ?? 'Legado') as ApiKeyEscopo] ?? String(escopo);
}

export function ApiKeysPage() {
  const qc = useQueryClient();
  const [nome, setNome] = useState('');
  const [expiracao, setExpiracao] = useState('');
  const [escopo, setEscopo] = useState<ApiKeyEscopoCriacao>('Escrita');
  const [confirmarCriacao, setConfirmarCriacao] = useState(false);
  const [erroExpiracao, setErroExpiracao] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);
  // A chave completa vive apenas neste estado local (descartado quando a página desmonta):
  // nunca vai para localStorage, store persistida, cache de query, URL ou console.
  const [chaveCriada, setChaveCriada] = useState<ApiKeyCriada | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [revogarId, setRevogarId] = useState<string | null>(null);
  const [revogandoId, setRevogandoId] = useState<string | null>(null);

  const {
    data: chaves,
    isLoading,
    isError,
    error,
    refetch
  } = useQuery({
    queryKey: ['api-keys'],
    queryFn: apiKeysApi.listar
  });

  async function confirmarCriarChave() {
    const nomeNormalizado = nome.trim();
    if (!nomeNormalizado || criando) return;

    setCriando(true);
    try {
      const criada = await apiKeysApi.criar({
        nome: nomeNormalizado,
        escopo,
        ...(expiracao ? { expiraEmUtc: fimDoDiaBrasiliaUtc(expiracao) } : {})
      });
      setChaveCriada(criada);
      setCopiado(false);
      setNome('');
      setExpiracao('');
      setEscopo('Escrita');
      setConfirmarCriacao(false);
      // Não invalida a lista enquanto a chave criada está na tela: o refetch
      // imediato pode bater no rate limit (429) e esconder a caixa com a
      // chave completa. Em vez disso, insere só os metadados da chave nova
      // no cache — o valor completo nunca vai para o cache.
      const novaChave: ApiKey = {
        id: criada.id,
        nome: criada.nome,
        keyPrefix: criada.keyPrefix,
        familiaId: criada.familiaId,
        papel: criada.papel,
        usuarioId: criada.usuarioId,
        usuarioNome: null,
        escopo: criada.escopo ?? escopo,
        ativo: true,
        expiraEmUtc: criada.expiraEmUtc,
        ultimoUsoEmUtc: null,
        criadoEmUtc: criada.criadoEmUtc
      };
      qc.setQueryData<ApiKey[]>(['api-keys'], (atual) => [...(atual ?? []), novaChave]);
      notify('success', 'Chave de API criada', 'Copie a chave agora: ela não será exibida novamente.');
    } catch (err) {
      notify('error', 'Não foi possível criar a chave', getApiErrorMessage(err));
    } finally {
      setCriando(false);
    }
  }

  async function ocultarChave() {
    setChaveCriada(null);
    // Com a caixa fechada, a lista pode ser atualizada com segurança.
    await qc.invalidateQueries({ queryKey: ['api-keys'] });
  }

  async function copiarChave() {
    if (!chaveCriada) return;
    try {
      await navigator.clipboard.writeText(chaveCriada.key);
      setCopiado(true);
      notify('success', 'Chave copiada');
    } catch {
      notify('error', 'Não foi possível copiar a chave', 'Copie manualmente o valor exibido.');
    }
  }

  async function confirmarRevogar(id: string) {
    if (revogandoId) return;
    setRevogandoId(id);
    try {
      await apiKeysApi.revogar(id);
      setRevogarId(null);
      await qc.invalidateQueries({ queryKey: ['api-keys'] });
      notify('success', 'Chave revogada');
    } catch (err) {
      notify('error', 'Não foi possível revogar a chave', getApiErrorMessage(err));
    } finally {
      setRevogandoId(null);
    }
  }

  if (isLoading) {
    return <PageState state="loading" title="Carregando chaves de API..." />;
  }

  // Com uma chave recém-criada na tela, o erro da lista nunca substitui a
  // página inteira: a caixa com a chave completa ficaria inacessível e a
  // chave seria perdida. Nesse caso o erro aparece inline, na seção da lista.
  if (isError && !chaveCriada) {
    return (
      <PageState
        state="error"
        title="Falha ao carregar chaves de API"
        subtitle={getApiErrorMessage(error)}
        actionLabel="Tentar novamente"
        onAction={() => void refetch()}
      />
    );
  }

  const lista: ApiKey[] = chaves ?? [];
  const validadeDescricao = expiracao ? `expira em ${formatarData(expiracao)}` : 'expira em 90 dias';
  const limites = limitesExpiracao();

  return (
    <div className="space-y-6">
      <div>
        <p className="max-w-2xl text-sm text-on-surface-variant">
          Chaves de API permitem que agentes e automações operem o sistema em nome do seu espaço.
          Somente administradores do espaço podem criar, listar e revogar chaves. Uma chave usada fora do
          seu escopo recebe a resposta 403 (sem permissão).
        </p>
      </div>

      {chaveCriada ? (
        <div
          className="rounded-2xl border border-warning/40 bg-warning/10 p-6"
          role="alert"
          data-testid="chave-criada"
        >
          <h2 className="font-semibold text-on-surface">Chave criada — copie agora</h2>
          <p className="mt-1 text-sm text-on-surface-variant">
            Essa é a única vez que a chave completa será exibida. Guarde-a em local seguro;
            depois só o prefixo fica visível e não há como recuperá-la.
          </p>
          <code className="mt-4 block break-all rounded-lg bg-surface px-3 py-2 text-sm text-on-surface">
            {chaveCriada.key}
          </code>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="button" onClick={() => void copiarChave()}>
              {copiado ? 'Copiado!' : 'Copiar chave'}
            </Button>
            <Button type="button" variant="secondary" onClick={() => void ocultarChave()}>
              Ocultar chave
            </Button>
          </div>
        </div>
      ) : null}

      <div className="rounded-2xl border border-outline/10 bg-surface-container-low p-6">
        <h2 className="font-semibold text-on-surface">Criar chave</h2>
        <form
          noValidate
          className="mt-4 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!nome.trim()) return;
            if (expiracao && (expiracao < limites.min || expiracao > limites.max)) {
              setErroExpiracao(`Escolha uma data entre ${formatDateBR(limites.min)} e ${formatDateBR(limites.max)}.`);
              setConfirmarCriacao(false);
              return;
            }
            setErroExpiracao(null);
            setConfirmarCriacao(true);
          }}
        >
          <div>
            <label htmlFor="api-key-nome" className="mb-1 block text-sm font-medium text-on-surface">
              Nome
            </label>
            <input
              id="api-key-nome"
              type="text"
              value={nome}
              maxLength={100}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex.: Muse"
              className="w-full rounded-lg border border-outline/30 bg-surface-container px-3 py-2 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/50"
            />
          </div>
          <div>
            <label htmlFor="api-key-expiracao" className="mb-1 block text-sm font-medium text-on-surface">
              Expiração (opcional)
            </label>
            <DateInput
              id="api-key-expiracao"
              value={expiracao}
              min={limites.min}
              max={limites.max}
              onChange={(valor) => { setExpiracao(valor); setErroExpiracao(null); }}
            />
            <p id="api-key-expiracao-ajuda" className="mt-1 text-xs text-on-surface-variant">
              {expiracao ? `A chave ${validadeDescricao}.` : `Se não informar, a chave ${validadeDescricao}.`} A validade é de no máximo 1 ano.
            </p>
            {erroExpiracao ? (
              <p role="alert" className="mt-1 text-xs text-error">{erroExpiracao}</p>
            ) : null}
          </div>
          <fieldset>
            <legend className="mb-1 block text-sm font-medium text-on-surface">O que a chave pode fazer</legend>
            <div className="grid gap-2 md:grid-cols-3">
              {ESCOPOS.map((opcao) => (
                <label
                  key={opcao.value}
                  className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm transition-colors ${
                    escopo === opcao.value ? 'border-primary bg-primary/10' : 'border-outline/20 bg-surface-container hover:border-outline/40'
                  }`}
                >
                  <input
                    type="radio"
                    name="api-key-escopo"
                    value={opcao.value}
                    checked={escopo === opcao.value}
                    onChange={() => setEscopo(opcao.value)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                  />
                  <span>
                    <span className="block font-semibold text-on-surface">{opcao.label}</span>
                    <span className="block text-xs text-on-surface-variant">{opcao.descricao}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <Button type="submit" disabled={!nome.trim()}>
            Criar chave
          </Button>
        </form>

        {confirmarCriacao ? (
          <div className="mt-4 rounded-xl border border-outline/20 bg-surface-container p-4" data-testid="confirmar-criacao">
            <p className="text-sm text-on-surface">
              Criar a chave <strong>{nome.trim()}</strong>, com escopo de{' '}
              <strong>{rotuloEscopo(escopo).toLowerCase()}</strong>, que {validadeDescricao}?
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button type="button" loading={criando} onClick={() => void confirmarCriarChave()}>
                Confirmar criação
              </Button>
              <Button type="button" variant="ghost" onClick={() => setConfirmarCriacao(false)}>
                Cancelar
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      <div className="rounded-2xl border border-outline/10 bg-surface-container-low p-6">
        <h2 className="font-semibold text-on-surface">Chaves existentes</h2>
        {isError ? (
          <div
            className="mt-4 rounded-xl border border-error/40 bg-error/10 p-4"
            role="alert"
            data-testid="erro-lista-chaves"
          >
            <p className="text-sm font-medium text-on-surface">
              Não foi possível carregar as chaves existentes
            </p>
            <p className="mt-1 text-sm text-on-surface-variant">{getApiErrorMessage(error)}</p>
            <div className="mt-3">
              <Button type="button" variant="secondary" size="sm" onClick={() => void refetch()}>
                Tentar novamente
              </Button>
            </div>
          </div>
        ) : lista.length === 0 ? (
          <PageState
            state="empty"
            title="Nenhuma chave criada ainda"
            subtitle="Crie a primeira chave acima para permitir acesso programático ao seu espaço."
          />
        ) : (
          <ul className="mt-4 space-y-3">
            {lista.map((chave) => (
              <li
                key={chave.id}
                className="rounded-xl border border-outline/10 bg-surface-container p-4 max-lg:rounded-2xl max-lg:px-3 max-lg:py-2.5"
                data-testid={`api-key-${chave.id}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3 max-lg:flex-nowrap max-lg:gap-2">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-medium text-on-surface max-lg:flex-nowrap max-lg:text-sm max-lg:font-bold [&>span]:max-lg:shrink-0">
                      {chave.nome}
                      <span
                        data-testid={`api-key-escopo-${chave.id}`}
                        className={`rounded px-2 py-0.5 text-xs font-medium ${
                          (chave.escopo ?? 'Legado') === 'Legado' ? 'bg-warning/15 text-warning' : 'bg-on-surface/10 text-on-surface-variant'
                        }`}
                      >
                        {rotuloEscopo(chave.escopo)}
                      </span>
                    </p>
                    <p className="text-xs text-on-surface-variant max-lg:text-[11px]">
                      Prefixo: <code>{chave.keyPrefix}</code> · Papel: {chave.papel} · Criada em{' '}
                      {formatarData(chave.criadoEmUtc)}
                    </p>
                    <p className="text-xs text-on-surface-variant max-lg:text-[11px]">
                      Expira em: {chave.expiraEmUtc ? formatarData(chave.expiraEmUtc) : 'Sem expiração'} · Último
                      uso: {formatarData(chave.ultimoUsoEmUtc)}
                    </p>
                    {(chave.escopo ?? 'Legado') === 'Legado' && chave.ativo ? (
                      <p className="mt-1 text-xs text-on-surface-variant">
                        Chave antiga, criada antes dos escopos: funciona como antes, com acesso de escrita. Para limitar o
                        acesso, crie uma chave nova com o escopo certo e revogue esta.
                      </p>
                    ) : null}
                  </div>
                  <span
                    className={`rounded px-2 py-0.5 text-xs font-medium ${
                      chave.ativo ? 'bg-primary/10 text-primary' : 'bg-surface-variant text-on-surface-variant'
                    }`}
                  >
                    {chave.ativo ? 'Ativa' : 'Revogada'}
                  </span>
                </div>
                {chave.ativo ? (
                  <div className="mt-3 max-lg:mt-2 max-lg:flex max-lg:justify-end max-lg:border-t max-lg:border-on-surface/5 max-lg:pt-1.5">
                    {revogarId === chave.id ? (
                      <div className="flex flex-wrap items-center gap-2" data-testid="confirmar-revogacao">
                        <span className="text-sm text-on-surface">Revogar esta chave? Ela para de funcionar imediatamente.</span>
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          loading={revogandoId === chave.id}
                          onClick={() => void confirmarRevogar(chave.id)}
                        >
                          Confirmar revogação
                        </Button>
                        <Button type="button" variant="ghost" size="sm" onClick={() => setRevogarId(null)}>
                          Cancelar
                        </Button>
                      </div>
                    ) : (
                      <Button type="button" variant="danger" size="sm" onClick={() => setRevogarId(chave.id)}>
                        Revogar
                      </Button>
                    )}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
