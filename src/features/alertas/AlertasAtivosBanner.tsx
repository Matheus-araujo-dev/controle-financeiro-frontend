import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { alertasApi } from '../../services/http/alertas-api';
import { getApiErrorMessage } from '../../services/http/api-error';
import { InlineError } from '../../components/states/InlineError';
import type { AlertaAtivo } from '../../types/alertas';
import { ALERTAS_ATIVOS_QUERY_KEY } from './alertas-ativos';


const MAXIMO_VISIVEL = 5;

function estilo(severidade: string) {
  if (severidade === 'critica') return { cor: 'border-error/30 bg-error/10 text-error', icone: 'notification_important' };
  if (severidade === 'atencao') return { cor: 'border-tertiary/30 bg-tertiary/10 text-on-surface', icone: 'schedule' };
  return { cor: 'border-primary/20 bg-primary/5 text-on-surface', icone: 'notifications' };
}

/**
 * Avisos da tela inicial: alertas vigentes dos tipos com o canal "tela" ligado (configurados em
 * Alertas). Cada aviso pode ser dispensado; o servidor lembra a dispensa por usuário.
 */
export function AlertasAtivosBanner({ className = '' }: { className?: string }) {
  const qc = useQueryClient();
  const { data, isError, error, refetch } = useQuery({
    queryKey: ALERTAS_ATIVOS_QUERY_KEY,
    queryFn: alertasApi.ativos.listar,
    staleTime: 60_000
  });

  const dispensar = useMutation({
    mutationFn: (alerta: AlertaAtivo) => alertasApi.ativos.dispensar(alerta.tipo, alerta.chave),
    onSuccess: (_, alerta) => {
      qc.setQueryData<AlertaAtivo[]>(ALERTAS_ATIVOS_QUERY_KEY, atual =>
        (atual ?? []).filter(a => !(a.tipo === alerta.tipo && a.chave === alerta.chave)));
    }
  });

  if (isError) {
    return <InlineError className={className} message={`Não foi possível carregar os avisos: ${getApiErrorMessage(error)}`} onRetry={() => void refetch()} />;
  }
  if (!data || data.length === 0) return null;

  const visiveis = data.slice(0, MAXIMO_VISIVEL);
  return (
    <section aria-label="Avisos" className={`flex flex-col gap-2 ${className}`}>
      {dispensar.isError && (
        <p role="alert" className="m-0 text-xs font-semibold text-error">
          Não foi possível dispensar o aviso: {getApiErrorMessage(dispensar.error)}
        </p>
      )}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {visiveis.map(alerta => {
          const { cor, icone } = estilo(alerta.severidade);
          return (
            <li key={`${alerta.tipo}:${alerta.chave}`} className={`flex items-center gap-3 rounded-2xl border px-3 py-2.5 md:px-4 ${cor}`}>
              <span className="material-symbols-outlined shrink-0" aria-hidden="true">{icone}</span>
              <div className="min-w-0 flex-1">
                {alerta.link ? (
                  <Link to={alerta.link} className="text-xs font-bold text-inherit hover:underline md:text-sm">{alerta.titulo}</Link>
                ) : (
                  <p className="m-0 text-xs font-bold md:text-sm">{alerta.titulo}</p>
                )}
                <p className="m-0 truncate text-xs opacity-80">{alerta.mensagem}</p>
              </div>
              <button
                type="button"
                onClick={() => dispensar.mutate(alerta)}
                disabled={dispensar.isPending}
                aria-label={`Dispensar aviso: ${alerta.titulo}`}
                className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-xl hover:bg-on-surface/5 disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-lg" aria-hidden="true">close</span>
              </button>
            </li>
          );
        })}
      </ul>
      {data.length > MAXIMO_VISIVEL && (
        <p className="m-0 text-xs text-on-surface-variant">
          E mais {data.length - MAXIMO_VISIVEL} aviso(s). <Link to="/alertas">Configurar avisos</Link>
        </p>
      )}
    </section>
  );
}
