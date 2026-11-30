import { expect, type Page } from '@playwright/test';

export const SENHA = process.env.SEED_SENHA ?? '';
if (!SENHA) throw new Error('Defina SEED_SENHA (a mesma usada no npm run db:seed) para rodar os testes ponta a ponta.');

export async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.fill('input[name=email]', email);
  await page.fill('input[name=senha]', SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).not.toHaveURL(/\/entrar/);
}

/** Abre um produto disponível da categoria e devolve a referência e o estoque do tamanho escolhido. */
export async function adicionarPeca(page: Page, categoria: string) {
  await page.goto(`/catalogo?estoque=disponiveis&categoria=${categoria}`);
  await page.locator('a[href^="/produto/"]').first().click();
  await expect(page).toHaveURL(/\/produto\//);
  const referencia = decodeURIComponent(page.url().split('/produto/')[1]);
  const tamanho = page.locator('[role=radio]:not([disabled])').first();
  const nomeTamanho = (await tamanho.textContent())!.trim();
  await tamanho.click();
  const estoque = Number((await page.getByText(/em estoque$/).textContent())!.match(/\d+/)![0]);
  await page.getByRole('button', { name: 'Adicionar à sacola' }).click();
  await expect(page.getByText('adicionado à sacola')).toBeVisible();
  return { referencia, tamanho: nomeTamanho, estoque };
}

/** Estoque disponível exibido na página do produto para um tamanho (0 se esgotado). */
export async function estoqueNaLoja(page: Page, referencia: string, tamanho: string) {
  await page.goto(`/produto/${referencia}`);
  // Com 1 unidade, o nome do botão ganha "Última peça" (a bolinha só aparece fora do tamanho escolhido).
  const botao = page.getByRole('radio', { name: new RegExp(`^${tamanho}( Última peça)?$`) });
  if (await botao.isDisabled()) return 0;
  await botao.click();
  return Number((await page.getByText(/em estoque$/).textContent())!.match(/\d+/)![0]);
}

export async function enviarDaSacola(page: Page, botao: RegExp) {
  const popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: botao }).click();
  const aba = await popup;
  await aba.close();
  await expect(page.getByText(/^(Pedido|Condicional) registrado$/)).toBeVisible();
  return (await page.getByTestId('codigo-pedido').textContent())!.trim();
}

/** Confirma na janela de confirmação do sistema (no lugar do window.confirm do navegador). */
export async function confirmarNaTela(page: Page) {
  await page.getByRole('alertdialog').locator('[data-confirmar]').click();
}

/**
 * Entrega no checkout da sacola (docs/31): usa CEP e endereço digitados (troca o endereço salvo, se houver).
 * O ViaCEP fica bloqueado no teste (não depende da internet): os campos são preenchidos à mão.
 */
export async function preencherEntrega(page: Page, cep: string) {
  await page.route('https://viacep.com.br/**', r => r.abort());
  const trocar = page.getByRole('button', { name: 'Trocar' });
  if (await trocar.isVisible().catch(() => false)) await trocar.click();
  await page.fill('input[name=cep]', cep);
  await page.fill('input[name=rua]', 'Rua do Teste');
  await page.fill('input[name=numero]', '10');
  await page.fill('input[name=bairro]', 'Centro');
  await page.fill('input[name=cidade]', 'Maravilha/SC');
}
