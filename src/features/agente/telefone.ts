/** Só os dígitos, como a API espera (código do país + DDD + número). */
export const somenteDigitosTelefone = (valor: string) => valor.replace(/\D/g, '').slice(0, 15);

/**
 * Máscara de exibição (S30). Números do Brasil viram `+55 (31) 99999-8888`; de outros países
 * ficam como `+` e os dígitos, porque o tamanho de cada parte varia.
 */
export function mascararTelefone(valor: string | null | undefined): string {
  const d = somenteDigitosTelefone(valor ?? '');
  if (!d) return '';
  if (!d.startsWith('55') || d.length > 13) return `+${d}`;
  const ddd = d.slice(2, 4);
  const numero = d.slice(4);
  if (!ddd) return `+${d}`;
  if (!numero) return `+55 (${ddd}`;
  const corte = numero.length > 8 ? 5 : 4;
  return numero.length <= corte ? `+55 (${ddd}) ${numero}` : `+55 (${ddd}) ${numero.slice(0, corte)}-${numero.slice(corte)}`;
}
