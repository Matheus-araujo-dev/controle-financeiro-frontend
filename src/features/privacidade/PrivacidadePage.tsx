import { useEffect, useId, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';
import { privacidadeApi } from '../../services/http/privacidade-api';
import { getApiErrorMessage } from '../../services/http/api-error';
import {
  descartarReautenticacao,
  iniciarReautenticacao,
  obterReautenticacao,
  type AcaoReautenticada,
  type ReautenticacaoConcluida
} from '../../services/auth/google-reauth';
import { obterMinhaFamilia } from '../familia/familia-api';
import { limparDadosLocaisDoApp } from '../../shared/local-data-cleanup';
import { pluralize } from '../../shared/format';
import { markLogoutPendente, useAuthMode, useAuthStore, useCurrentUser, useWorkspaceAtual } from '../../store/auth-store';
import { notify } from '../../store/notification-store';
import { usePapelAtual } from '../../security/papel';
import type { ExclusaoDadosResultado } from '../../types/privacidade';

type Dialogo =
  | { acao: AcaoReautenticada; etapa: 'digitar' }
  | { acao: AcaoReautenticada; etapa: 'final'; idToken: string; confirmacao: string };

const TITULO: Record<AcaoReautenticada, string> = {
  'excluir-conta': 'Excluir minha conta',
  'excluir-familia': 'Excluir o espaço'
};

function Secao({ titulo, icone, children, tom = 'neutro' }: { titulo: string; icone: string; children: ReactNode; tom?: 'neutro' | 'perigo' }) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={`rounded-2xl border p-5 ${tom === 'perigo' ? 'border-error/30 bg-error/5' : 'border-on-surface/10 bg-surface-container-low'}`}
    >
      <h2 id={id} className={`flex items-center gap-2 text-base font-bold ${tom === 'perigo' ? 'text-error' : 'text-on-surface'}`}>
        <span aria-hidden="true" className="material-symbols-outlined text-xl">{icone}</span>
        {titulo}
      </h2>
      <div className="mt-3 space-y-3 text-sm text-on-surface-variant">{children}</div>
    </section>
  );
}

