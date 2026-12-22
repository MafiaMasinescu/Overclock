import { expect, test } from '@playwright/test';

test('the developer panel jumps to a Chapter 6 generation and the game runs there', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/?dev=1');
  const panel = page.getByRole('complementary', { name: 'Dezvoltator' });
  const value = (label: string) => panel.getByRole('row', { name: label }).getByRole('cell');
  await expect(value('Generație')).toContainText('ch0-g1');

  await panel.getByLabel('Generație').selectOption('ch6-g1');
  await panel.getByRole('button', { name: 'Sari', exact: true }).click();
  await expect(value('Generație')).toContainText('ch6-g1');
  await expect(value('Numerar')).toHaveText('$40.000.000');

  const date = await value('Data').innerText();
  await panel.getByRole('button', { name: '100×' }).click();
  await expect(value('Data')).not.toHaveText(date);
  expect(errors).toEqual([]);
});
