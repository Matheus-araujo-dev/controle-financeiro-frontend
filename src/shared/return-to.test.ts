import { readReturnTo, returnToState } from './return-to';

describe('return-to', () => {
  it('monta o estado com caminho e query', () => {
    expect(returnToState({ pathname: '/faturas/1', search: '?itensPagina=2' })).toEqual({ returnTo: '/faturas/1?itensPagina=2' });
  });

  it('só aceita caminhos internos', () => {
    expect(readReturnTo({ returnTo: '/faturas/1?x=1' })).toBe('/faturas/1?x=1');
    expect(readReturnTo({ returnTo: '//evil.com' })).toBeUndefined();
    expect(readReturnTo({ returnTo: 'https://evil.com' })).toBeUndefined();
    expect(readReturnTo({ returnTo: 1 })).toBeUndefined();
    expect(readReturnTo(null)).toBeUndefined();
    expect(readReturnTo('x')).toBeUndefined();
  });
});