function Aviso({ children, tom = 'erro' }: { children: ReactNode; tom?: 'erro' | 'alerta' }) {
  return (
    <div
      role="alert"
      className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm text-on-surface ${tom === 'erro' ? 'border-error/30 bg-error/10' : 'border-warning/30 bg-warning/10'}`}
    >
      <span aria-hidden="true" className={`material-symbols-outlined mt-0.5 text-lg ${tom === 'erro' ? 'text-error' : 'text-warning'}`}>
        {tom === 'erro' ? 'error' : 'warning'}
      </span>
      <div className="min-w-0 flex-1 space-y-1">{children}</div>
    </div>
  );
}

function confirmacaoConfere(acao: AcaoReautenticada, digitado: string, esperado: string | undefined) {
  const valor = digitado.trim();
  if (!valor) return false;
  // Sem o valor esperado no cliente (sessão antiga sem e-mail), quem confere é o servidor.
  if (!esperado) return true;
  return acao === 'excluir-conta' ? valor.toLowerCase() === esperado.trim().toLowerCase() : valor === esperado.trim();
}

/**
 * "Privacidade e dados" (LGPD): exportar os dados pessoais e os do espaço, excluir a conta e
 * excluir o espaço. As exclusões pedem a confirmação digitada e, com login pelo Google, uma
 * reautenticação feita na hora; são imediatas e não têm como desfazer.
 */
export function PrivacidadePage() {
  const navigate = useNavigate();
  const mode = useAuthMode();
  const currentUser = useCurrentUser();
  const workspace = useWorkspaceAtual();
  const papel = usePapelAtual();
  const googleClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? '';
  const exigeGoogle = mode === 'google';

  const { data: familia } = useQuery({ queryKey: ['familia', 'current'], queryFn: obterMinhaFamilia, staleTime: 60_000 });
  const isAdmin = (familia?.meuPapel ?? papel) === 'Administrador';
  const nomeEspaco = familia?.nome ?? workspace?.nome ?? '';
  const email = currentUser?.email ?? '';
  const administradores = familia?.membros.filter((membro) => membro.papel === 'Administrador') ?? [];
  const unicoAdminComOutros = Boolean(familia) && isAdmin && administradores.length === 1 && (familia?.membros.length ?? 0) > 1;

  // Volta do Google: o id_token chega em memória; a exclusão só acontece depois da confirmação final.
  const [retorno] = useState<ReautenticacaoConcluida | null>(() => obterReautenticacao());
  useEffect(() => descartarReautenticacao(), []);
  const retornoDeOutraSessao = retorno !== null
    && (retorno.userId !== currentUser?.userId || (retorno.acao === 'excluir-familia' && Boolean(workspace?.id) && retorno.workspaceId !== workspace?.id));
  const retornoComOutraConta = retorno !== null && !retornoDeOutraSessao
    && Boolean(retorno.email) && Boolean(email) && retorno.email!.toLowerCase() !== email.toLowerCase();
  const retornoValido = retorno !== null && !retornoDeOutraSessao && !retornoComOutraConta;

  const [dialogo, setDialogo] = useState<Dialogo | null>(() =>
    retornoValido ? { acao: retorno.acao, etapa: 'final', idToken: retorno.idToken, confirmacao: retorno.confirmacao } : null
  );
  const [digitado, setDigitado] = useState('');
  const [erroDialogo, setErroDialogo] = useState<string | null>(null);
  const [bloqueioAdmin, setBloqueioAdmin] = useState<string | null>(null);
  const [avisoRetorno, setAvisoRetorno] = useState<string | null>(() =>
    retornoComOutraConta
      ? `Você confirmou com a conta ${retorno!.email}, mas está usando o app como ${email}. Repita a exclusão e escolha a mesma conta no Google.`
      : null
  );
  const [encerrando, setEncerrando] = useState(false);

  const exportarMeus = useMutation({
    mutationFn: privacidadeApi.exportarMeusDados,
    onSuccess: (nome) => notify('success', 'Seus dados foram baixados', nome)
  });
  const exportarFamilia = useMutation({
    mutationFn: privacidadeApi.exportarDadosDaFamilia,
    onSuccess: (nome) => notify('success', 'Dados do espaço baixados', nome)
  });

  async function encerrarAposExclusao(acao: AcaoReautenticada, resultado: ExclusaoDadosResultado) {
    setEncerrando(true);
    await limparDadosLocaisDoApp();
    // O servidor já encerrou a sessão; a marca impede qualquer renovação silenciosa até o próximo login.
    markLogoutPendente();
    useAuthStore.getState().clearSession();
    const pendente = resultado.familiasComExpurgoPendente > 0
      ? ' A limpeza de parte dos dados termina em até um dia; o acesso já foi encerrado.'
      : '';
    notify(
      'success',
      acao === 'excluir-conta' ? 'Conta excluída' : 'Espaço excluído',
      acao === 'excluir-conta'
        ? `Seus dados pessoais foram removidos deste serviço.${pendente}`
        : `O espaço e os dados dele foram apagados. Entre de novo para escolher ou criar outro espaço.${pendente}`
    );
    navigate('/login', { replace: true });
  }

  const excluir = useMutation({
    mutationFn: (args: { acao: AcaoReautenticada; confirmacao: string; idToken?: string }) => {
      const payload = { confirmacao: args.confirmacao, ...(args.idToken ? { idToken: args.idToken } : {}) };
      return args.acao === 'excluir-conta' ? privacidadeApi.excluirConta(payload) : privacidadeApi.excluirFamilia(payload);
    },
    onSuccess: (resultado, args) => void encerrarAposExclusao(args.acao, resultado),
    onError: (error, args) => {
      const mensagem = getApiErrorMessage(error);
      if (axios.isAxiosError(error) && error.response?.status === 422 && args.acao === 'excluir-conta') {
        // Único administrador de um espaço com outros membros: nada foi alterado.
        setBloqueioAdmin(mensagem);
        setDialogo(null);
        return;
      }
      setErroDialogo(mensagem);
    }
  });

  function abrir(acao: AcaoReautenticada) {
    setDigitado('');
    setErroDialogo(null);
    setAvisoRetorno(null);
    excluir.reset();
    setDialogo({ acao, etapa: 'digitar' });
  }

  function fechar() {
    if (excluir.isPending || encerrando) return;
    setDialogo(null);
    setErroDialogo(null);
  }

  function confirmarDigitacao() {
    if (!dialogo || dialogo.etapa !== 'digitar') return;
    const confirmacao = digitado.trim();
    if (!exigeGoogle) {
      // Autenticação de desenvolvimento: o servidor não pede reautenticação.
      excluir.mutate({ acao: dialogo.acao, confirmacao });
      return;
    }
    if (!googleClientId || !currentUser) {
      setErroDialogo('O login pelo Google não está configurado neste ambiente; não é possível confirmar a identidade.');
      return;
    }
    iniciarReautenticacao(
      { acao: dialogo.acao, confirmacao, userId: currentUser.userId, workspaceId: workspace?.id ?? null },
      googleClientId,
      email || undefined
    );
  }

  const acaoAtual = dialogo?.acao;
  const esperado = acaoAtual === 'excluir-conta' ? email || undefined : nomeEspaco || undefined;
  const confere = acaoAtual ? confirmacaoConfere(acaoAtual, digitado, esperado) : false;
  const campoId = useId();
  const ocupado = excluir.isPending || encerrando;

  const consequencias = acaoAtual === 'excluir-conta' ? (
    <ul className="list-disc space-y-1 pl-5">
      <li>Seu nome, e-mail, foto e vínculo com o Google são removidos; suas sessões são encerradas agora.</li>
      <li>Suas conversas com o assistente, alertas, notificações e vínculo de WhatsApp são apagados.</li>
      <li>Espaços em que você é a única pessoa são apagados por inteiro, com todos os lançamentos.</li>
      <li>Espaços com outras pessoas continuam existindo, com os dados financeiros que pertencem a eles.</li>
    </ul>
  ) : (
    <ul className="list-disc space-y-1 pl-5">
      <li>Todos os lançamentos, contas, cartões, faturas, anexos, recorrências, planos e cadastros deste espaço são apagados.</li>
      <li>Todas as pessoas perdem o acesso a este espaço agora; as contas de usuário delas continuam existindo.</li>
      <li>Convites pendentes e chaves de API do espaço deixam de valer.</li>
    </ul>
  );

  return (
    <div className="mx-auto max-w-4xl space-y-5" data-testid="privacidade-page">
      <p className="text-sm text-on-surface-variant">
        Aqui você exerce os direitos sobre os seus dados previstos na LGPD: levar uma cópia do que o serviço guarda e pedir a
        exclusão. As exclusões valem na hora e <strong className="font-semibold text-on-surface">não podem ser desfeitas</strong>.
      </p>

      {avisoRetorno ? <Aviso>{avisoRetorno}</Aviso> : null}
      {retornoDeOutraSessao ? (
        <Aviso>A confirmação pelo Google era de outra sessão e foi descartada. Repita a exclusão, se ainda quiser fazê-la.</Aviso>
      ) : null}
      {bloqueioAdmin ? (
        <Aviso>
          <p className="font-semibold">A conta não foi excluída.</p>
          <p>{bloqueioAdmin}</p>
          <p>
            Você é a única pessoa que administra um espaço que tem outros membros. Antes de excluir a conta, torne outra
            pessoa administradora ou exclua o espaço.
          </p>
          <p>
            <Link to="/familia" className="font-semibold text-primary underline-offset-2 hover:underline">Abrir Espaços para passar a administração</Link>
          </p>
        </Aviso>
      ) : null}

      <Secao titulo="Exportar meus dados" icone="download">
        <p>
          Um arquivo JSON com o que é seu: perfil, espaços de que participa, sessões (sem os tokens), preferências de
          notificação, aparelhos com push, vínculo de WhatsApp, conversas com o assistente, convites e alertas recebidos.
        </p>
        {exportarMeus.error ? <Aviso>{getApiErrorMessage(exportarMeus.error)}</Aviso> : null}
        <Button
          loading={exportarMeus.isPending}
          onClick={() => exportarMeus.mutate()}
          icon={<span aria-hidden="true" className="material-symbols-outlined text-lg">download</span>}
          className="max-sm:w-full"
        >
          Baixar meus dados (JSON)
        </Button>
      </Secao>

      <Secao titulo="Exportar os dados do espaço" icone="database">
        <p>
          Um arquivo ZIP com tudo o que pertence ao espaço{nomeEspaco ? <> <strong className="font-semibold text-on-surface">{nomeEspaco}</strong></> : null}:
          contas a pagar e a receber, movimentações, cartões, faturas, cadastros, recorrências, planos, membros e os anexos
          (até 200 MB). Os dados pessoais de cada membro ficam de fora; cada um exporta os seus.
        </p>
        {isAdmin ? (
          <>
            {exportarFamilia.error ? <Aviso>{getApiErrorMessage(exportarFamilia.error)}</Aviso> : null}
            <Button
              loading={exportarFamilia.isPending}
              onClick={() => exportarFamilia.mutate()}
              icon={<span aria-hidden="true" className="material-symbols-outlined text-lg">download</span>}
              className="max-sm:w-full"
            >
              Baixar dados do espaço (ZIP)
            </Button>
            {exportarFamilia.isPending ? <p role="status" className="text-xs">Montando o arquivo. Com muitos anexos isso pode levar alguns minutos.</p> : null}
          </>
        ) : (
          <p className="flex items-start gap-2 rounded-xl border border-on-surface/10 bg-surface-container px-4 py-3">
            <span aria-hidden="true" className="material-symbols-outlined mt-0.5 text-base">lock</span>
            <span>Só quem administra o espaço pode exportar os dados dele.</span>
          </p>
        )}
      </Secao>

      <Secao titulo="O que acontece em uma exclusão" icone="policy">
        <dl className="grid gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-on-surface/10 bg-surface-container p-4">
            <dt className="text-sm font-bold text-on-surface">É apagado</dt>
            <dd className="mt-1 text-xs leading-5">
              Sessões, participações em espaços, conversas com o assistente, alertas, push, WhatsApp e convites. Na exclusão
              de um espaço, todos os dados financeiros e arquivos dele.
            </dd>
          </div>
          <div className="rounded-xl border border-on-surface/10 bg-surface-container p-4">
            <dt className="text-sm font-bold text-on-surface">É anonimizado</dt>
            <dd className="mt-1 text-xs leading-5">
              O registro da conta fica sem nome, e-mail, foto e identificador do Google, para não quebrar referências em
              espaços que continuam. Na trilha de auditoria, o autor e o conteúdo são removidos.
            </dd>
          </div>
          <div className="rounded-xl border border-on-surface/10 bg-surface-container p-4">
            <dt className="text-sm font-bold text-on-surface">É mantido</dt>
            <dd className="mt-1 text-xs leading-5">
              Dados financeiros de espaços com outros membros (pertencem ao espaço), o registro do próprio pedido de
              exclusão e a auditoria sem autor por 1 ano, e cópias de segurança até o fim do ciclo do provedor.
            </dd>
          </div>
        </dl>
      </Secao>

      <Secao titulo="Excluir" icone="delete" tom="perigo">
        <p className="text-on-surface">
          Não há período de espera nem como desfazer. Baixe uma cópia dos dados antes, se quiser guardá-los.
        </p>
        {unicoAdminComOutros ? (
          <Aviso tom="alerta">
            <p>
              Você é a única pessoa que administra <strong className="font-semibold">{nomeEspaco}</strong>, que tem outros membros.
              Para excluir a sua conta, antes{' '}
              <Link to="/familia" className="font-semibold text-primary underline-offset-2 hover:underline">torne outra pessoa administradora</Link>{' '}
              ou exclua o espaço.
            </p>
          </Aviso>
        ) : null}
        <div className="grid gap-3 md:grid-cols-2">
          <div className="flex flex-col gap-3 rounded-xl border border-error/20 bg-surface-container-low p-4">
            <div>
              <h3 className="text-sm font-bold text-on-surface">Minha conta</h3>
              <p className="mt-1 text-xs leading-5">
                Remove seus dados pessoais e encerra seu acesso. Espaços só seus são apagados; os compartilhados continuam
                para as outras pessoas.
              </p>
            </div>
            <Button variant="danger" className="mt-auto max-sm:w-full" onClick={() => abrir('excluir-conta')}>
              Excluir minha conta
            </Button>
          </div>
          <div className="flex flex-col gap-3 rounded-xl border border-error/20 bg-surface-container-low p-4">
            <div>
              <h3 className="text-sm font-bold text-on-surface">Espaço{nomeEspaco ? ` ${nomeEspaco}` : ' ativo'}</h3>
              <p className="mt-1 text-xs leading-5">
                Apaga o espaço e todos os dados financeiros dele, para todos os membros. As contas das pessoas continuam.
              </p>
            </div>
            {isAdmin ? (
              <Button variant="danger" className="mt-auto max-sm:w-full" onClick={() => abrir('excluir-familia')}>
                Excluir o espaço
              </Button>
            ) : (
              <p className="mt-auto flex items-start gap-2 text-xs">
                <span aria-hidden="true" className="material-symbols-outlined text-base">lock</span>
                <span>Só quem administra o espaço pode excluí-lo.</span>
              </p>
            )}
          </div>
        </div>
      </Secao>

      <ConfirmDialog
        open={dialogo?.etapa === 'digitar'}
        title={acaoAtual ? TITULO[acaoAtual] : ''}
        eyebrow="Ação irreversível"
        icon="warning"
        confirmVariant="danger"
        confirmLabel={exigeGoogle ? 'Continuar com o Google' : 'Excluir definitivamente'}
        confirmDisabled={!confere}
        loading={ocupado}
        onClose={fechar}
        onConfirm={confirmarDigitacao}
        body={
          <div className="space-y-3">
            <p className="font-semibold text-error">Isto não pode ser desfeito.</p>
            {consequencias}
          </div>
        }
      >
        <div className="space-y-2">
          <label htmlFor={campoId} className="block text-sm font-semibold text-on-surface">
            {acaoAtual === 'excluir-conta'
              ? <>Para confirmar, digite o e-mail da sua conta{email ? <>: <span className="break-all font-mono text-xs">{email}</span></> : null}</>
              : <>Para confirmar, digite o nome do espaço exatamente como está: <span className="break-all font-mono text-xs">{nomeEspaco}</span></>}
          </label>
          <input
            id={campoId}
            type={acaoAtual === 'excluir-conta' ? 'email' : 'text'}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={digitado}
            disabled={ocupado}
            onChange={(event) => { setDigitado(event.target.value); setErroDialogo(null); }}
            className="h-12 w-full rounded-xl border border-on-surface/15 bg-surface px-3 text-base text-on-surface outline-none focus:ring-2 focus:ring-error/40"
          />
          {exigeGoogle ? (
            <p className="text-xs text-on-surface-variant">
              Em seguida o Google vai pedir que você escolha a sua conta de novo, para garantir que é você. Ao voltar, falta
              só a confirmação final.
            </p>
          ) : null}
          {erroDialogo ? <p role="alert" className="text-sm font-semibold text-error">{erroDialogo}</p> : null}
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={dialogo?.etapa === 'final'}
        title={acaoAtual === 'excluir-conta' ? 'Excluir a conta agora?' : `Excluir o espaço ${nomeEspaco} agora?`}
        eyebrow="Identidade confirmada"
        icon="warning"
        confirmVariant="danger"
        confirmLabel="Excluir definitivamente"
        cancelLabel="Desistir"
        loading={ocupado}
        onClose={fechar}
        onConfirm={() => {
          if (dialogo?.etapa !== 'final') return;
          setErroDialogo(null);
          excluir.mutate({ acao: dialogo.acao, confirmacao: dialogo.confirmacao, idToken: dialogo.idToken });
        }}
        body={
          <div className="space-y-3">
            <p>O Google confirmou a sua identidade. Este é o último passo: depois dele não há como voltar atrás.</p>
            {consequencias}
            {erroDialogo ? (
              <div role="alert" className="space-y-1 rounded-xl border border-error/30 bg-error/10 px-4 py-3 text-sm text-on-surface">
                <p className="font-semibold text-error">{erroDialogo}</p>
                <p>Se a confirmação pelo Google expirou, feche esta janela e comece a exclusão de novo.</p>
              </div>
            ) : null}
          </div>
        }
      />
    </div>
  );
}

export default PrivacidadePage;
