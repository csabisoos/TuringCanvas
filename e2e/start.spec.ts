import { readFile } from 'node:fs/promises';
import { App, box } from './app';
import { expect, test } from './fixtures';

const CLASSES = {
  'Turing machine': 'canvas',
  'Multi-tape Turing machine': 'canvas',
  'Pushdown automaton': 'canvas',
  'Context-free grammar': 'S -> aSb | ε',
  'Pumping lemma for context-free languages': 'Show that L is not',
  'Finite automaton': 'canvas',
  'Regular expression': 'Type an expression',
  'Regular grammar': 'S -> aS | b',
  'Pumping lemma for regular languages': 'Show that L is not',
  'Mealy machine': 'canvas',
  'Moore machine': 'canvas',
};

test('every link on the start screen opens a working screen', async ({ page }) => {
  const app = new App(page);
  await app.open();
  const languages = page.getByRole('region', { name: 'What do you want to define?' });
  await expect(languages.getByRole('button').or(languages.getByRole('link'))).toHaveCount(11);
  for (const [name, content] of Object.entries(CLASSES)) {
    await languages
      .getByRole('button', { name, exact: true })
      .or(languages.getByRole('link', { name, exact: true }))
      .click();
    if (content === 'canvas') await expect(app.canvas()).toBeVisible();
    else if (content.startsWith('S ->')) {
      const [variable, right] = content.split(' -> ');
      const fields = page.getByRole('tabpanel').getByRole('textbox');
      await expect(fields).toHaveCount(2);
      await expect(fields.first()).toHaveValue(variable);
      await expect(fields.last()).toHaveValue(right);
    } else await expect(page.getByRole('main')).toContainText(content);
    await page.getByRole('link', { name: 'TuringCanvas' }).click();
  }
  for (const name of ['Help', 'Settings']) {
    await page.getByRole('banner').getByRole('link', { name }).click();
    await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
    await page.getByRole('link', { name: 'TuringCanvas' }).click();
  }
});

test('recent files', async ({ page }) => {
  const app = new App(page);
  await app.open();
  const recent = page.getByRole('region', { name: 'Recent' });
  await expect(recent).toContainText('Your files will appear here.');
  await app.newFile('Finite automaton');
  await app.addState(200, 200);
  await expect(app.saveState()).toHaveText('Saved in this browser');
  await page.getByRole('link', { name: 'TuringCanvas' }).click();
  await expect(recent.getByRole('link')).toHaveText(
    'UntitledFinite automaton, 1 state, edited just now',
  );
  await page.reload();
  await app.openRecent('Untitled');
  await expect(app.state('q0')).toBeVisible();

  await app.fileMenu('Delete file');
  await page.getByRole('dialog').getByRole('button', { name: 'Delete file' }).click();
  await expect(recent).toContainText('Your files will appear here.');
});

test('an example opens as a new file every time', async ({ page }) => {
  const app = new App(page);
  await app.open();
  const recent = page.getByRole('region', { name: 'Recent' });
  for (const count of [1, 2]) {
    await page.getByRole('button', { name: 'Examples' }).click();
    const examples = page.getByRole('dialog', { name: 'Examples' });
    await expect(examples.getByRole('listitem').getByRole('button')).toHaveCount(12);
    await examples.getByRole('button', { name: /^Binary multiples of 3/ }).click();
    await expect(app.state('q0')).toBeVisible();
    await app.toggleAccepting('q0');
    await expect(app.saveState()).toHaveText('Saved in this browser');
    await page.getByRole('link', { name: 'TuringCanvas' }).click();
    await expect(recent.getByRole('link')).toHaveCount(count);
  }
});

test('every example opens', async ({ page }) => {
  const app = new App(page);
  await app.open();
  for (let i = 0; i < 12; i++) {
    await page.getByRole('button', { name: 'Examples' }).click();
    const example = page.getByRole('dialog').getByRole('listitem').nth(i).getByRole('button');
    const title = (await example.locator('b').textContent()) ?? '';
    await example.click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await expect(
      page.locator('[data-state-id]').or(page.getByRole('main').getByRole('textbox')).first(),
    ).toBeVisible();
    await page.getByRole('link', { name: 'TuringCanvas' }).click();
  }
});

test('dropping a file on the page opens it', async ({ page }) => {
  const app = new App(page);
  await app.open();
  const text = await readFile('tests/fixtures/jflap/opendsa/WwrPDA.jff', 'utf8');
  const data = await page.evaluateHandle((content) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([content], 'WwrPDA.jff'));
    return transfer;
  }, text);
  await page.dispatchEvent('main', 'dragenter', { dataTransfer: data });
  await page.dispatchEvent('main', 'dragover', { dataTransfer: data });
  await expect(page.getByText('Drop the file to open it')).toBeVisible();
  await page.dispatchEvent('main', 'drop', { dataTransfer: data });
  await expect(app.canvas()).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('WwrPDA');
});

