import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/ui/Button';
import { financeiroApi } from '../../services/http/financeiro-api';
import { getApiErrorMessage } from '../../services/http/api-error';
import { invalidateFinanceiro } from '../../shared/invalidate-financeiro';
import { formatDateBR } from '../../shared/date';
import { pluralize } from '../../shared/format';
import { notify } from '../../store/notification-store';
import type { ConfiguracaoRecorrencia } from '../../types/financeiro';

export const RECORRENCIA_CONFIG_QUERY_KEY = ['recorrencias', 'configuracao'] as const;

type Modo = 'meses' | 'todas';

type Rascunho = { modo: Modo; meses: string };

function rascunhoDe(config: ConfiguracaoRecorrencia): Rascunho {
  return { modo: config.gerarTodas ? 'todas' : 'meses', meses: String(config.mesesAFrente) };
}

function descreverAtual(config: ConfiguracaoRecorrencia) {
  return config.gerarTodas
    ? `Gerar todas (até ${config.mesesTetoGerarTodas} meses à frente)`
    : `${pluralize(config.mesesAFrente, 'mês', 'meses')} à frente`;
}

/**
 * Horizonte de geração das contas recorrentes da família: quantos meses à frente as ocorrências
 * já ficam criadas. Qualquer membro vê; só o administrador altera (o servidor recusa com 403).
 */
