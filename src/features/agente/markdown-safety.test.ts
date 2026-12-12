import { resolveApiUrl, resolveSafeImageSrc } from './markdown-safety';

const API = 'https://api.example.com/api/v1';

describe('markdown do agente (SEG-04)', () => {
  it('aceita arquivos da própria API, relativos ou absolutos', () => {
    expect(resolveSafeImageSrc('/api/v1/agente/arquivos/1/grafico.png', API)).toBe('https://api.example.com/api/v1/agente/arquivos/1/grafico.png');
    expect(resolveSafeImageSrc('https://api.example.com/api/v1/agente/arquivos/1/a.png', API)).toBe('https://api.example.com/api/v1/agente/arquivos/1/a.png');
  });

  it('aceita imagem embutida em data: de tipos raster', () => {
    expect(resolveSafeImageSrc('data:image/png;base64,iVBORw0KGgo=', API)).toBe('data:image/png;base64,iVBORw0KGgo=');
    expect(resolveSafeImageSrc('data:image/svg+xml;base64,PHN2Zz4=', API)).toBeNull();
    expect(resolveSafeImageSrc('data:text/html;base64,PGh0bWw+', API)).toBeNull();
  });

  it('bloqueia imagens de outros hosts (exfiltração por GET automático)', () => {
    expect(resolveSafeImageSrc('https://atacante.example/p?d=saldo-1234', API)).toBeNull();
    expect(resolveSafeImageSrc('//atacante.example/p.png', API)).toBeNull();
    expect(resolveSafeImageSrc('https://api.example.com.atacante.example/x.png', API)).toBeNull();
    expect(resolveSafeImageSrc('https://user:pw@api.example.com/api/v1/x.png', API)).toBeNull();
  });

  it('bloqueia esquemas que não sejam http(s) em links', () => {
    expect(resolveApiUrl('javascript:alert(1)', API)).toBeNull();
    expect(resolveApiUrl('', API)).toBeNull();
    expect(resolveApiUrl('https://outro.example/', API)).toBeNull();
  });

  it('usa a origem da página quando a API é relativa', () => {
    expect(resolveApiUrl('/api/v1/agente/arquivos/x.csv', '/api/v1')).toBe(`${window.location.origin}/api/v1/agente/arquivos/x.csv`);
  });
});
