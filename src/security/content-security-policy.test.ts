import { buildContentSecurityPolicy } from './content-security-policy';
import workerScript from '../../public/clear-api-cache.js?raw';
import vm from 'node:vm';

const directive = (csp: string, name: string) => csp.match(new RegExp(`${name} [^;]+`))?.[0] ?? '';

it('restricts production to the configured API without eval or local connections', () => {
  const csp = buildContentSecurityPolicy(false, 'https://api.example.com/api/v1');
  expect(directive(csp, 'connect-src')).toBe("connect-src 'self' https://api.example.com");
  expect(csp).not.toMatch(/unsafe-eval|localhost|127\.0\.0\.1|\*\.up\.railway/);
  expect(csp.match(/script-src[^;]+/)?.[0]).not.toContain('unsafe-inline');
});
it('permits local Vite connections only during development', () => {
  expect(buildContentSecurityPolicy(true)).toContain('ws://localhost:*');
  expect(buildContentSecurityPolicy(false)).not.toContain('localhost');
});
it('deletes the legacy API cache when the worker activates', async () => {
  const remove = vi.fn().mockResolvedValue(true);
  let activate!: (event: { waitUntil: (promise: Promise<unknown>) => void }) => void;
  vm.runInNewContext(workerScript, {
    self: { addEventListener: (_name: string, callback: typeof activate) => { activate = callback; }, caches: { delete: remove } },
  });
  let completion!: Promise<unknown>;
  activate({ waitUntil: (promise) => { completion = promise; } });
  await completion;
  expect(remove).toHaveBeenCalledWith('api-cache');
});


it('permits the inline React Refresh preamble only in development', () => {
  expect(buildContentSecurityPolicy(true).match(/script-src[^;]+/)?.[0]).toContain("'unsafe-inline'");
  expect(buildContentSecurityPolicy(false).match(/script-src[^;]+/)?.[0]).not.toContain("'unsafe-inline'");
  expect(buildContentSecurityPolicy(true)).not.toContain("'unsafe-eval'");
});

it('não libera o Google em nenhuma diretiva: o login é redirect de página inteira (SEG-06)', () => {
  const csp = buildContentSecurityPolicy(false, 'https://api.example.com/api/v1');
  expect(csp).not.toContain('accounts.google.com');
  expect(directive(csp, 'frame-src')).toBe("frame-src 'none'");
  expect(directive(csp, 'form-action')).toBe("form-action 'self'");
});

it('restringe img-src ao app, à API e aos avatares do Google, sem https: genérico (SEG-06)', () => {
  const img = directive(buildContentSecurityPolicy(false, 'https://api.example.com/api/v1'), 'img-src');
  expect(img).toBe("img-src 'self' data: blob: https://api.example.com https://*.googleusercontent.com");
  expect(img.split(' ')).not.toContain('https:');
});

it('aceita API same-origin por rewrite (VITE_API_BASE_URL relativa) sem lançar (ARQ-01)', () => {
  const csp = buildContentSecurityPolicy(false, '/api/v1');
  expect(directive(csp, 'connect-src')).toBe("connect-src 'self'");
  expect(directive(csp, 'img-src')).toBe("img-src 'self' data: blob: https://*.googleusercontent.com");
});
