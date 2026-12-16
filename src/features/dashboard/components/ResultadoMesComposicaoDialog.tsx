import { createPortal } from 'react-dom';
import { useEffect, useId, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { dashboardApi } from '../../../services/http/dashboard-api';
import { formatCurrencyBRL } from '../../../shared/currency';
import { formatDateBR } from '../../../shared/date';
import { useModalLayer } from '../../../shared/modal-stack';
import { Button } from '../../../components/ui/Button';
import type { DashboardResultadoMesTipo } from '../../../types/dashboard';

interface Props {
  competencia: string;
  tipo: DashboardResultadoMesTipo | null;
  onClose: () => void;
}

/**
 * Lista os lançamentos que compõem o total de receitas ou despesas do widget Receitas vs Despesas.
 * Vem da mesma regra do total (backend), então a soma da lista é exatamente o valor exibido.
 */
export function ResultadoMesComposicaoDialog({ competencia, tipo, onClose }: Props) {
  const open = tipo !== null;
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const isTopModal = useModalLayer(open);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  const { data, isLoading, isError } = useQuery({
    queryKey: ['dashboard', 'resultado-mes', 'composicao', competencia, tipo],
    queryFn: () => dashboardApi.obterResultadoMesComposicao(competencia, tipo!),
    enabled: open,
    staleTime: 30_000
  });

  useEffect(() => {
    if (!open) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const previouslyFocused = document.activeElement as HTMLElement | null;
    dialogRef.current?.querySelector<HTMLElement>('button')?.focus();
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && isTopModal()) onCloseRef.current();
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      previouslyFocused?.focus();
    };
  }, [open, isTopModal]);

  if (!open) return null;

  const titulo = tipo === 'receitas' ? 'Receitas do mês' : 'Despesas do mês';
  const rota = tipo === 'receitas' ? '/contas-receber' : '/contas-pagar';

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/70 px-safe-4 py-8 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[calc(100dvh-4rem)] w-full max-w-2xl flex-col rounded-3xl border border-outline-variant/10 bg-surface-container-low p-6 shadow-2xl"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Composição · {competencia}</p>
            <h3 id={titleId} className="font-headline text-lg font-bold text-on-surface">{titulo}</h3>
            <p className="text-xs text-on-surface-variant">
              Por vencimento, sem canceladas. Compras no cartão entram uma vez; a conta da fatura e as transferências ficam fora.
            </p>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={onClose} aria-label="Fechar">
            Fechar
          </Button>
        </div>

        {isLoading ? <p className="text-sm text-on-surface-variant">Carregando lançamentos…</p> : null}
        {isError ? <p className="text-sm text-error">Não foi possível carregar os lançamentos.</p> : null}

        {data ? (
          <>
            <ul className="min-h-0 flex-1 divide-y divide-on-surface/5 overflow-y-auto" aria-label="Lançamentos">
              {data.itens.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <Link to={`${rota}/${item.id}`} className="min-w-0 flex-1 hover:underline" onClick={onClose}>
                    <span className="block truncate font-semibold text-on-surface">{item.descricao}</span>
                    <span className="block text-xs text-on-surface-variant">
                      {formatDateBR(item.dataVencimento)} · {item.status}
                      {item.itemCartao ? ' · cartão' : ''}
                    </span>
                  </Link>
                  <span className="shrink-0 font-bold tabular-nums text-on-surface">{formatCurrencyBRL(item.valor)}</span>
                </li>
              ))}
              {data.itens.length === 0 ? <li className="py-4 text-sm text-on-surface-variant">Nenhum lançamento no mês.</li> : null}
            </ul>
            <div className="mt-4 flex items-center justify-between border-t border-on-surface/10 pt-3">
              <span className="text-sm font-bold text-on-surface-variant">
                Total ({data.quantidade} {data.quantidade === 1 ? 'lançamento' : 'lançamentos'})
              </span>
              <span className={`font-headline text-lg font-extrabold ${tipo === 'receitas' ? 'text-primary' : 'text-error'}`}>
                {formatCurrencyBRL(data.total)}
              </span>
            </div>
          </>
        ) : null}
      </div>
    </div>,
    document.body
  );
}
