import { App } from './app';
import { expect, test } from './fixtures';

test('text that is no grammar is reported', async ({ page }) => {
  await new App(page).open();
  await page.getByRole('button', { name: 'Grammar (CFG)', exact: true }).click();
  const field = page.getByRole('textbox');
  await field.fill('S -> aS | b\nhello');
  await expect(page.getByRole('alert')).toContainText(
    'Line 2 has no arrow. Write a rule like S -> aS | b.',
  );
  await field.fill('S -> aS | b');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('a conflict in the LL(1) table is not a rejection', async ({ page }) => {
  await new App(page).open();
  await page.getByRole('button', { name: 'Grammar (CFG)', exact: true }).click();
  await page.getByRole('textbox').fill('S -> aS | a');
  await page.getByRole('button', { name: 'LL(1) Parser' }).click();
  await page.getByRole('textbox').fill('a');
  await expect(page.getByRole('status')).toHaveText(
    'The table has 2 entries for S and a, so LL(1) cannot decide.',
  );
});
