import { useState, useEffect, useId, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/ui/Button';
import { PageState } from '../../components/states/PageState';
import { alertasApi } from '../../services/http/alertas-api';
import { notify } from '../../store/notification-store';
import { getApiErrorMessage, getApiFieldErrors } from '../../services/http/api-error';
import type { PreferenciaTipoAlerta, RecorrenciaAviso } from '../../types/alertas';
import { ALERTAS_ATIVOS_QUERY_KEY } from './alertas-ativos';
import {
  ANTECEDENCIAS_SUGERIDAS, FUSOS, HORARIO_PATTERN, MAXIMO_ANTECEDENCIA, MAXIMO_HORARIOS,
  paraForm, rotuloAntecedencia, validarAlertas, type Erros, type FormAlertas
} from './alertas-form';

// ── Push subscription helpers ─────────────────────────────────────────────────

function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const bytes = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) bytes[i] = rawData.charCodeAt(i);
  return bytes.buffer as ArrayBuffer;
}

async function subscribeToPush(vapidPublicKey: string): Promise<PushSubscription | null> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return null;
  const reg = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  const existing = await reg.pushManager.getSubscription();
  if (existing) return existing;
  return reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(vapidPublicKey)
  });
}

function MensagensErro({ id, mensagens }: { id?: string; mensagens?: string[] }) {
  if (!mensagens?.length) return null;
  return (
    <p id={id} role="alert" className="mt-1 text-xs text-error">
      {mensagens.join(' ')}
    </p>
  );
}

// ── Toggle component ──────────────────────────────────────────────────────────

