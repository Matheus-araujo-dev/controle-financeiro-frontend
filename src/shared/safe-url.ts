/** Aceita só endereços web absolutos (`http:`/`https:`); qualquer outro esquema (`javascript:`, `data:`...) vira `null`. */
export function toSafeHttpUrl(value: string | null | undefined): string | null {
  const text = value?.trim();
  if (!text) return null;
  try {
    const url = new URL(text);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

export const isSafeHttpUrl = (value: string | null | undefined) => toSafeHttpUrl(value) !== null;
