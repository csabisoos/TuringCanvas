import { App } from './app';
import { expect, test } from './fixtures';

test('the theme is chosen in the settings and is there from the first paint', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('link', { name: 'Settings' }).click();
  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-theme', 'light');
  await page.getByRole('radio', { name: 'Dark' }).check();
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
  await page.getByRole('radio', { name: 'Same as the system' }).check();
  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(root).toHaveAttribute('data-theme', 'light');
});

test('two tabs do not undo each other’s settings', async ({ page, context }) => {
  await page.goto('./#/settings');
  const other = await context.newPage();
  await other.goto('./#/settings');
  await page.getByRole('radio', { name: 'Dark' }).check();
  await other.getByLabel(/grid/i).check();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('meta[name=theme-color]')).toHaveAttribute('content', '#131b21');
});

test('every setting changes what it names and survives a reload', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(200, 200);
  await app.connect('q0', 'q0', 'a');
  await expect(page.locator('.react-flow__background')).toHaveCount(0);
  await expect(app.saveState()).toHaveText('Saved in this browser');
  await page.getByRole('link', { name: 'TuringCanvas' }).click();
  await page.getByRole('link', { name: 'Settings' }).click();
  const colour = (): Promise<string> =>
    page.evaluate(
      () =>
        getComputedStyle(document.querySelector('main')?.parentElement ?? document.body)
          .backgroundColor,
    );
  const light = await colour();
  await page.getByRole('radio', { name: 'Dark' }).check();
  await expect.poll(colour).not.toBe(light);
  await page.getByRole('checkbox', { name: 'Show grid points' }).check();
  await page.getByRole('radio', { name: 'Fast' }).check();
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Fast' })).toBeChecked();

  await page.getByRole('link', { name: 'TuringCanvas' }).click();
  await app.openRecent('Untitled');
  await expect(page.locator('.react-flow__background')).toBeVisible();
  await app.stepThrough('a'.repeat(6));
  const started = Date.now();
  await page.getByRole('button', { name: 'Play' }).click();
  await expect(app.result()).not.toBeEmpty();
  expect(Date.now() - started).toBeLessThan(6 * 600);
});

test('all files can be deleted, after a question with their number', async ({ page }) => {
  const app = new App(page);
  await app.open();
  for (const x of [200, 300]) {
    await app.newFile('Finite automaton');
    await app.addState(x, 200);
    await expect(app.saveState()).toHaveText('Saved in this browser');
    await page.getByRole('link', { name: 'TuringCanvas' }).click();
  }
  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByText(/^2 files, \d+ KB$/)).toBeVisible();
  await page.getByRole('button', { name: 'Delete all files' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete 2 files?' });
  await expect(dialog).toContainText('This cannot be undone.');
  await dialog.getByRole('button', { name: 'Keep files' }).click();
  await expect(page.getByText(/^2 files/)).toBeVisible();
  await page.getByRole('button', { name: 'Delete all files' }).click();
  await dialog.getByRole('button', { name: 'Delete 2 files' }).click();
  await expect(page.getByText('No files')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Files in this browser' })).toBeFocused();
  // The way back leads through the start screen to the last file.
  await page.goBack();
  await page.goBack();
  await expect(page.getByText('This file is not in this browser')).toBeVisible();
  await page.getByRole('link', { name: 'TuringCanvas' }).click();
  await expect(page.getByRole('region', { name: 'Recent' })).toContainText(
    'Your files will appear here.',
  );
});
