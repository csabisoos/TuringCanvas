import { readFile, writeFile } from 'node:fs/promises';
import type { Download, Page } from '@playwright/test';
import { App } from './app';
import { expect, test } from './fixtures';

const NAME = 'a<b&c';

/** What a picture shows, as the browser sees it. */
const look = async (
  page: Page,
  download: Download,
  type: string,
): Promise<{ width: number; corner: number[]; dark: number }> => {
  const base64 = (await readFile(await download.path())).toString('base64');
  return page.evaluate(
    async ([data, mime]) => {
      const image = new Image();
      image.src = `data:${mime};base64,${data}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d');
      context?.drawImage(image, 0, 0);
      const pixels = context?.getImageData(0, 0, canvas.width, canvas.height).data ?? [];
      let dark = 0;
      for (let i = 0; i < pixels.length; i += 4) if (pixels[i] < 100) dark++;
      return { width: image.naturalWidth, corner: [...pixels.slice(0, 4)], dark };
    },
    [base64, type],
  );
};

const save = async (app: App, page: Page, item: string): Promise<Download> => {
  const download = page.waitForEvent('download');
  await app.menu('File', item);
  return download;
};

for (const theme of ['Light', 'Dark']) {
  test(`AC16 SVG and PNG open as pictures on white, from the theme ${theme}`, async ({ page }) => {
    const app = new App(page);
    await page.goto('./#/settings');
    await page.getByRole('radio', { name: theme, exact: true }).check();
    await page.getByRole('link', { name: 'TuringCanvas' }).click();
    await app.newFile('Finite automaton');
    await app.addState(200, 200);
    await app.connect('q0', 'q0', 'a, b, c, d, e, f');
    await app.renameState('q0', NAME);

    const svg = await save(app, page, 'Export image (SVG)');
    expect(svg.suggestedFilename()).toBe('Untitled.svg');
    const text = await readFile(await svg.path(), 'utf8');
    expect(text).toContain('a&lt;b&amp;c');
    expect(text).toContain('a, b, c, d, e, f');
    expect(text).toContain('src:url(data:');
    const drawn = await look(page, svg, 'image/svg+xml');
    expect(drawn.width).toBeGreaterThan(100);
    expect(drawn.corner).toEqual([255, 255, 255, 255]);
    expect(drawn.dark).toBeGreaterThan(300);

    const png = await save(app, page, 'Export image (PNG)');
    expect((await readFile(await png.path())).subarray(1, 4).toString()).toBe('PNG');
    const painted = await look(page, png, 'image/png');
    expect(Math.abs(painted.width - 2 * drawn.width)).toBeLessThan(3);
    expect(painted.corner).toEqual([255, 255, 255, 255]);
    expect(painted.dark).toBeGreaterThan(drawn.dark * 2);
  });
}

test('AC16 the first PNG has all letters, also those of other fonts', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.openExample('Binary increment');
  await app.renameState('done', 'Конец');
  const first = await look(page, await save(app, page, 'Export image (PNG)'), 'image/png');
  const second = await look(page, await save(app, page, 'Export image (PNG)'), 'image/png');
  expect(first.dark).toBe(second.dark);
});

test('a very large drawing becomes a smaller PNG, with a notice', async ({ page }) => {
  const app = new App(page);
  await app.open();
  const states = Array.from({ length: 200 }, (_, i) => ({
    id: `s${String(i)}`,
    name: `q${String(i)}`,
    x: (i % 20) * 400,
    y: Math.floor(i / 20) * 200,
    initial: i === 0,
    accepting: false,
  }));
  const file = test.info().outputPath('large.json');
  const document = {
    ...{ id: 'x', name: 'Large', kind: 'fa', updatedAt: 0 },
    ...{ states, transitions: [], notes: [], tests: [] },
  };
  await writeFile(file, JSON.stringify({ format: 'turingcanvas', version: 1, document }));
  await app.openFile(file);
  await expect(app.canvas()).toBeVisible();
  const png = await save(app, page, 'Export image (PNG)');
  expect((await look(page, png, 'image/png')).width).toBe(8192);
  await expect(page.getByText('The picture is less sharp than usual')).toBeVisible();
});

test('AC16 the LaTeX text can be copied and saved', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(200, 200);
  await app.addState(400, 200);
  await app.connect('q0', 'q1', '%');
  await app.renameState('q0', 'q-1');
  await app.renameState('q1', 'q_1');
  await app.menu('File', 'Export LaTeX');
  const dialog = page.getByRole('dialog', { name: 'LaTeX of the drawing' });
  const text = await dialog.getByRole('textbox', { name: 'LaTeX' }).inputValue();
  expect(text).toContain('{q-1}');
  expect(text).toContain('{q\\_1}');
  expect(text).toContain('(s0) edge node {$\\%$} (s1)');
  await dialog.getByRole('button', { name: 'Copy' }).click();
  await expect(dialog.getByRole('status')).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(text);
  // Not every page may use the clipboard, for example without https.
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined });
  });
  await dialog.getByRole('button', { name: 'Copy' }).click();
  await expect(dialog.getByRole('status')).toContainText('Select the text and copy it.');
  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Save as .tex' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('Untitled.tex');
  expect(await readFile(await file.path(), 'utf8')).toBe(text);
});
