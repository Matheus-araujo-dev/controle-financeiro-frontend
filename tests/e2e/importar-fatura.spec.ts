import { test, expect } from '@playwright/test';
import { PDF, entrar, mockFaturaComDocumento, mockImportacao, type EstadoImportacao } from './importar-fatura.fixtures';

test('importa a fatura, revisa a tela já preenchida e confirma com um pedido só', async ({ page }) => {
  const estado: EstadoImportacao = { rascunhos: 0, consultas: 0 };
  await mockImportacao(page, estado);
  await entrar(page);
  await page.goto('/faturas');

  // Uma entrada só, sem campos antes do envio.
  await expect(page.getByRole('button', { name: /Importar fatura/ })).toBeVisible();
  await page.getByLabel('Arquivos da fatura').setInputFiles(PDF);

  // Processamento acompanhado por etapa e navegação direta para a revisão.
  await page.waitForURL(/\/faturas\/fat1\/conciliar\?sessao=sess1$/, { timeout: 20_000 });
  expect(estado.consultas).toBeGreaterThanOrEqual(4);
  await expect(page.getByRole('heading', { name: 'nubank-abril.pdf' })).toBeVisible();

  // Itens chegam preenchidos: memória, sugestão por IA e vínculo claro já estão prontos.
  await expect(page.getByRole('button', { name: /Prontos\s*4/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Faltam dados\s*1/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /Prontos\s*4/ }).click();
  await expect(page.getByText('Memória · 95%')).toBeVisible();
  await expect(page.getByText('IA · 82%').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
  // Rodapé de confirmação compacto: não esconde a lista, nem no celular.
  const rodape = await page.getByRole('region', { name: 'Confirmação' }).boundingBox();
  expect(rodape!.height).toBeLessThanOrEqual(72);

  // O único item sem dados é resolvido ignorando; a gravação automática do rascunho acontece sozinha.
  await page.getByRole('button', { name: /Faltam dados\s*1/ }).click();
  // Item que ainda não pode ser confirmado não aparece marcado.
  await expect(page.getByRole('checkbox', { name: 'Incluir LOJA DESCONHECIDA 123 na confirmação' })).not.toBeChecked();
  await page.getByRole('button', { name: /LOJA DESCONHECIDA 123/ }).click();
  await page.getByLabel('Destino de LOJA DESCONHECIDA 123').click();
  await page.getByRole('option', { name: 'Ignorar item' }).click();
  await expect(page.getByRole('button', { name: /Prontos\s*5/ })).toBeVisible();
  await expect(page.getByText('Rascunho salvo')).toBeVisible({ timeout: 10_000 });
  expect(estado.rascunhos).toBeGreaterThanOrEqual(1);

  // Um clique confirma tudo, num pedido só.
  await page.getByRole('button', { name: 'Confirmar 5 itens' }).click();
  await page.waitForURL(/\/faturas\/fat1$/);
  const lote = estado.lote as { itens: { itemId: string; acao: string; criar?: { pagadorId: string; rateios: { contaGerencialId: string }[] } }[] };
  expect(lote.itens.map((i) => `${i.itemId}:${i.acao}`)).toEqual(['i1:criar', 'i2:vincular', 'i3:criar', 'i4:criar', 'i5:ignorar']);
  // Pagador padrão do cartão e conta gerencial sugerida chegaram ao pedido sem digitação.
  expect(lote.itens[2].criar?.pagadorId).toBe('pag1');
  expect(lote.itens[2].criar?.rateios[0].contaGerencialId).toBe('cg3');
});

test('a fatura vale o total do PDF desde o processamento e mostra o quanto já foi conferido', async ({ page }) => {
  await mockImportacao(page, { rascunhos: 0, consultas: 0 });
  await mockFaturaComDocumento(page);
  await entrar(page);
  await page.goto('/faturas');
  await expect(page.getByTestId('fatura-conferencia').first()).toHaveText(/(conferido )?R\$\s?1\.250,40 de R\$\s?4\.012,35( conferido)?/);

  await page.goto('/faturas/fat1');
  await expect(page.getByText('Total da fatura (PDF)')).toBeVisible();
  await expect(page.getByTestId('fatura-conferencia')).toHaveText(/conferido R\$\s?1\.250,40 de R\$\s?4\.012,35/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
});
