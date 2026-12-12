import { calcularCompetenciaFatura, distribuirParcelas } from './parcelas-cartao';

describe('calcularCompetenciaFatura', () => {
  it('não pula nem repete competência em compra no dia 31 (BUG-46)', () => {
    const competencias = [0, 1, 2, 3].map((i) => calcularCompetenciaFatura('2026-01-31', 25, 5, i)?.competencia);
    expect(competencias).toEqual(['2026-02', '2026-03', '2026-04', '2026-05']);
  });

  it('compra até o fechamento cai na fatura do próprio mês e avança ano', () => {
    expect(calcularCompetenciaFatura('2026-11-10', 25, 5, 0)).toEqual({ competencia: '2026-11', vencimento: '2026-12-05' });
    expect(calcularCompetenciaFatura('2026-11-10', 25, 5, 2)?.competencia).toBe('2027-01');
  });

  it('ajusta vencimento para o último dia do mês quando necessário', () => {
    expect(calcularCompetenciaFatura('2026-01-10', 20, 31, 1)).toEqual({ competencia: '2026-02', vencimento: '2026-02-28' });
  });

  it('devolve null para data inválida', () => {
    expect(calcularCompetenciaFatura('', 10, 20)).toBeNull();
  });
});

describe('distribuirParcelas', () => {
  it('fecha os centavos na última parcela', () => {
    expect(distribuirParcelas(100, 3)).toEqual([33.33, 33.33, 33.34]);
    expect(distribuirParcelas(100, 0)).toEqual([]);
  });
});
