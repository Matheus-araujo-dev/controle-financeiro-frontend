import { test, expect, type Page } from '@playwright/test';

type Conta = { id: string; descricao: string; valorLiquido: number; statusCodigo: string; [campo: string]: unknown };

const conta = (id: string, descricao: string, valorLiquido: number, extra: Record<string, unknown> = {}): Conta => ({
  id, descricao, valorLiquido, valorPago: 0, statusCodigo: 'PENDENTE', dataVencimento: '2026-12-10', ehRecorrente: false,
  recebedorNome: 'Fornecedor', ehContaDaFatura: false, cartaoId: null, faturaCartaoId: null, ...extra
});

const pagina = <T,>(items: T[]) => ({ items, page: 1, pageSize: 200, totalItems: items.length, totalPages: 1 });

/** API de mentira: três contas em aberto, uma compra no cartão e a conta de uma fatura. */
async function simularApi(page: Page) {
  const contas: Conta[] = [
    conta('00000000-0000-0000-0000-00000000000a', 'Aluguel', 1200),
    conta('00000000-0000-0000-0000-00000000000b', 'Internet', 100.1),
    conta('00000000-0000-0000-0000-00000000000c', 'Condomínio', 450),
    conta('00000000-0000-0000-0000-00000000000d', 'Mercado no cartão', 80, { cartaoId: 'cartao-1', faturaCartaoId: 'fat-1' }),
    conta('00000000-0000-0000-0000-00000000000e', 'Fatura Nubank dezembro', 900, { ehContaDaFatura: true, cartaoId: 'cartao-1', faturaCartaoId: 'fat-1' })
  ];
  const pedidos: Array<{ ids: string[]; contaBancariaId: string; dataLiquidacao: string }> = [];
  // A primeira tentativa recusa a Internet; a segunda aceita.
  let recusarInternet = true;

  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api\/v1/, '');
    if (path === '/contas-pagar/liquidar-lote' && request.method() === 'POST') {
      const pedido = request.postDataJSON() as { ids: string[]; contaBancariaId: string; dataLiquidacao: string };
      pedidos.push(pedido);
      const itens = pedido.ids.map((id) => {
        const alvo = contas.find((c) => c.id === id)!;
        if (alvo.descricao === 'Internet' && recusarInternet) {
          return { id, sucesso: false, statusCodigo: null, valorLiquidado: null, erro: 'O período está fechado para esta data.' };
        }
        alvo.statusCodigo = 'LIQUIDADA';
        alvo.valorPago = alvo.valorLiquido;
        return { id, sucesso: true, statusCodigo: 'LIQUIDADA', valorLiquidado: alvo.valorLiquido, erro: null };
      });
      recusarInternet = false;
      const liquidadas = itens.filter((i) => i.sucesso).length;
      return route.fulfill({ json: { total: itens.length, liquidadas, falhas: itens.length - liquidadas, itens } });
    }
    if (path === '/contas-pagar') {
      return route.fulfill({ json: { ...pagina(contas), summary: { totalRegistros: contas.length, valorTotal: 0 } } });
    }
    if (path === '/contas-bancarias') {
      return route.fulfill({ json: pagina([
        { id: 'cb1', nome: 'Conta principal', banco: 'Banco Exemplo', ativo: true },
        { id: 'cb2', nome: 'Reserva', banco: 'Banco Exemplo', ativo: true }
      ]) });
    }
    if (path === '/formas-pagamento') {
      return route.fulfill({ json: pagina([{ id: 'fp1', nome: 'Pix', tipo: 'Pix', ativo: true }]) });
    }
    if (path === '/pessoas') return route.fulfill({ json: pagina([]) });
    return route.fallback();
  });
  return { pedidos };
}

async function entrar(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Usuário técnico').fill('e2e');
  await page.getByLabel('Nome de exibição').fill('Validação E2E');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/\/dashboard$/);
}

test('liquida várias contas de uma vez, mostra a falha parcial e tenta de novo só o que falhou', async ({ page }) => {
  const { pedidos } = await simularApi(page);
  await entrar(page);
  await page.goto('/contas-pagar');

  // Compra no cartão não entra no lote (é paga pela fatura); a conta da fatura entra.
  // No celular não há caixas: a seleção é por toque longo, com um botão "Selecionar …" para teclado.
  const celular = test.info().project.name.includes('mobile');
  const alvo = (nome: string) => celular
    ? page.getByRole('button', { name: new RegExp(`^Selecionar ${nome}`) })
    : page.getByRole('checkbox', { name: new RegExp(`Selecionar ${nome}`) });
  await expect(alvo('Aluguel')).toHaveCount(1);
  await expect(alvo('Mercado no cartão')).toHaveCount(0);
  await expect(alvo('Fatura Nubank dezembro')).toHaveCount(1);

  if (celular) {
    await alvo('Aluguel').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('selection-context-bar')).toContainText('1 selecionado');
    // No modo de seleção, tocar no card alterna.
    for (const nome of ['Internet', 'Condomínio']) {
      await page.locator('article').filter({ hasText: nome }).first().click({ position: { x: 20, y: 12 } });
    }
  } else {
    for (const nome of ['Aluguel', 'Internet', 'Condomínio']) await alvo(nome).check();
  }
  const barra = page.getByTestId('lote-bar');
  await expect(barra).toContainText('3 selecionadas');
  await expect(barra).toContainText(/R\$\s?1\.750,10/);
  await barra.getByRole('button', { name: /^(Pagar|Receber) \d+ contas?$/  }).click();

  const modal = page.getByRole('dialog');
  await expect(modal).toHaveAccessibleName('3 contas selecionadas');
  await expect(modal.getByTestId('lote-total')).toContainText(/R\$\s?1\.750,10/);
  await modal.getByRole('combobox', { name: 'Conta bancária' }).click();
  await page.getByRole('option', { name: /Conta principal/ }).click();
  await modal.getByRole('button', { name: /Liquidar 3 contas/ }).click();

  // Duas liquidadas, uma recusada: o motivo aparece e só ela continua selecionada.
  await expect(modal).toHaveAccessibleName('1 conta selecionada');
  await expect(modal).toContainText('2 contas foram liquidadas; 1 não foi.');
  await expect(modal.getByRole('list', { name: 'Contas selecionadas' })).toContainText('O período está fechado para esta data.');
  await expect(modal.getByRole('button', { name: 'Tentar de novo (1)' })).toBeVisible();
  expect(pedidos).toHaveLength(1);
  expect(pedidos[0].ids).toHaveLength(3);
  expect(pedidos[0].contaBancariaId).toBe('cb1');

  await modal.getByRole('button', { name: 'Tentar de novo (1)' }).click();
  await expect(modal).toHaveCount(0);
  expect(pedidos).toHaveLength(2);
  expect(pedidos[1].ids).toEqual(['00000000-0000-0000-0000-00000000000b']);
  await expect(page.getByTestId('lote-bar')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
});
