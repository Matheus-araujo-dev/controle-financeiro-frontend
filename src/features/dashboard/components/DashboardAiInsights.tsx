import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { agenteApi } from '../../../services/http/agente-api';
import { todayIso } from '../../../shared/date';

const tipoConfig = {
  ALERTA: {
    icon: 'warning',
    color: 'text-error',
    bg: 'bg-error/10',
    border: 'border-error/20',
    chip: 'bg-error/15 text-error'
  },
  POSITIVO: {
    icon: 'trending_up',
    color: 'text-primary',
    bg: 'bg-primary/10',
    border: 'border-primary/20',
    chip: 'bg-primary/15 text-primary'
  },
  DICA: {
    icon: 'lightbulb',
    color: 'text-tertiary',
    bg: 'bg-tertiary/10',
    border: 'border-tertiary/20',
    chip: 'bg-tertiary/15 text-tertiary'
  },
  INFO: {
    icon: 'info',
    color: 'text-on-surface-variant',
    bg: 'bg-surface-container',
    border: 'border-on-surface/5',
    chip: 'bg-on-surface/10 text-on-surface-variant'
  }
} as const;

// A análise muda pouco ao longo do dia e cada pedido é caro: vale por horas.
const INSIGHTS_STALE_TIME = 6 * 60 * 60_000;

interface Props {
  mesReferencia: string;
}

export function DashboardAiInsights({ mesReferencia }: Props) {
  // A análise de IA custa caro: só carrega sozinha no mês atual. Nos outros meses,
  // o usuário pede explicitamente (e o resultado fica em cache por mês).
  const mesAtual = mesReferencia === todayIso().slice(0, 7);
  const [mesesSolicitados, setMesesSolicitados] = useState<ReadonlySet<string>>(() => new Set());
  // Mesmo no mês atual a chamada só sai quando o cartão aparece na tela: no celular a seção
  // nasce recolhida (display: none) e no desktop fica no fim da página.
  const rootRef = useRef<HTMLDivElement>(null);
  const [visto, setVisto] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (visto || !rootRef.current) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setVisto(true);
        observer.disconnect();
      }
    });
    observer.observe(rootRef.current);
    return () => observer.disconnect();
  }, [visto]);
  const habilitado = (mesAtual && visto) || mesesSolicitados.has(mesReferencia);
  // Fora da raiz 'dashboard' de propósito: atualizar os números não refaz a análise de IA.
  const { data, isPending, isError } = useQuery({
    queryKey: ['agente-insights', mesReferencia],
    queryFn: () => agenteApi.obterInsights(mesReferencia),
    staleTime: INSIGHTS_STALE_TIME,
    gcTime: INSIGHTS_STALE_TIME,
    refetchOnWindowFocus: false,
    retry: false,
    enabled: habilitado
  });
  const aguardandoPedido = !mesAtual && !habilitado && !data;

  const insights = data?.insights ?? [];

  return (
    <div ref={rootRef} className="bg-surface-container-low border border-on-surface/5 rounded-3xl p-6">
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <span className="material-symbols-outlined text-base" style={{ fontVariationSettings: "'FILL' 1" }}>psychology</span>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
              Inteligência Artificial
            </div>
            <div className="text-sm font-bold text-on-surface">Análise do Mês</div>
          </div>
        </div>
        <Link
          to="/agente/chat"
          className="tap-44 text-[11px] font-bold transition-colors"
          style={{ color: 'var(--color-primary)' }}
        >
          Perguntar ao agente →
        </Link>
      </div>

      {aguardandoPedido ? (
        <div className="text-center py-6 text-on-surface-variant text-sm">
          <p className="mb-3">A análise automática é feita só para o mês atual.</p>
          <button
            type="button"
            className="tap-44 rounded-full border border-primary/30 px-4 py-2 text-xs font-bold text-primary hover:bg-primary/10"
            onClick={() => setMesesSolicitados((atual) => new Set(atual).add(mesReferencia))}
          >
            Gerar análise deste mês
          </button>
        </div>
      ) : isPending ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-14 rounded-2xl bg-surface-container animate-pulse"
              style={{ opacity: 1 - i * 0.15 }}
            />
          ))}
        </div>
      ) : isError ? (
        <div className="text-center py-6 text-on-surface-variant text-sm">
          <span className="material-symbols-outlined block text-2xl mb-2 opacity-40" style={{ fontVariationSettings: "'FILL' 1" }}>psychology_alt</span>
          Análise indisponível no momento.{' '}
          <Link to="/agente/chat" className="text-primary underline">
            Use o chat do agente
          </Link>
        </div>
      ) : insights.length === 0 ? (
        <div className="text-center py-6 text-on-surface-variant text-sm">
          <span className="material-symbols-outlined block text-2xl mb-2 opacity-40" style={{ fontVariationSettings: "'FILL' 1" }}>sentiment_satisfied</span>
          Sem alertas para este período.
        </div>
      ) : (
        <div className="space-y-3">
          {insights.map((insight, i) => {
            const cfg = tipoConfig[insight.tipo] ?? tipoConfig.INFO;
            return (
              <div
                key={i}
                className={`flex items-start gap-3 rounded-2xl border px-4 py-3 ${cfg.bg} ${cfg.border}`}
              >
                <span className={`material-symbols-outlined text-base mt-0.5 shrink-0 ${cfg.color}`} style={{ fontVariationSettings: "'FILL' 1" }}>
                  {cfg.icon}
                </span>
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-medium leading-snug ${cfg.color}`}>{insight.mensagem}</p>
                  {insight.valor ? (
                    <p className={`text-xs font-bold mt-0.5 ${cfg.color} opacity-80`}>{insight.valor}</p>
                  ) : null}
                </div>
                <span className={`text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full shrink-0 ${cfg.chip}`}>
                  {insight.tipo}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
