import type * as Api from '../../types/generated/api';
import { descreverTipoCodigo, formatarCodigoParaExibir } from '../../shared/codigo-pagamento';
import { CopiarCodigoButton } from './CopiarCodigoButton';

export type CodigoPagamentoInfo = Api.CodigoPagamentoResponse;

/** Bloco "Pagamento": código efetivo em destaque, tipo, origem e botão de copiar. */
export function PagamentoBloco({ pagamento, titulo = 'Pagamento' }: { pagamento?: CodigoPagamentoInfo | null; titulo?: string }) {
  const codigo = pagamento?.codigoEfetivo;
  return (
    <section aria-label={titulo} className="space-y-2 rounded-2xl border border-primary/30 bg-primary/5 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-on-surface">{titulo}</h3>
        {codigo ? <CopiarCodigoButton codigo={codigo} /> : null}
      </div>
      {codigo ? (
        <>
          <p className="text-xs font-semibold text-on-surface-variant">
            {descreverTipoCodigo(pagamento?.tipoEfetivo)}
            {pagamento?.origemEfetivo === 'PESSOA' ? ' · chave Pix padrão do recebedor' : ''}
          </p>
          <p data-testid="codigo-pagamento-efetivo" className="break-all rounded-xl bg-surface-container px-3 py-2 font-mono text-sm font-semibold text-on-surface select-all">
            {formatarCodigoParaExibir(codigo)}
          </p>
        </>
      ) : (
        <p className="text-xs text-on-surface-variant">Sem código de pagamento. Cole o Pix ou a linha digitável no campo do lançamento.</p>
      )}
    </section>
  );
}
