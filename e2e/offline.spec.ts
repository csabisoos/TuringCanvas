import { App } from './app';
import { expect, test } from './fixtures';
import { SCREENS } from './screens';

test.use({ serviceWorkers: 'allow' });

test('AC19 works offline after one visit', async ({ page, context }) => {
  const app = new App(page);
  await app.open();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (navigator.serviceWorker.controller) return;
    await new Promise((resolve) => {
      navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true });
    });
  });
  await context.setOffline(true);
  await page.reload();
  await app.newFile('Finite automaton');
  await app.addState(200, 200);
  await expect(app.state('q0')).toBeVisible();
  await expect(app.saveState()).toHaveText('Saved in this browser');
  expect(await page.evaluate(() => document.fonts.check('16px "PT Sans"'))).toBe(true);

  // The screens that are loaded on demand.
  for (const name of ['regex', 'grammar parse', 'conversion', 'pumping word', 'help', 'settings']) {
    await page.goto('./');
    await SCREENS[name](app);
    await expect(page.getByRole('main')).not.toBeEmpty();
    await expect(page.getByText('Loading')).toHaveCount(0);
  }
});

test('every icon the browser asks for exists', async ({ page }) => {
  await new App(page).open();
  const manifestLink = page.locator('link[rel=manifest]');
  await expect(manifestLink).toHaveCount(1);
  const icons = await page.evaluate(async () => {
    const size = async (url: string): Promise<string> => {
      const image = new Image();
      image.src = url;
      await image.decode();
      return `${String(image.naturalWidth)}x${String(image.naturalHeight)}`;
    };
    const { href } = document.querySelector<HTMLLinkElement>('link[rel=manifest]') ?? { href: '' };
    const manifest = (await (await fetch(href)).json()) as {
      start_url: string;
      icons: { src: string; sizes: string; purpose: string }[];
    };
    const start = new URL(manifest.start_url, href).href;
    const listed = await Promise.all(
      manifest.icons.map(async ({ src, sizes, purpose }) => ({
        purpose,
        sizes,
        real: await size(new URL(src, href).href),
      })),
    );
    const linked = await Promise.all(
      [...document.querySelectorAll<HTMLLinkElement>('link[rel*=icon]')].map((l) => size(l.href)),
    );
    return { start, listed, linked };
  });
  expect(icons.start).toBe(new URL('.', page.url()).href);
  expect(icons.listed.map((i) => i.purpose).sort()).toEqual(['any', 'any', 'maskable']);
  for (const { sizes, real } of icons.listed) expect(real).toBe(sizes);
  expect(icons.linked).toHaveLength(2);
  expect(icons.linked).toContain('180x180');
});
