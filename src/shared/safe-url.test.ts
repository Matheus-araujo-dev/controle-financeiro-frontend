import { isSafeHttpUrl, toSafeHttpUrl } from './safe-url';

describe('safe-url (SEG-07)', () => {
  it.each(['https://loja.com/produto?id=1', 'http://exemplo.com', '  https://a.b  '])('aceita %s', (value) => {
    expect(isSafeHttpUrl(value)).toBe(true);
  });

  it.each(['javascript:alert(1)', 'JAVASCRIPT:alert(1)', 'data:text/html,<b>x</b>', 'vbscript:x', 'ftp://host/arq', 'loja.com', '', null, undefined])('recusa %s', (value) => {
    expect(toSafeHttpUrl(value)).toBeNull();
  });
});