function Toggle({
  checked,
  onChange,
  disabled,
  label,
  description
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  label: string;
  description?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 py-2">
      <div className="relative mt-0.5 shrink-0">
        <input
          type="checkbox"
          role="switch"
          aria-checked={checked}
          checked={checked}
          onChange={e => onChange(e.target.checked)}
          disabled={disabled}
          className="sr-only"
        />
        <div
          className={`h-6 w-11 rounded-full transition-colors ${
            checked ? 'bg-primary' : 'bg-surface-variant'
          } ${disabled ? 'opacity-50' : ''}`}
        >
          <div
            className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow transition-transform ${
              checked ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </div>
      </div>
      <div>
        <p className="text-sm font-medium text-on-surface">{label}</p>
        {description && <p className="text-xs text-on-surface-variant">{description}</p>}
      </div>
    </label>
  );
}

// ── Section card ─────────────────────────────────────────────────────────────

function SectionCard({
  icon,
  title,
  children,
  badge
}: {
  icon: string;
  title: string;
  children: React.ReactNode;
  badge?: string;
}) {
  return (
    <div className="rounded-2xl border border-outline/10 bg-surface-container-low p-6">
      <div className="mb-4 flex items-center gap-3">
        <div className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10">
          <span className="material-symbols-outlined text-xl text-primary">{icon}</span>
        </div>
        <div>
          <h2 className="font-semibold text-on-surface">{title}</h2>
          {badge && (
            <span className="rounded bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
              {badge}
            </span>
          )}
        </div>
      </div>
      <div className="space-y-1">{children}</div>
    </div>
  );
}


// ── Horários de envio ────────────────────────────────────────────────────────

function HorariosEditor({
  horarios,
  onChange,
  erros
}: {
  horarios: string[];
  onChange: (h: string[]) => void;
  erros?: string[];
}) {
  const [novo, setNovo] = useState('');
  const [erroNovo, setErroNovo] = useState<string>();
  const inputId = useId();

  function adicionar() {
    const valor = novo.trim();
    if (!HORARIO_PATTERN.test(valor)) {
      setErroNovo('Informe o horário no formato HH:mm (ex.: 12:30).');
      return;
    }
    if (horarios.includes(valor)) {
      setErroNovo('Esse horário já está na lista.');
      return;
    }
    if (horarios.length >= MAXIMO_HORARIOS) {
      setErroNovo(`Informe no máximo ${MAXIMO_HORARIOS} horários.`);
      return;
    }
    setErroNovo(undefined);
    setNovo('');
    onChange([...horarios, valor].sort());
  }

  return (
    <div>
      <ul aria-label="Horários de envio" className="m-0 flex list-none flex-wrap gap-2 p-0">
        {horarios.map(h => (
          <li key={h} className="flex items-center gap-1 rounded-full bg-primary/10 py-1 pl-3 pr-1 text-sm font-medium text-primary">
            {h}
            <button
              type="button"
              aria-label={`Remover horário ${h}`}
              onClick={() => onChange(horarios.filter(x => x !== h))}
              className="grid h-7 w-7 place-items-center rounded-full hover:bg-primary/15"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">close</span>
            </button>
          </li>
        ))}
        {horarios.length === 0 && <li className="text-sm text-on-surface-variant">Nenhum horário.</li>}
      </ul>
      <div className="mt-3 flex items-center gap-2">
        <label htmlFor={inputId} className="text-sm text-on-surface-variant">Novo horário</label>
        <input
          id={inputId}
          type="time"
          value={novo}
          onChange={e => { setNovo(e.target.value); setErroNovo(undefined); }}
          className="rounded-lg border border-outline/30 bg-surface-container px-3 py-1.5 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/50"
        />
        <Button type="button" variant="secondary" onClick={adicionar}>Adicionar</Button>
      </div>
      <MensagensErro mensagens={erroNovo ? [erroNovo] : undefined} />
      <MensagensErro mensagens={erros} />
    </div>
  );
}

// ── Linha de um tipo de alerta ───────────────────────────────────────────────

function TipoAlertaLinha({
  tipo,
  onChange,
  erros,
  pushDisponivel
}: {
  tipo: PreferenciaTipoAlerta;
  onChange: (t: PreferenciaTipoAlerta) => void;
  erros: string[];
  pushDisponivel: boolean;
}) {
  const [outro, setOutro] = useState('');
  const [erroOutro, setErroOutro] = useState<string>();
  const outroId = useId();
  const sugeridas = Array.from(new Set([...ANTECEDENCIAS_SUGERIDAS, ...tipo.antecedenciasDias])).sort((a, b) => a - b);

  function alternarDia(dia: number) {
    const atual = tipo.antecedenciasDias;
    const proximo = atual.includes(dia) ? atual.filter(d => d !== dia) : [...atual, dia].sort((a, b) => a - b);
    onChange({ ...tipo, antecedenciasDias: proximo });
  }

  function adicionarOutro() {
    const dias = Number(outro);
    if (!/^\d{1,2}$/.test(outro) || dias > MAXIMO_ANTECEDENCIA) {
      setErroOutro(`Informe um número de dias entre 0 e ${MAXIMO_ANTECEDENCIA}.`);
      return;
    }
    setErroOutro(undefined);
    setOutro('');
    if (!tipo.antecedenciasDias.includes(dias)) alternarDia(dias);
  }

  const canal = (campo: 'push' | 'email' | 'tela', rotulo: string) => (
    <label className="flex items-center gap-2 text-sm text-on-surface">
      <input
        type="checkbox"
        checked={tipo[campo]}
        disabled={!tipo.ativo}
        onChange={e => onChange({ ...tipo, [campo]: e.target.checked })}
        aria-label={`${tipo.nome}: ${rotulo}`}
        className="h-4 w-4 accent-[var(--color-primary)]"
      />
      {rotulo}
    </label>
  );

  return (
    <li className="border-t border-outline/10 py-3 first:border-t-0">
      <Toggle
        checked={tipo.ativo}
        onChange={ativo => onChange({ ...tipo, ativo })}
        label={tipo.nome}
        description={tipo.descricao}
      />
      {tipo.ativo && (
        <div className="space-y-3 pl-14">
          <fieldset className="flex flex-wrap gap-x-5 gap-y-2">
            <legend className="sr-only">Canais de {tipo.nome}</legend>
            {canal('push', 'Push')}
            {canal('email', 'E-mail')}
            {canal('tela', 'Tela inicial')}
          </fieldset>
          {tipo.push && !pushDisponivel && (
            <p className="text-xs text-on-surface-variant">Ative o push neste navegador (abaixo) para receber as notificações aqui.</p>
          )}
          {tipo.usaAntecedencia && (
            <div>
              <p className="mb-1 text-xs font-medium text-on-surface-variant">Avisar com antecedência</p>
              <div role="group" aria-label={`Antecedência de ${tipo.nome}`} className="flex flex-wrap gap-2">
                {sugeridas.map(dia => {
                  const marcado = tipo.antecedenciasDias.includes(dia);
                  return (
                    <button
                      key={dia}
                      type="button"
                      aria-pressed={marcado}
                      onClick={() => alternarDia(dia)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium ${
                        marcado ? 'border-primary bg-primary text-on-primary' : 'border-outline/30 text-on-surface-variant hover:bg-surface-variant/40'
                      }`}
                    >
                      {rotuloAntecedencia(dia)}
                    </button>
                  );
                })}
              </div>
              <div className="mt-2 flex items-center gap-2">
                <label htmlFor={outroId} className="text-xs text-on-surface-variant">Outro (dias)</label>
                <input
                  id={outroId}
                  type="text"
                  inputMode="numeric"
                  value={outro}
                  onChange={e => { setOutro(e.target.value.replace(/\D/g, '').slice(0, 2)); setErroOutro(undefined); }}
                  className="w-16 rounded-lg border border-outline/30 bg-surface-container px-2 py-1 text-center text-sm text-on-surface"
                />
                <Button type="button" variant="secondary" onClick={adicionarOutro}>Incluir</Button>
              </div>
              <MensagensErro mensagens={erroOutro ? [erroOutro] : undefined} />
            </div>
          )}
        </div>
      )}
      <MensagensErro mensagens={erros.length ? erros : undefined} />
    </li>
  );
}

// ── Recorrências importantes ─────────────────────────────────────────────────

function RecorrenciasImportantes() {
  const qc = useQueryClient();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['alertas-recorrencias'],
    queryFn: alertasApi.recorrencias.listar
  });
  const mutation = useMutation({
    mutationFn: ({ id, avisar }: { id: string; avisar: boolean }) => alertasApi.recorrencias.definirAviso(id, avisar),
    onSuccess: (_, { id, avisar }) => {
      qc.setQueryData<RecorrenciaAviso[]>(['alertas-recorrencias'], atual =>
        (atual ?? []).map(r => (r.id === id ? { ...r, avisar } : r)));
      void qc.invalidateQueries({ queryKey: ALERTAS_ATIVOS_QUERY_KEY });
    }
  });

  if (isLoading) return <p className="text-sm text-on-surface-variant">Carregando recorrências…</p>;
  if (isError) {
    return (
      <div role="alert" className="text-sm text-error">
        Não foi possível carregar as recorrências: {getApiErrorMessage(error)}{' '}
        <button type="button" className="underline" onClick={() => void refetch()}>Tentar novamente</button>
      </div>
    );
  }
  if (!data || data.length === 0) {
    return <p className="text-sm text-on-surface-variant">Nenhuma recorrência cadastrada.</p>;
  }
  return (
    <>
      {mutation.isError && (
        <p role="alert" className="text-xs text-error">Não foi possível salvar: {getApiErrorMessage(mutation.error)}</p>
      )}
      <ul className="m-0 list-none p-0">
        {data.map(r => (
          <li key={r.id}>
            <Toggle
              checked={r.avisar}
              disabled={mutation.isPending}
              onChange={avisar => mutation.mutate({ id: r.id, avisar })}
              label={r.descricao}
              description={`${r.tipoLancamento === 'Pagar' ? 'A pagar' : 'A receber'}${r.ativa ? '' : ' · pausada'}`}
            />
          </li>
        ))}
      </ul>
    </>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export function AlertasConfigPage() {
  const qc = useQueryClient();
  const [pushSupported, setPushSupported] = useState(false);
  const [pushPermission, setPushPermission] = useState<NotificationPermission>('default');
  const [activePushEndpoint, setActivePushEndpoint] = useState<string | null>(null);
  const [subscribing, setSubscribing] = useState(false);

  const { data: preferencias, isLoading, isError, error: erroCarga } = useQuery({
    queryKey: ['alertas-preferencias'],
    queryFn: alertasApi.preferencias.obter
  });

  const { data: vapidKey } = useQuery({
    queryKey: ['alertas-vapid-key'],
    queryFn: alertasApi.push.obterVapidKey,
    retry: false
  });

  const { data: subscriptions } = useQuery({
    queryKey: ['alertas-push-subscriptions'],
    queryFn: alertasApi.push.listarSubscriptions,
    enabled: pushSupported
  });

  const [form, setForm] = useState<FormAlertas | null>(null);
  const [erros, setErros] = useState<Erros>({});
  const [erroGeral, setErroGeral] = useState<string>();

  // O formulário parte da configuração salva uma única vez: recargas do cache não apagam edições.
  const formInicializado = useRef(false);
  useEffect(() => {
    if (preferencias && !formInicializado.current) {
      formInicializado.current = true;
      setForm(paraForm(preferencias));
    }
  }, [preferencias]);

  useEffect(() => {
    const supported = 'serviceWorker' in navigator && 'PushManager' in window;
    setPushSupported(supported);
    if (supported) setPushPermission(Notification.permission);
  }, []);

  useEffect(() => {
    if (!pushSupported) return;
    navigator.serviceWorker.getRegistration('/sw.js').then(reg => {
      if (!reg) return;
      reg.pushManager.getSubscription().then(sub => {
        setActivePushEndpoint(sub?.endpoint ?? null);
      });
    });
  }, [pushSupported]);

  const saveMutation = useMutation({
    mutationFn: (dados: FormAlertas) =>
      alertasApi.preferencias.salvar({
        emailDestinatario: dados.emailDestinatario.trim() || null,
        horariosEnvio: dados.horariosEnvio,
        fusoHorario: dados.fusoHorario,
        tipos: dados.tipos.map(t => ({
          tipo: t.tipo,
          ativo: t.ativo,
          push: t.push,
          email: t.email,
          tela: t.tela,
          antecedenciasDias: t.antecedenciasDias
        }))
      }),
    onSuccess: salvo => {
      qc.setQueryData(['alertas-preferencias'], salvo);
      void qc.invalidateQueries({ queryKey: ALERTAS_ATIVOS_QUERY_KEY });
      setForm(paraForm(salvo));
      setErros({});
      setErroGeral(undefined);
      notify('success', 'Configuração salva', 'Preferências de alertas atualizadas.');
    },
    onError: err => {
      setErros(getApiFieldErrors(err));
      setErroGeral(getApiErrorMessage(err));
    }
  });

  const removePushMutation = useMutation({
    mutationFn: (id: string) => alertasApi.push.removerSubscription(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['alertas-push-subscriptions'] })
  });

  function handleSalvar() {
    if (!form) return;
    const encontrados = validarAlertas(form);
    setErros(encontrados);
    if (Object.keys(encontrados).length > 0) {
      setErroGeral('Corrija os campos destacados antes de salvar.');
      return;
    }
    setErroGeral(undefined);
    saveMutation.mutate(form);
  }

  async function handleSubscribePush() {
    if (!vapidKey?.publicKey) {
      notify('error', 'Push não disponível', 'Chave VAPID não configurada no servidor.');
      return;
    }
    const permission = await Notification.requestPermission();
    setPushPermission(permission);
    if (permission !== 'granted') {
      notify('warning', 'Permissão negada', 'Ative as notificações nas configurações do navegador.');
      return;
    }
    setSubscribing(true);
    try {
      const sub = await subscribeToPush(vapidKey.publicKey);
      if (!sub) {
        notify('error', 'Erro', 'Push não suportado neste navegador.');
        return;
      }
      const subJson = sub.toJSON();
      await alertasApi.push.registrarSubscription({
        endpoint: sub.endpoint,
        p256dh: subJson.keys?.p256dh ?? '',
        auth: subJson.keys?.auth ?? ''
      });
      setActivePushEndpoint(sub.endpoint);
      qc.invalidateQueries({ queryKey: ['alertas-push-subscriptions'] });
      notify('success', 'Push ativado', 'Você receberá notificações neste navegador.');
    } catch (err) {
      notify('error', 'Erro ao ativar push', getApiErrorMessage(err));
    } finally {
      setSubscribing(false);
    }
  }

  async function handleUnsubscribePush() {
    try {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js');
      const sub = await reg?.pushManager.getSubscription();
      if (sub) await sub.unsubscribe();
      setActivePushEndpoint(null);
      const match = subscriptions?.find(s => s.endpoint === sub?.endpoint);
      if (match) removePushMutation.mutate(match.id);
      notify('success', 'Push desativado', 'Este navegador não receberá mais notificações.');
    } catch (err) {
      notify('error', 'Erro ao desativar push', getApiErrorMessage(err));
    }
  }

  if (isLoading) return <PageState state="loading" />;
  if (isError) {
    return <PageState state="error" title="Erro ao carregar configurações" subtitle={getApiErrorMessage(erroCarga)} />;
  }
  if (!form) return <PageState state="loading" />;

  const pushEnabled = pushSupported && pushPermission === 'granted' && !!activePushEndpoint;
  const patch = (partial: Partial<FormAlertas>) => setForm(f => (f ? { ...f, ...partial } : f));
  const fusos = FUSOS.includes(form.fusoHorario) ? FUSOS : [form.fusoHorario, ...FUSOS];
  const errosConhecidos = new Set(['horariosEnvio', 'fusoHorario', 'emailDestinatario']);
  const errosSemCampo = Object.entries(erros)
    .filter(([chave]) => !errosConhecidos.has(chave) && !/^tipos\[\d+\]/.test(chave))
    .flatMap(([, mensagens]) => mensagens);

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-6">
      {/* Agenda */}
      <SectionCard icon="schedule" title="Quando avisar">
        <p className="mb-3 text-sm text-on-surface-variant">
          Push e e-mail saem nestes horários do dia (no fuso escolhido), com os alertas daquele momento.
        </p>
        <HorariosEditor horarios={form.horariosEnvio} onChange={horariosEnvio => patch({ horariosEnvio })} erros={erros.horariosEnvio} />
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="alertas-fuso" className="mb-1 block text-xs font-medium text-on-surface-variant">Fuso horário</label>
            <select
              id="alertas-fuso"
              value={form.fusoHorario}
              onChange={e => patch({ fusoHorario: e.target.value })}
              className="w-full rounded-lg border border-outline/30 bg-surface-container px-3 py-2 text-sm text-on-surface"
            >
              {fusos.map(f => <option key={f} value={f}>{f.replace('America/', '').replace('_', ' ')}</option>)}
            </select>
            <MensagensErro mensagens={erros.fusoHorario} />
          </div>
          <div>
            <label htmlFor="alertas-email" className="mb-1 block text-xs font-medium text-on-surface-variant">E-mail destinatário</label>
            <input
              id="alertas-email"
              type="email"
              aria-invalid={Boolean(erros.emailDestinatario)}
              value={form.emailDestinatario}
              onChange={e => patch({ emailDestinatario: e.target.value })}
              placeholder="seu@email.com"
              className="w-full rounded-lg border border-outline/30 bg-surface-container px-3 py-2 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/50"
            />
            <MensagensErro mensagens={erros.emailDestinatario} />
          </div>
        </div>
      </SectionCard>

      {/* Tipos */}
      <SectionCard icon="tune" title="Tipos de alerta">
        <ul className="m-0 list-none p-0">
          {form.tipos.map((tipo, i) => (
            <TipoAlertaLinha
              key={tipo.tipo}
              tipo={tipo}
              pushDisponivel={pushEnabled}
              erros={[...(erros[`tipos[${i}].canais`] ?? []), ...(erros[`tipos[${i}].antecedenciasDias`] ?? []), ...(erros[`tipos[${i}].tipo`] ?? [])]}
              onChange={novo => patch({ tipos: form.tipos.map((t, j) => (j === i ? novo : t)) })}
            />
          ))}
        </ul>
      </SectionCard>

      {erroGeral && (
        <div role="alert" className="rounded-2xl border border-error/20 bg-error/10 px-4 py-3 text-sm text-error">
          <p className="m-0 font-semibold">{erroGeral}</p>
          {errosSemCampo.length > 0 && (
            <ul className="mb-0 mt-1 pl-5">
              {errosSemCampo.map(m => <li key={m}>{m}</li>)}
            </ul>
          )}
        </div>
      )}

      <div className="flex justify-end">
        <Button
          type="button"
          variant="primary"
          onClick={handleSalvar}
          loading={saveMutation.isPending}
          disabled={saveMutation.isPending}
        >
          Salvar configurações
        </Button>
      </div>

      {/* Recorrências */}
      <SectionCard icon="event_repeat" title="Recorrências importantes">
        <p className="mb-2 text-sm text-on-surface-variant">
          Marque as recorrências que merecem aviso próprio (DAS, honorários…). Elas entram no tipo
          &quot;Recorrências importantes&quot;. A alteração vale na hora.
        </p>
        <RecorrenciasImportantes />
      </SectionCard>

      {/* Web Push */}
      <SectionCard
        icon="notifications"
        title="Push neste navegador"
        badge={pushEnabled ? 'Ativado neste navegador' : undefined}
      >
        {!pushSupported ? (
          <p className="text-sm text-on-surface-variant">
            Este navegador não oferece notificações push. No iPhone ou iPad, instale o app na tela de início
            (Compartilhar → Adicionar à Tela de Início) e abra-o por lá; nos demais aparelhos, use um navegador
            atualizado (Chrome, Edge, Firefox ou Safari).
          </p>
        ) : !pushEnabled ? (
          <div className="flex items-start gap-3 py-2">
            <span className="material-symbols-outlined mt-0.5 text-xl text-on-surface-variant">notifications_off</span>
            <div className="flex-1">
              <p className="text-sm text-on-surface">Push não ativado neste navegador</p>
              <p className="text-xs text-on-surface-variant">Ative para receber os alertas com o canal push marcado.</p>
            </div>
            <Button type="button" variant="primary" onClick={handleSubscribePush} loading={subscribing} disabled={subscribing}>
              Ativar
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-3 py-2">
            <span className="material-symbols-outlined text-xl text-primary" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>
            <p className="flex-1 text-sm text-on-surface">Push ativado neste navegador</p>
            <Button type="button" variant="secondary" onClick={handleUnsubscribePush}>Desativar</Button>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
