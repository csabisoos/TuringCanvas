import type { Page } from '@playwright/test';
import { App } from './app';
import { expect, test } from './fixtures';

const EDITOR = { q0: 200, q1: 400 };

test('the table of contents leads to each section, and examples open', async ({ page }) => {
  const app = new App(page);
  await app.open();
  const goToHelp = async (): Promise<void> => {
    await page.getByRole('link', { name: 'Help' }).click();
  };
  await goToHelp();
  const contents = page.getByRole('navigation', { name: 'Contents' });
  for (const name of await contents.getByRole('button').allTextContents()) {
    await contents.getByRole('button', { name, exact: true }).click();
    const heading = page.getByRole('heading', { level: 2, name, exact: true });
    await expect(heading).toBeInViewport();
    await expect(heading).toBeFocused();
    await expect(page.getByRole('banner')).toBeInViewport({ ratio: 1 });
  }
  const tryIt = page.getByRole('button', { name: /^Try it: / });
  await expect(tryIt).toHaveCount(5);
  for (let i = 0; i < 5; i++) {
    await tryIt.nth(i).click();
    await expect(page).toHaveURL(/#\/file\//);
    await page.getByRole('link', { name: 'TuringCanvas' }).click();
    await goToHelp();
  }
});

/** What each listed shortcut must do, by its description. */
const EFFECTS: Record<string, (app: App, page: Page, press: () => Promise<void>) => Promise<void>> =
  {
    Undo: async (app, _, press) => {
      await press();
      await expect(app.states()).toHaveCount(1);
    },
    Redo: async (app, page, press) => {
      await page.getByRole('button', { name: 'Undo' }).click();
      await press();
      await expect(app.states()).toHaveCount(2);
    },
    'Save a copy': async (_, page, press) => {
      const download = page.waitForEvent('download');
      await press();
      expect((await download).suggestedFilename()).toMatch(/\.json$/);
    },
    Select: async (app, _, press) => {
      await app.tool('State').click();
      await press();
      await expect(app.tool('Select')).toHaveAttribute('aria-pressed', 'true');
    },
    'Add a state': async (app, _, press) => {
      await press();
      await expect(app.tool('State')).toHaveAttribute('aria-pressed', 'true');
    },
    'Add a transition': async (app, _, press) => {
      await press();
      await expect(app.tool('Transition')).toHaveAttribute('aria-pressed', 'true');
    },
    'Add a note': async (app, _, press) => {
      await press();
      await expect(app.tool('Note')).toHaveAttribute('aria-pressed', 'true');
    },
    'Edit the name or label that has the focus': async (app, _, press) => {
      await app.state('q1').focus();
      await press();
      await expect(app.canvas().getByRole('textbox')).toBeFocused();
    },
    'Select what has the focus': async (app, _, press) => {
      await app.state('q1').focus();
      await press();
      await expect(app.stateBar('q1')).toBeVisible();
    },
    'Move what is selected': async (app, _, press) => {
      await app.state('q1').click();
      const before = await app.state('q1').boundingBox();
      await press();
      await expect.poll(async () => app.state('q1').boundingBox()).not.toEqual(before);
    },
    'Delete what is selected': async (app, _, press) => {
      await app.state('q1').click();
      await press();
      await expect(app.states()).toHaveCount(1);
    },
    'Clear the selection': async (app, _, press) => {
      await app.state('q1').click();
      await press();
      await expect(app.stateBar('q1')).toHaveCount(0);
    },
    'Next step of a run': async (app, page, press) => {
      await app.stepThrough('aa');
      await press();
      await expect(page.locator('[aria-current=step]')).toContainText('step 1');
    },
    'Step back in a run': async (app, page, press) => {
      await app.stepThrough('aa');
      await app.nextStep();
      await press();
      await expect(page.locator('[aria-current=step]')).toContainText('step 0');
    },
    'Play and pause a run': async (app, page, press) => {
      await app.stepThrough('aaaaaaaa');
      await page.getByRole('main').focus();
      await press();
      await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
      await press();
      await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();
    },
  };
const KEYS: Record<string, string> = {
  '←': 'ArrowLeft',
  '→': 'ArrowRight',
  'an arrow key': 'ArrowRight',
  Esc: 'Escape',
  Space: 'Space',
};

test('every listed shortcut does what the list says', async ({ page }) => {
  test.setTimeout(60_000);
  const app = new App(page);
  await app.open();
  await page.getByRole('link', { name: 'Help' }).click();
  const list = page.getByRole('table', { name: 'Keyboard shortcuts' }).getByRole('row');
  await expect(list.first()).toBeAttached();
  const rows: { action: string; keys: string[] }[] = [];
  for (const row of await list.all()) {
    if ((await row.getByRole('cell').count()) === 0) continue;
    rows.push({
      action: (await row.getByRole('cell').textContent()) ?? '',
      keys: await row.locator('kbd').allTextContents(),
    });
  }
  expect(rows.map((r) => r.action).sort()).toEqual(Object.keys(EFFECTS).sort());
  for (const { action, keys } of rows) {
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) {
      await page.goto('./');
      await app.newFile('Finite automaton');
      await app.addState(EDITOR.q0, 200);
      await app.connect('q0', 'q0', 'a');
      await app.addState(EDITOR.q1, 200);
      await test.step(`${key}: ${action}`, async () => {
        const pressed = key
          .replace(/^⌘/, 'Meta+')
          .replace(/^Ctrl\+/, 'Control+')
          .replace(/[^+]+$/, (last) => KEYS[last] ?? last);
        await EFFECTS[action](app, page, () => page.keyboard.press(pressed));
      });
    }
  }
});

test('the list of shortcuts opens over the drawing', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.menu('Help', 'Keyboard shortcuts');
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toContainText('Undo');
  await page.keyboard.press('Escape');
  await expect(app.canvas()).toBeVisible();
});
