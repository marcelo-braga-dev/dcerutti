/** Menu lateral do painel (D-35, refeito em 29/11/2026): grupos com submenus, recolher com submenu flutuante e gaveta do celular. */
import { expect, test } from '@playwright/test';
import { entrar } from './ajuda';

test.describe('Menu lateral', () => {
  test('computador: grupos abrem os submenus, a página marcada, recolhe com submenu flutuante e lembra', async ({ page, isMobile }) => {
    test.skip(isMobile, 'A coluna é só do computador.');
    await page.setViewportSize({ width: 1440, height: 900 });
    await entrar(page, 'gestor@dcerutti.local');
    await page.goto('/painel');
    const menu = page.getByRole('navigation', { name: 'Painel' }).first();
    await expect(menu.getByRole('link', { name: /^Início/ })).toHaveAttribute('aria-current', 'page');
    for (const nome of ['Vendas', 'Clientes', 'Divulgação', 'Catálogo', 'Equipe', 'Configurações'])
      await expect(menu.getByRole('button', { name: new RegExp(`^${nome}`) })).toBeVisible();

    const vendas = menu.getByRole('button', { name: /^Vendas/ });
    if ((await vendas.getAttribute('aria-expanded')) === 'false') await vendas.click();
    await expect(vendas).toHaveAttribute('aria-expanded', 'true');
    await menu.getByRole('link', { name: /^Pedidos/ }).click();
    await expect(page).toHaveURL(/\/painel\/pedidos\/quadro$/);
    await expect(menu.getByRole('link', { name: /^Pedidos/ })).toHaveAttribute('aria-current', 'page');
    await menu.getByRole('link', { name: 'Histórico de vendas' }).click();
    await expect(page).toHaveURL(/\/painel\/vendas$/);
    await expect(menu.getByRole('link', { name: 'Histórico de vendas' })).toHaveAttribute('aria-current', 'page');
    // O grupo fecha e abre de novo; ao entrar numa página dele, abre sozinho.
    await vendas.click();
    await expect(vendas).toHaveAttribute('aria-expanded', 'false');
    await expect(menu.getByRole('link', { name: 'Histórico de vendas' })).toHaveCount(0);

    // Configurações reúne geral, pagamento online e identidade visual.
    await menu.getByRole('button', { name: /^Configurações/ }).click();
    await menu.getByRole('link', { name: 'Pagamento online', exact: true }).click();
    await expect(page).toHaveURL(/\/painel\/configuracoes\/pagamento$/);
    await expect(menu.getByRole('button', { name: /^Configurações/ })).toHaveAttribute('aria-expanded', 'true');
    await expect(menu.getByRole('link', { name: 'Pagamento online', exact: true })).toHaveAttribute('aria-current', 'page');

    await page.getByRole('button', { name: 'Recolher o menu' }).click();
    await expect(page.getByRole('button', { name: 'Expandir o menu' })).toBeVisible();
    const largura = async () => (await page.locator('aside').boundingBox())!.width;
    await expect.poll(largura).toBe(76);
    // Recolhido: o ícone do grupo abre o submenu flutuante.
    await menu.getByRole('button', { name: 'Vendas' }).click();
    const flutuante = page.getByRole('navigation', { name: 'Submenu de Vendas' });
    await flutuante.getByRole('link', { name: 'Resultados e lucro' }).click();
    await expect(page).toHaveURL(/\/painel\/resultados$/);
    await expect(flutuante).toBeHidden();

    // Lembra sem piscar: já vem recolhido do servidor.
    const html = await (await page.request.get('/painel/pedidos')).text();
    expect(html).toContain('data-recolhido="true"');
    await page.reload();
    expect(await largura()).toBe(76);
    await page.getByRole('button', { name: 'Expandir o menu' }).click();
    await expect.poll(largura).toBe(256);
  });

  test('vendedora vê só o dia a dia; grupos da gestão não aparecem', async ({ page, isMobile }) => {
    test.skip(isMobile, 'A coluna é só do computador.');
    await page.setViewportSize({ width: 1440, height: 900 });
    await entrar(page, 'ana@dcerutti.local');
    await page.goto('/painel/clientes');
    const menu = page.getByRole('navigation', { name: 'Painel' }).first();
    await expect(menu.getByRole('link', { name: /^Meus clientes/ })).toHaveAttribute('aria-current', 'page');
    for (const nome of ['Catálogo', 'Equipe', 'Configurações']) expect(await menu.getByRole('button', { name: new RegExp(`^${nome}`) }).count()).toBe(0);
    expect(await menu.getByRole('link', { name: 'Resultados e lucro' }).count()).toBe(0);
    await menu.getByRole('link', { name: 'Interesse na loja' }).click();
    await expect(page).toHaveURL(/\/painel\/interesse$/);
  });

  test('rodapé fica à vista em tela baixa', async ({ page, isMobile }) => {
    test.skip(isMobile, 'A coluna é só do computador.');
    await page.setViewportSize({ width: 1280, height: 560 });
    await entrar(page, 'gestor@dcerutti.local');
    await page.goto('/painel');
    const sair = page.locator('aside').getByRole('button', { name: 'Sair' });
    await expect(sair).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test('celular: gaveta abre, fecha com Esc e ao trocar de página', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await entrar(page, 'ana@dcerutti.local');
    await page.goto('/painel');
    await expect(page.locator('aside')).toBeHidden();
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    const gaveta = page.getByRole('dialog', { name: 'Menu do painel' });
    await expect(gaveta).toBeVisible();
    await expect(gaveta.getByRole('button', { name: 'Fechar', exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(gaveta).toBeHidden();
    await expect(page.getByRole('button', { name: 'Menu', exact: true })).toBeFocused();
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    const vendas = gaveta.getByRole('button', { name: /^Vendas/ });
    if ((await vendas.getAttribute('aria-expanded')) === 'false') await vendas.click();
    await gaveta.getByRole('link', { name: /^Pedidos/ }).click();
    await expect(page).toHaveURL(/\/painel\/pedidos/);
    await expect(gaveta).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
});