export function RecorrenciaHorizonteCard({ isAdmin }: { isAdmin: boolean }) {
  const queryClient = useQueryClient();
  const baseId = useId();
  const { data: config, isLoading, error, refetch } = useQuery({
    queryKey: RECORRENCIA_CONFIG_QUERY_KEY,
    queryFn: financeiroApi.recorrencias.obterConfiguracao,
    staleTime: 60_000
  });
  // Rascunho só existe depois que o usuário mexe; antes disso a tela mostra o que veio da API.
  const [rascunho, setRascunho] = useState<Rascunho | null>(null);
  const [resultado, setResultado] = useState<string | null>(null);

  const salvar = useMutation({
    mutationFn: financeiroApi.recorrencias.salvarConfiguracao,
    onSuccess: (salva) => {
      queryClient.setQueryData(RECORRENCIA_CONFIG_QUERY_KEY, { ...salva, ocorrenciasGeradas: null });
      setRascunho(null);
      const geradas = salva.ocorrenciasGeradas ?? 0;
      const mensagem = geradas > 0
        ? `${pluralize(geradas, 'conta futura foi criada', 'contas futuras foram criadas')} agora.`
        : 'Nenhuma conta nova precisou ser criada.';
      setResultado(`Configuração salva. ${mensagem}`);
      notify('success', 'Horizonte de recorrência salvo', mensagem);
      // Ocorrências novas mudam listas, agenda e previsões (a raiz `recorrencias` inclui esta consulta).
      if (geradas > 0) invalidateFinanceiro(queryClient);
    }
  });

  if (isLoading) {
    return (
      <section aria-busy="true" className="rounded-2xl border border-on-surface/10 bg-surface-container-low p-5">
        <p className="text-sm text-on-surface-variant">Carregando a configuração de recorrência…</p>
      </section>
    );
  }

  if (error || !config) {
    return (
      <section className="rounded-2xl border border-on-surface/10 bg-surface-container-low p-5">
        <h2 className="text-base font-bold text-on-surface">Contas futuras da recorrência</h2>
        <p role="alert" className="mt-2 text-sm text-error">{getApiErrorMessage(error)}</p>
        <Button size="sm" variant="secondary" className="mt-3" onClick={() => void refetch()}>Tentar novamente</Button>
      </section>
    );
  }

  const atual = rascunho ?? rascunhoDe(config);
  const meses = Number(atual.meses);
  const mesesValido = /^\d+$/.test(atual.meses.trim()) && meses >= config.mesesMinimo && meses <= config.mesesMaximo;
  const erroMeses = atual.modo === 'meses' && !mesesValido
    ? `Informe um número inteiro de ${config.mesesMinimo} a ${config.mesesMaximo}.`
    : undefined;
  const alterado = rascunho !== null
    && (atual.modo !== (config.gerarTodas ? 'todas' : 'meses') || (atual.modo === 'meses' && meses !== config.mesesAFrente));
  const diminuindo = alterado && !config.gerarTodas && atual.modo === 'meses' && mesesValido && meses < config.mesesAFrente;
  const diminuindoDeTodas = alterado && config.gerarTodas && atual.modo === 'meses';
  const aumentando = alterado && !diminuindo && !diminuindoDeTodas;

  function alterar(patch: Partial<Rascunho>) {
    setResultado(null);
    salvar.reset();
    setRascunho({ ...atual, ...patch });
  }

  function enviar(event: React.FormEvent) {
    event.preventDefault();
    if (!alterado || erroMeses || salvar.isPending) return;
    salvar.mutate({
      // Com "Gerar todas" o número fica guardado, mas não é usado; mantém o último valor válido.
      mesesAFrente: atual.modo === 'meses' ? meses : config!.mesesAFrente,
      gerarTodas: atual.modo === 'todas'
    });
  }

  const explicacao = (
    <ul className="list-disc space-y-1 pl-5 text-xs text-on-surface-variant">
      <li>Aumentar cria na hora as contas que faltam até o novo horizonte.</li>
      <li>Diminuir não apaga nem cancela contas que já foram criadas; só deixa de criar novas além do horizonte.</li>
      <li>
        <strong className="font-semibold text-on-surface">Gerar todas</strong> cria até a data final de cada recorrência,
        com teto de {config.mesesTetoGerarTodas} meses a partir de hoje. Recorrência sem data final fica nesse teto e
        avança um mês a cada mês.
      </li>
    </ul>
  );

  return (
    <section
      aria-labelledby={`${baseId}-titulo`}
      data-testid="recorrencia-horizonte"
      className="rounded-2xl border border-on-surface/10 bg-surface-container-low p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={`${baseId}-titulo`} className="text-base font-bold text-on-surface">
            Quantas contas futuras a recorrência gera
          </h2>
          <p className="mt-1 text-sm text-on-surface-variant">
            Vale para todas as <Link to="/recorrencias" className="font-semibold text-primary underline-offset-2 hover:underline">recorrências</Link> deste espaço.
            Hoje as contas estão geradas até <strong className="font-semibold text-on-surface">{formatDateBR(config.horizonteAte)}</strong>.
          </p>
        </div>
        <span className="rounded-full border border-on-surface/10 bg-on-surface/5 px-3 py-1 text-xs font-semibold text-on-surface-variant">
          Atual: {descreverAtual(config)}
        </span>
      </div>

      {isAdmin ? (
        <form noValidate onSubmit={enviar} className="mt-4 space-y-4">
          <fieldset disabled={salvar.isPending} className="grid gap-3 md:grid-cols-2">
            <legend className="sr-only">Horizonte de geração</legend>
            <label
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
                atual.modo === 'meses' ? 'border-primary bg-primary/10' : 'border-on-surface/10 bg-surface-container hover:border-on-surface/25'
              }`}
            >
              <input
                type="radio"
                name={`${baseId}-modo`}
                checked={atual.modo === 'meses'}
                onChange={() => alterar({ modo: 'meses' })}
                className="mt-1 h-4 w-4 shrink-0 accent-primary"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-on-surface">Alguns meses à frente</span>
                <span className="mt-0.5 block text-xs text-on-surface-variant">
                  De {config.mesesMinimo} a {config.mesesMaximo} meses. O padrão é {config.mesesPadrao}.
                </span>
                <span className="mt-3 flex items-center gap-2">
                  <input
                    id={`${baseId}-meses`}
                    type="number"
                    inputMode="numeric"
                    min={config.mesesMinimo}
                    max={config.mesesMaximo}
                    step={1}
                    aria-label="Meses à frente"
                    aria-invalid={erroMeses ? true : undefined}
                    aria-describedby={erroMeses ? `${baseId}-meses-erro` : undefined}
                    disabled={atual.modo !== 'meses'}
                    value={atual.meses}
                    onChange={(event) => alterar({ meses: event.target.value })}
                    className="h-11 w-24 rounded-xl border border-on-surface/15 bg-surface px-3 text-base font-semibold text-on-surface outline-none focus:ring-2 focus:ring-primary/40 disabled:opacity-50"
                  />
                  <span className="text-sm text-on-surface-variant">meses</span>
                </span>
                {erroMeses ? (
                  <span id={`${baseId}-meses-erro`} role="alert" className="mt-1 block text-xs font-bold text-error">{erroMeses}</span>
                ) : null}
              </span>
            </label>

            <label
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
                atual.modo === 'todas' ? 'border-primary bg-primary/10' : 'border-on-surface/10 bg-surface-container hover:border-on-surface/25'
              }`}
            >
              <input
                type="radio"
                name={`${baseId}-modo`}
                checked={atual.modo === 'todas'}
                onChange={() => alterar({ modo: 'todas' })}
                className="mt-1 h-4 w-4 shrink-0 accent-primary"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-on-surface">Gerar todas</span>
                <span className="mt-0.5 block text-xs text-on-surface-variant">
                  Até a data final de cada recorrência, no máximo {config.mesesTetoGerarTodas} meses à frente.
                </span>
              </span>
            </label>
          </fieldset>

          {explicacao}

          {aumentando ? (
            <p className="rounded-xl border border-primary/25 bg-primary/5 px-4 py-3 text-sm text-on-surface">
              Ao salvar, as contas que faltam até o novo horizonte são criadas na hora.
            </p>
          ) : null}
          {diminuindo || diminuindoDeTodas ? (
            <p className="rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-on-surface">
              As contas que já existem além do novo horizonte continuam lá. Se não quiser alguma, cancele-a na lista de contas.
            </p>
          ) : null}
          {salvar.error ? (
            <p role="alert" className="text-sm font-medium text-error">{getApiErrorMessage(salvar.error)}</p>
          ) : null}
          {resultado ? <p role="status" className="text-sm font-medium text-primary">{resultado}</p> : null}

          <div className="flex flex-wrap gap-2">
            <Button type="submit" loading={salvar.isPending} disabled={!alterado || Boolean(erroMeses)} className="max-sm:w-full">
              Salvar horizonte
            </Button>
            {alterado ? (
              <Button type="button" variant="ghost" disabled={salvar.isPending} onClick={() => { setRascunho(null); salvar.reset(); }} className="max-sm:w-full">
                Desfazer alteração
              </Button>
            ) : null}
          </div>
        </form>
      ) : (
        <div className="mt-4 space-y-3">
          <p className="flex items-start gap-2 rounded-xl border border-on-surface/10 bg-surface-container px-4 py-3 text-sm text-on-surface-variant">
            <span aria-hidden="true" className="material-symbols-outlined mt-0.5 text-base">lock</span>
            <span>Só quem administra o espaço pode mudar esta configuração. Peça a um administrador se precisar de mais (ou menos) meses.</span>
          </p>
          {explicacao}
        </div>
      )}
    </section>
  );
}
