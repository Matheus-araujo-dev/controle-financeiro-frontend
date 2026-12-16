import { notify } from '../../store/notification-store';

/** Copia o código para a área de transferência; "Copiado" só aparece quando a cópia funcionou. */
export async function copiarCodigo(
  codigo: string,
  descricao = 'Código de pagamento na área de transferência.'
): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(codigo);
    notify('success', 'Copiado', descricao);
    return true;
  } catch {
    notify('error', 'Não foi possível copiar', 'Selecione o código exibido e copie manualmente.');
    return false;
  }
}

export function CopiarCodigoButton({
  codigo,
  label = 'Copiar código',
  compact = false,
  className = '',
  ariaLabel,
  mensagemSucesso
}: {
  codigo: string;
  label?: string;
  /** Rótulo acessível; no modo compacto o padrão é "<label> de pagamento". */
  ariaLabel?: string;
  /** Texto do toast de sucesso. */
  mensagemSucesso?: string;
  /** Só o ícone (linhas de lista). */
  compact?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onKeyDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        event.preventDefault();
        void copiarCodigo(codigo, mensagemSucesso);
      }}
      aria-label={ariaLabel ?? (compact ? `${label} de pagamento` : undefined)}
      title={label}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-primary/40 bg-primary/10 font-semibold text-primary transition-colors hover:bg-primary/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
        compact ? 'h-9 w-9' : 'h-10 px-3 text-xs'
      } ${className}`}
    >
      <span className="material-symbols-outlined text-base leading-none" aria-hidden="true">content_copy</span>
      {compact ? null : <span>{label}</span>}
    </button>
  );
}
