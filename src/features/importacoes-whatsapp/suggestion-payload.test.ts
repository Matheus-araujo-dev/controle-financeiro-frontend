import { parsePayload } from './suggestion-payload';

describe('parsePayload', () => {
  it('devolve o objeto do JSON e null para JSON inválido ou que não é objeto', () => {
    expect(parsePayload('{"descricao":"Mercado","valor":10}')).toEqual({ descricao: 'Mercado', valor: 10 });
    expect(parsePayload('não é json')).toBeNull();
    expect(parsePayload('[1,2]')).toBeNull();
  });

  it('parseia cada texto uma única vez', () => {
    const texto = '{"descricao":"Cache único","valor":1}';
    const spy = vi.spyOn(JSON, 'parse');
    const primeiro = parsePayload(texto);
    const segundo = parsePayload(texto);
    expect(segundo).toBe(primeiro);
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});
