import { mascararTelefone, somenteDigitosTelefone } from './telefone';

describe('máscara de telefone (S30)', () => {
  it('formata números do Brasil conforme a digitação', () => {
    expect(mascararTelefone('')).toBe('');
    expect(mascararTelefone(null)).toBe('');
    expect(mascararTelefone('5')).toBe('+5');
    expect(mascararTelefone('55')).toBe('+55');
    expect(mascararTelefone('553')).toBe('+55 (3');
    expect(mascararTelefone('5531')).toBe('+55 (31');
    expect(mascararTelefone('55319999')).toBe('+55 (31) 9999');
    expect(mascararTelefone('553133334444')).toBe('+55 (31) 3333-4444');
    expect(mascararTelefone('5531999998888')).toBe('+55 (31) 99999-8888');
  });

  it('aceita o que já vem mascarado e não inventa formato para outros países', () => {
    expect(mascararTelefone('+55 (31) 99999-8888')).toBe('+55 (31) 99999-8888');
    expect(mascararTelefone('351912345678')).toBe('+351912345678');
    expect(mascararTelefone('55319999988887')).toBe('+55319999988887');
  });

  it('envia só os dígitos, com no máximo 15', () => {
    expect(somenteDigitosTelefone('+55 (31) 99999-8888')).toBe('5531999998888');
    expect(somenteDigitosTelefone('1234567890123456789')).toHaveLength(15);
  });
});
