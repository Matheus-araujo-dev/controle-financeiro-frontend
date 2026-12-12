import { assertDeployApiBaseUrl } from './build-env';

describe('assertDeployApiBaseUrl (SEG-05)', () => {
  it('não exige a variável fora do build de produção (CI, máquina local, preview)', () => {
    expect(() => assertDeployApiBaseUrl({})).not.toThrow();
    expect(() => assertDeployApiBaseUrl({ VERCEL: '1', VERCEL_ENV: 'preview' })).not.toThrow();
  });

  it('falha o build de produção da Vercel sem VITE_API_BASE_URL', () => {
    expect(() => assertDeployApiBaseUrl({ VERCEL_ENV: 'production' })).toThrow(/VITE_API_BASE_URL é obrigatória/);
    expect(() => assertDeployApiBaseUrl({ VERCEL_ENV: 'production', VITE_API_BASE_URL: '  ' })).toThrow(/obrigatória/);
  });

  it('exige URL absoluta https', () => {
    expect(() => assertDeployApiBaseUrl({ REQUIRE_API_BASE_URL: 'true', VITE_API_BASE_URL: '/api/v1' })).toThrow(/inválida/);
    expect(() => assertDeployApiBaseUrl({ VERCEL_ENV: 'production', VITE_API_BASE_URL: 'http://api.exemplo.com/api/v1' })).toThrow(/https/);
    expect(() => assertDeployApiBaseUrl({ VERCEL_ENV: 'production', VITE_API_BASE_URL: 'https://api.exemplo.com/api/v1' })).not.toThrow();
  });
});
