import { App } from './app';
import { expect, test } from './fixtures';

test('the start screen loads at most 420 kB of scripts and does not wait for the rest', async ({
  page,
}) => {
  const html = await (await page.request.get('./')).text();
  const first = [...html.matchAll(/(?:src|href)="([^"]+\.js)"/g)]
    .map((m) => m[1])
    .filter((path) => path.includes('/assets/'));
  expect(first.length).toBeGreaterThan(0);
  let size = 0;
  for (const path of first) size += (await (await page.request.get(path)).body()).length;
  expect(size).toBeLessThanOrEqual(420_000);

  // A slow connection: the other scripts arrive only when the test lets them.
  let release = (): void => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/assets/*.js', async (route) => {
    if (!first.some((path) => route.request().url().endsWith(path))) await held;
    await route.continue();
  });
  const app = new App(page);
  await app.open();
  await page.getByRole('button', { name: 'Examples' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await app.newFile('Finite automaton');
  await expect(page.getByText('Loading')).toBeVisible();
  release();
  await app.addState(200, 200);
  await expect(app.state('q0')).toBeVisible();
});

test.describe('without a connection', () => {
  // The browser itself reports the lost scripts in the console.
  test.use({ failOnPageErrors: undefined });

  test('a screen that could not be loaded says so and can be loaded again', async ({ page }) => {
    const scripts = '**/assets/HelpScreen*.js';
    await page.route(scripts, (route) => route.abort());
    const app = new App(page);
    await app.open();
    await page.getByRole('link', { name: 'Help' }).click();
    await expect(page.getByRole('alert')).toContainText('This screen could not be loaded.');
    await page.unroute(scripts);
    await page.getByRole('button', { name: 'Load again' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Help');
  });

  test('a lost stylesheet can be loaded again too', async ({ page }) => {
    const styles = '**/assets/EditorScreen*.css';
    await page.route(styles, (route) => route.abort());
    const app = new App(page);
    await app.open();
    await app.newFile('Finite automaton');
    await expect(page.getByRole('alert')).toContainText('This screen could not be loaded.');
    await page.unroute(styles);
    await page.getByRole('button', { name: 'Load again' }).click();
    await app.addState(200, 200);
  });

  test('without the conversions the editor still works', async ({ page }) => {
    await page.route('**/assets/Conversions*.js', (route) => route.abort());
    const app = new App(page);
    await app.open();
    await page.waitForLoadState('networkidle');
    await app.newFile('Finite automaton');
    await app.addState(200, 200);
    await app.menu('Convert', 'NFA to DFA');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('This screen could not be loaded.');
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toHaveCount(0);
    await app.addState(400, 200);
  });
});

test('a screen that is already loaded opens without a pause', async ({ page }) => {
  await new App(page).open();
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => {
    new MutationObserver(() => {
      if (document.body.textContent?.includes('Loading…')) document.body.dataset.paused = 'yes';
    }).observe(document.body, { subtree: true, childList: true });
  });
  await page.getByRole('link', { name: 'Help' }).click();
  await expect(page.getByRole('heading', { name: 'Help', level: 1 })).toBeVisible();
  await expect(page.locator('body')).not.toHaveAttribute('data-paused');
});