test('two hundred files leave the start screen usable', async ({ page }) => {
  await page.addInitScript(() => {
    const files = Array.from({ length: 200 }, (_, i) => ({
      id: `f${String(i)}`,
      name: `File ${String(i)}`,
      kind: 'fa',
      updatedAt: 1000 - i,
    }));
    localStorage.setItem('turingcanvas-files', JSON.stringify(files));
  });
  await new App(page).open();
  const recent = page.getByRole('region', { name: 'Recent' });
  await expect(recent.getByRole('link').first()).toContainText('File 0');
  await expect(recent.getByRole('link')).toHaveCount(8);
  await recent.getByRole('button', { name: 'Show all 200 files' }).click();
  await expect(recent.getByRole('link')).toHaveCount(200);
});

test('a browser that keeps no files says so', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = (): never => {
      throw new DOMException('blocked', 'SecurityError');
    };
  });
  await new App(page).open();
  await expect(page.getByRole('region', { name: 'Recent' })).toContainText(
    'This browser does not keep files here. Save a copy before you leave.',
  );
});

for (const [width, height] of [
  [1440, 900],
  [1100, 800],
  [768, 1024],
  [390, 844],
]) {
  test(`the start screen fits at ${String(width)} px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await new App(page).open();
    const languages = page.getByRole('region', { name: 'What do you want to define?' });
    const items = await languages.getByRole('button').or(languages.getByRole('link')).all();
    const boxes = await Promise.all(items.map(box));
    for (const [i, a] of boxes.entries()) {
      expect(a.x).toBeGreaterThanOrEqual(0);
      expect(a.x + a.width).toBeLessThanOrEqual(width);
      for (const b of boxes.slice(i + 1)) {
        const apart =
          a.x + a.width <= b.x ||
          b.x + b.width <= a.x ||
          a.y + a.height <= b.y ||
          b.y + b.height <= a.y;
        expect(apart, 'no name covers another one').toBe(true);
      }
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  });
}

test('the list is up to date right after an edit', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(200, 300);
  await page.goBack();
  const recent = page.getByRole('region', { name: 'Recent' });
  await expect(recent.getByRole('link')).toContainText('1 state');
  await app.openRecent('Untitled');
  await app.fileMenu('Rename');
  await page.getByRole('textbox', { name: 'File name' }).fill('Homework');
  await page.getByRole('link', { name: 'TuringCanvas' }).click();
  await expect(recent.getByRole('link')).toContainText('Homework');
});

test('an empty file can be reloaded and reached with Back, but is not listed', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await expect(app.canvas()).toBeVisible();
  await page.reload();
  await expect(app.canvas()).toBeVisible();
  const first = page.url();
  await page.getByRole('link', { name: 'TuringCanvas' }).click();
  await expect(page.getByText('Your files will appear here.')).toBeVisible();
  await app.newFile('Moore machine');
  await expect(app.canvas()).toBeVisible();
  await page.goBack();
  await page.goBack();
  await expect(page).toHaveURL(first);
  await expect(app.canvas()).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('a drawing that cannot be saved can be reached from the start screen', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await page.evaluate(() => {
    Storage.prototype.setItem = (): void => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  // An empty file is nothing to lose, so nobody is asked.
  await app.newFile('Mealy machine');
  await expect(app.canvas()).toBeVisible();
  await page.goBack();
  await app.newFile('Finite automaton');
  await app.addState(200, 300);
  await page.getByRole('link', { name: 'TuringCanvas' }).click();
  const unsaved = page
    .getByRole('region', { name: 'Recent' })
    .getByRole('link', { name: 'Untitled' });
  await expect(unsaved).toContainText('Not saved');
  page.once('dialog', (dialog) => void dialog.dismiss());
  await app.newFile('Moore machine');
  await expect(app.state('q0')).toBeVisible();
});

test('a file changed in another tab opens in its new version', async ({ page, context }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(200, 300);
  const url = page.url();
  await page.getByRole('link', { name: 'TuringCanvas' }).click();
  const other = new App(await context.newPage());
  await other.page.goto(url);
  await other.addState(400, 300);
  await expect(other.saveState()).toHaveText('Saved in this browser');
  await app.openRecent('Untitled');
  await expect(app.state('q1')).toBeVisible();
});

test('a damaged file can be removed from the list', async ({ page }) => {
  await page.addInitScript(() => {
    const file = { id: 'x', name: 'Broken', kind: 'fa', updatedAt: 1 };
    if (sessionStorage.getItem('done')) return;
    sessionStorage.setItem('done', '1');
    localStorage.setItem('turingcanvas-files', JSON.stringify([file]));
    localStorage.setItem('turingcanvas-file:x', '{');
  });
  const app = new App(page);
  await app.open();
  await app.openRecent('Broken');
  await page.getByRole('button', { name: 'Remove it from the list' }).click();
  await expect(page.getByText('Your files will appear here.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Your files will appear here.')).toBeVisible();
});

test('a file dropped on the editor opens too', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await expect(app.canvas()).toBeVisible();
  const data = await page.evaluateHandle(
    (content) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([content], 'WwrPDA.jff'));
      return transfer;
    },
    await readFile('tests/fixtures/jflap/opendsa/WwrPDA.jff', 'utf8'),
  );
  await page.dispatchEvent('main', 'drop', { dataTransfer: data });
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('WwrPDA');
});
