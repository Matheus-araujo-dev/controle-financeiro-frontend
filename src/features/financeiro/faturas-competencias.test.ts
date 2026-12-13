import { gerarCompetencias } from './faturas-competencias';

it('inclui competências futuras antes do mês atual e mantém 24 meses de histórico (UX-W-34)', () => {
  const options = gerarCompetencias(new Date(2026, 11, 13));
  expect(options[0]).toEqual({ value: '2027-12', label: '12/2027' });
  expect(options.map((o) => o.value)).toContain('2026-12');
  expect(options.at(-1)?.value).toBe('2025-01');
  expect(options).toHaveLength(36);
});
