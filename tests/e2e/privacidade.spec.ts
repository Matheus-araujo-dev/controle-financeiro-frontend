import { test, expect, type Page } from '@playwright/test';

const ESPACO = 'Casa da Ana';

/** API de mentira: um espaço em que a pessoa é administradora, exportações e exclusão. */
async function simularApi(page: Page) {
  const chamadas = { exportacaoPessoal: 0, exportacaoEspaco: 0, exclusoes: [] as Array<{ confirmacao: string; idToken?: string }> };
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api\/v1/, '');
    if (path === '/familias/minha') {
      return route.fulfill({
        json: {
          id: 'fam1', nome: ESPACO, meuPapel: 'Administrador',
          membros: [{ id: 'm1', usuarioId: 'e2e', nome: 'Validação E2E', email: null, papel: 'Administrador', ativo: true }],
          convites: []
        }
      });
    }
    if (path === '/privacidade/exportacao') {
      chamadas.exportacaoPessoal += 1;
      return route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/json', 'content-disposition': 'attachment; filename="meus-dados-2026-12-14.json"' },
        body: JSON.stringify({ usuario: { nome: 'Validação E2E' } })
      });
    }
    if (path === '/privacidade/exportacao/familia') {
      chamadas.exportacaoEspaco += 1;
      return route.fulfill({
        status: 200,
        headers: { 'content-type': 'application/zip', 'content-disposition': 'attachment; filename="familia-2026-12-14.zip"' },
        body: Buffer.from('PK\u0003\u0004 exportacao de teste')
      });
    }
    if (path === '/privacidade/exclusao-familia' && request.method() === 'POST') {
      chamadas.exclusoes.push(request.postDataJSON() as { confirmacao: string; idToken?: string });
      return route.fulfill({ json: { mensagem: 'Espaço excluído.' } });
    }
    return route.fallback();
  });
  return chamadas;
}

async function entrar(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Usuário técnico').fill('e2e');
  await page.getByLabel('Nome de exibição').fill('Validação E2E');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/\/dashboard$/);
}

test('exporta os dados pessoais e os do espaço', async ({ page }) => {
  const chamadas = await simularApi(page);
  await entrar(page);
  await page.goto('/privacidade');
  await expect(page.getByTestId('privacidade-page')).toBeVisible();

  const pessoal = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Baixar meus dados (JSON)' }).click();
  expect((await pessoal).suggestedFilename()).toMatch(/^meus-dados-\d{4}-\d{2}-\d{2}\.json$/);

  const espaco = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Baixar dados do espaço (ZIP)' }).click();
  expect((await espaco).suggestedFilename()).toMatch(/^familia-\d{4}-\d{2}-\d{2}\.zip$/);

  expect(chamadas).toMatchObject({ exportacaoPessoal: 1, exportacaoEspaco: 1 });
  // O que é apagado, anonimizado e mantido fica explicado na própria página.
  await expect(page.getByRole('heading', { name: 'O que acontece em uma exclusão' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
});

test('excluir o espaço exige digitar o nome exato, apaga os dados locais e volta ao login', async ({ page }) => {
  const chamadas = await simularApi(page);
  await entrar(page);
  await page.goto('/privacidade');
  await page.evaluate(() => window.localStorage.setItem('rascunho-de-teste', 'valor'));

  await page.getByRole('button', { name: 'Excluir o espaço' }).click();
  const dialogo = page.getByRole('dialog');
  await expect(dialogo).toContainText(/não pode ser desfeit/i);
  const confirmar = dialogo.getByRole('button', { name: 'Excluir definitivamente' });
  await expect(confirmar).toBeDisabled();

  const campo = dialogo.getByRole('textbox');
  await campo.fill('casa da ana');
  await expect(confirmar).toBeDisabled();
  expect(chamadas.exclusoes).toHaveLength(0);

  await campo.fill(ESPACO);
  await expect(confirmar).toBeEnabled();
  await confirmar.click();

  await page.waitForURL(/\/login$/);
  expect(chamadas.exclusoes).toEqual([expect.objectContaining({ confirmacao: ESPACO })]);
  // Autenticação de desenvolvimento não usa o Google: nenhum id_token é enviado.
  expect(chamadas.exclusoes[0].idToken).toBeUndefined();
  expect(await page.evaluate(() => window.localStorage.getItem('rascunho-de-teste'))).toBeNull();
});

test('desistir da exclusão não chama o servidor', async ({ page }) => {
  const chamadas = await simularApi(page);
  await entrar(page);
  await page.goto('/privacidade');
  await page.getByRole('button', { name: 'Excluir o espaço' }).click();
  const dialogo = page.getByRole('dialog');
  await dialogo.getByRole('textbox').fill(ESPACO);
  await dialogo.getByRole('button', { name: /Cancelar|Desistir/ }).click();
  await expect(dialogo).toHaveCount(0);
  expect(chamadas.exclusoes).toHaveLength(0);
  await expect(page).toHaveURL(/\/privacidade$/);
});
