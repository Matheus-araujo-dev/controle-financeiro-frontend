import { forwardRef } from 'react';
import type { FieldErrors } from 'react-hook-form';

/** Junta as mensagens de erro do formulário (inclusive de listas e de campos ocultos), sem repetir. */
export function collectErrorMessages(errors: unknown, found: string[] = [], depth = 0): string[] {
  if (!errors || typeof errors !== 'object' || depth > 6) return found;
  for (const [key, value] of Object.entries(errors as Record<string, unknown>)) {
    if (key === 'ref') continue;
    if (key === 'message') {
      if (typeof value === 'string' && value.trim() && !found.includes(value)) found.push(value);
    } else if (value && typeof value === 'object') {
      collectErrorMessages(value, found, depth + 1);
    }
  }
  return found;
}

/**
 * Resumo de validação (R2-FE-42 / S20): diz por que "Salvar" não avançou, mesmo quando o campo
 * com erro está numa seção recolhida ou fora da tela no celular.
 */
export const FormErrorSummary = forwardRef<HTMLDivElement, { errors: FieldErrors }>(function FormErrorSummary({ errors }, ref) {
  const messages = collectErrorMessages(errors);
  if (messages.length === 0) return null;
  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      className="mb-6 scroll-mt-[calc(var(--shell-header-h)+1rem)] rounded-2xl border border-error/30 bg-error/10 px-4 py-3 text-sm text-on-surface outline-none"
    >
      <p className="m-0 font-bold text-error">
        {messages.length === 1 ? 'Corrija o campo abaixo para salvar:' : `Corrija os ${messages.length} pontos abaixo para salvar:`}
      </p>
      <ul className="mb-0 mt-1 list-disc pl-5">
        {messages.map((message) => (
          <li key={message}>{message}</li>
        ))}
      </ul>
    </div>
  );
});
