import { paraForm, rotuloAntecedencia, validarAlertas } from './alertas-form';

const tipo = { tipo: 'X', nome: 'X', descricao: '', usaAntecedencia: true, ativo: true, push: false, email: false, tela: true, antecedenciasDias: [0] };

describe('alertas-form', () => {
  it('rótulos de antecedência', () => {
    expect(rotuloAntecedencia(0)).toBe('Hoje');
    expect(rotuloAntecedencia(1)).toBe('Amanhã');
    expect(rotuloAntecedencia(5)).toBe('5 dias antes');
  });

  it('valida horários, canais, antecedências e e-mail', () => {
    const base = { emailDestinatario: '', horariosEnvio: ['07:00'], fusoHorario: 'America/Sao_Paulo', tipos: [tipo] };
    expect(validarAlertas(base)).toEqual({});
    expect(validarAlertas({ ...base, horariosEnvio: ['7h'] }).horariosEnvio?.[0]).toContain('Horário inválido');
    expect(validarAlertas({ ...base, horariosEnvio: Array.from({ length: 9 }, (_, i) => `0${i}:00`) }).horariosEnvio?.[0]).toContain('no máximo');
    expect(validarAlertas({ ...base, emailDestinatario: 'x' }).emailDestinatario).toBeDefined();
    expect(validarAlertas({ ...base, tipos: [{ ...tipo, tela: false }] })['tipos[0].canais']).toBeDefined();
    expect(validarAlertas({ ...base, tipos: [{ ...tipo, antecedenciasDias: [] }] })['tipos[0].antecedenciasDias']).toBeDefined();
    expect(validarAlertas({ ...base, tipos: [{ ...tipo, email: true }] }).emailDestinatario).toBeDefined();
  });

  it('paraForm copia sem compartilhar referências', () => {
    const original = { emailDestinatario: null, horariosEnvio: ['07:00'], fusoHorario: 'UTC', personalizado: false, tipos: [tipo] };
    const form = paraForm(original);
    form.tipos[0].antecedenciasDias.push(9);
    expect(original.tipos[0].antecedenciasDias).toEqual([0]);
    expect(form.emailDestinatario).toBe('');
  });
});
