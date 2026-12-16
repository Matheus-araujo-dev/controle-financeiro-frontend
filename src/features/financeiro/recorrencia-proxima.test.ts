import { mesProximaOcorrencia } from './RecurrenceListPage';

describe('mesProximaOcorrencia', () => {
  const hoje = new Date(2026, 11, 16);
  it('dia ainda por vir no mês fica no mês atual; já passado vai para o seguinte (virando o ano)', () => {
    expect(mesProximaOcorrencia({ diaOrdemMensal: 20, dataInicio: '2025-01-01' }, hoje)).toBe('2026-12');
    expect(mesProximaOcorrencia({ diaOrdemMensal: 5, dataInicio: '2025-01-01' }, hoje)).toBe('2027-01');
  });
  it('não começa antes do início', () => {
    expect(mesProximaOcorrencia({ diaOrdemMensal: 10, dataInicio: '2027-03-01' }, hoje)).toBe('2027-03');
  });
});
