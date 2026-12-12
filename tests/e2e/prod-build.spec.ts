import { test, expect } from '@playwright/test';

// Roda só no projeto `prod-preview` (E2E_PREVIEW=1): o artefato de `npm run build` servido por `vite preview`.

test('o build de produção abre sem violações de CSP e registra o service worker', async ({ page }) => {
  const violations: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && /Content Security Policy/i.test(message.text())) violations.push(message.text());
  });

  await page.goto('/login');
  await expect(page.locator('#root')).not.toBeEmpty();

  const scope = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    return registration.scope;
  });
  expect(scope).toMatch(/\/$/);
  expect(violations).toEqual([]);
});

test('o precache do service worker deixa de fora os chunks pesados de rota', async ({ request }) => {
  const response = await request.get('/sw.js');
  expect(response.ok()).toBe(true);
  const sw = await response.text();
  expect(sw).toContain('index.html');
  expect(sw).not.toMatch(/assets\/RelatoriosPage-[\w-]+\.js/);
  expect(sw).not.toMatch(/assets\/AgenteChatPage-[\w-]+\.js/);
});
