import { expect, test } from './fixtures';

test('the theme is chosen in the settings and is there from the first paint', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('link', { name: 'Settings' }).click();
  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-theme', 'light');
  await page.getByLabel('Theme').selectOption('Dark');
  await expect(root).toHaveAttribute('data-theme', 'dark');

  // Without the app's own code only the page itself can set the theme.
  await page.route('**/assets/*.js', (route) =>
    route.fulfill({ body: '', contentType: 'text/javascript' }),
  );
  await page.reload();
  await expect(root).toHaveAttribute('data-theme', 'dark');
});

test('the system theme follows the operating system while the app is open', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('./');
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByLabel('Theme').selectOption('Same as the system');
  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(root).toHaveAttribute('data-theme', 'light');
});

test('two tabs do not undo each other’s settings', async ({ page, context }) => {
  await page.goto('./#/settings');
  const other = await context.newPage();
  await other.goto('./#/settings');
  await page.getByLabel('Theme').selectOption('Dark');
  await other.getByLabel(/grid/i).check();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('meta[name=theme-color]')).toHaveAttribute('content', '#131b21');
});
