import { currentMonthIso } from '../../shared/date';

/**
 * Competências oferecidas no filtro de faturas (UX-W-34): as futuras primeiro (parcelas já lançadas
 * caem em faturas abertas de meses seguintes), depois o mês atual e os anteriores.
 */
export function gerarCompetencias(now = new Date(), mesesPassados = 24, mesesFuturos = 12) {
  const options: Array<{ value: string; label: string }> = [];
  // Mês corrente no fuso de Brasília, igual ao dashboard (R2-FE-25).
  const [anoAtual, mesAtual] = currentMonthIso(now).split('-').map(Number);
  for (let offset = mesesFuturos; offset > -mesesPassados; offset--) {
    const date = new Date(anoAtual, mesAtual - 1 + offset, 1);
    const month = String(date.getMonth() + 1).padStart(2, '0');
    options.push({ value: `${date.getFullYear()}-${month}`, label: `${month}/${date.getFullYear()}` });
  }
  return options;
}
