/**
 * Mês corrente (yyyy-mm) e dias do mês no fuso de Brasília, o mesmo que a aplicação usa.
 * Evita que os specs falhem na virada de mês quando o runner está em outro fuso (R2-FE-61).
 */
export function mesCorrenteBrasilia(agora: Date = new Date()) {
  const partes = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' }).formatToParts(agora);
  const ano = Number(partes.find((p) => p.type === 'year')?.value);
  const mes = Number(partes.find((p) => p.type === 'month')?.value);
  return {
    month: `${ano}-${String(mes).padStart(2, '0')}`,
    days: new Date(Date.UTC(ano, mes, 0)).getUTCDate()
  };
}
