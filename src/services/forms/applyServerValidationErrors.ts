import { getApiErrorMessage, getApiFieldErrors } from '../http/api-error';

export type FieldErrorSetter = (field: string, message: string) => void;

/** Chaves que o backend usa para erros sem campo (validator do objeto inteiro / corpo ilegível). */
const NON_FIELD_KEYS = new Set(['', '$', 'request', 'body']);

/**
 * Converte o nome de campo do backend no caminho do react-hook-form:
 * `Itens[0].ValorUnitario` / `$.itens[0].valorUnitario` → `itens.0.valorUnitario`.
 */
export function normalizeServerFieldPath(field: string): string {
  return field
    .trim()
    .replace(/^\$\.?/, '')
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .filter((segment) => segment.length > 0)
    .map((segment) => `${segment.charAt(0).toLowerCase()}${segment.slice(1)}`)
    .join('.');
}

/**
 * Aplica no formulário a primeira mensagem de cada campo devolvido pelo backend
 * (400 VALIDATION_ERROR). Devolve as mensagens que não pertencem a nenhum campo.
 */
export function applyServerValidationErrors(
  errors: Record<string, string[]>,
  setFieldError: FieldErrorSetter
): string[] {
  const unmapped: string[] = [];
  Object.entries(errors ?? {}).forEach(([field, messages]) => {
    const firstMessage = Array.isArray(messages) ? messages.find((message) => typeof message === 'string' && message.trim()) : undefined;
    if (!firstMessage) return;

    const path = normalizeServerFieldPath(field);
    if (NON_FIELD_KEYS.has(path.toLowerCase())) {
      unmapped.push(firstMessage);
      return;
    }
    setFieldError(path, firstMessage);
  });
  return unmapped;
}

type SetError = (name: never, error: { type: string; message: string }) => void;

export type ApiFormErrorResult = {
  /** Algum erro foi colocado em um campo do formulário. */
  fieldErrorsApplied: boolean;
  /** Texto para o resumo/toast: a mensagem do backend (409, 422, 503...) ou o resumo da validação. */
  message: string;
};

/**
 * Ponto comum para tratar o erro de envio de um formulário react-hook-form:
 * mensagens por campo vão para `setError` e o restante vira `message`.
 *
 * @param fields quando informado, só esses campos recebem erro; os demais entram em `message`
 *               (evita erro "invisível" em campo que o formulário não exibe).
 */
export function applyApiErrorToForm(
  error: unknown,
  setError: SetError,
  options: { fields?: readonly string[] } = {}
): ApiFormErrorResult {
  const known = options.fields ? new Set(options.fields) : null;
  const hidden: string[] = [];
  let applied = false;
  const appliedMessages: string[] = [];

  const unmapped = applyServerValidationErrors(getApiFieldErrors(error), (field, message) => {
    const root = field.split('.')[0];
    if (known && !known.has(field) && !known.has(root)) {
      hidden.push(message);
      return;
    }
    applied = true;
    appliedMessages.push(message);
    setError(field as never, { type: 'server', message });
  });

  const extras = [...unmapped, ...hidden];
  if (applied) {
    // As mensagens dos campos vão junto: o campo pode estar fora da tela ou numa seção recolhida.
    const textos = [...new Set([...appliedMessages, ...extras])].join(' ');
    return { fieldErrorsApplied: true, message: `Revise os campos destacados. ${textos}` };
  }
  return { fieldErrorsApplied: false, message: getApiErrorMessage(error) };
}
