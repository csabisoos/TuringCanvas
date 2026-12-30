import { expect, test } from './fixtures';

test('the start screen opens without errors', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('main')).toBeVisible();
});
