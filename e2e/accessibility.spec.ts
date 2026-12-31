import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { App, box } from './app';
import { expect, test } from './fixtures';
import { SCREENS } from './screens';

async function openDark(page: Page): Promise<void> {
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('radio', { name: 'Dark' }).check();
  await page.getByRole('link', { name: 'TuringCanvas' }).click();
  await expect(page.getByRole('button', { name: 'Examples' })).toBeVisible();
}

/** Text outside of drawings that is smaller than 14 px. */
const smallText = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const found: string[] = [];
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const text = texts.currentNode.textContent?.trim() ?? '';
      const parent = texts.currentNode.parentElement;
      if (!text || !parent || parent.closest('svg, script, style')) continue;
      if (!parent.checkVisibility({ visibilityProperty: true })) continue;
      const size = parseFloat(getComputedStyle(parent).fontSize);
      if (size < 14) found.push(`${text} (${size.toString()} px)`);
    }
    return found;
  });

for (const theme of ['light', 'dark'] as const) {
  for (const [name, show] of Object.entries(SCREENS)) {
    test(`AC18 ${name}, ${theme}: no accessibility problem is found`, async ({ page }) => {
      const app = new App(page);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await app.open();
      if (theme === 'dark') await openDark(page);
      await show(app);
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      const problems = violations.flatMap((v) =>
        v.nodes.map((n) => `${v.impact ?? ''} ${v.id}: ${n.target.join(' ')} ${n.html}`),
      );
      expect(problems).toEqual([]);
      if (theme === 'light') expect(await smallText(page), 'text under 14 px').toEqual([]);
    });
  }
}

const DIALOGS: Record<string, { opener: string }> = {
  examples: { opener: 'Examples' },
  'test many': { opener: 'Check' },
  conversion: { opener: 'Convert' },
  compare: { opener: 'Check' },
  latex: { opener: 'File' },
  'delete a file': { opener: 'File' },
  'grammar as text': { opener: 'Paste as text' },
  shortcuts: { opener: 'Help' },
};

for (const [name, { opener }] of Object.entries(DIALOGS)) {
  test(`AC18 the window "${name}" keeps the keyboard and gives it back`, async ({ page }) => {
    const app = new App(page);
    await app.open();
    await SCREENS[name](app);
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    let inside = 0;
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press('Tab');
      if (await dialog.evaluate((el) => el.contains(document.activeElement))) inside++;
      // The browser's own controls may be between the last and the first element.
      expect(
        await page.evaluate(() => document.activeElement?.closest('dialog, body')?.tagName),
      ).toMatch(/DIALOG|BODY/);
      const outside = await page.evaluate(
        () =>
          document.activeElement !== document.body && !document.activeElement?.closest('dialog'),
      );
      expect(outside).toBe(false);
    }
    expect(inside).toBeGreaterThan(10);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('button', { name: opener, exact: true })).toBeFocused();
  });
}

test('AC18 with 200 % zoom a conversion can be read', async ({ page }) => {
  // 1280 x 720 at 200 %.
  await page.setViewportSize({ width: 640, height: 360 });
  const app = new App(page);
  await app.open();
  await app.openExample('Ends with ab Nondeterministic');
  await app.menu('Convert', 'NFA to DFA');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Finish all steps' }).click();
  const drawing = dialog.getByRole('region', { name: /^Result/ }).locator('svg');
  await drawing.scrollIntoViewIfNeeded();
  expect((await box(drawing)).height).toBeGreaterThan(100);
  await expect(drawing).toBeInViewport({ ratio: 0.9 });
  const step = dialog.getByRole('region', { name: 'This step' });
  await step.locator('p').scrollIntoViewIfNeeded();
  await expect(step.locator('p')).toBeInViewport({ ratio: 1 });
  await step.getByRole('table').scrollIntoViewIfNeeded();
  await expect(step.getByRole('row').nth(1)).toBeInViewport({ ratio: 1 });
  expect((await box(step)).height).toBeGreaterThan(150);
});

test('AC18 with 200 % zoom an automaton is drawn and run', async ({ page }) => {
  // 1440 x 900 at 200 %.
  await page.setViewportSize({ width: 720, height: 450 });
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(150, 100);
  await app.addState(400, 100);
  await app.toggleAccepting('q1');
  await app.connect('q0', 'q1', 'a');
  await app.connect('q1', 'q0', 'b');
  const result = await app.run('aba');
  await expect(result).toContainText('Accepted');
  await expect(result).toBeInViewport({ ratio: 1 });
  await expect(app.state('q1')).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'Stop and edit' }).click();
  const download = page.waitForEvent('download');
  await app.fileMenu('Save as JFLAP');
  expect((await download).suggestedFilename()).toMatch(/\.jff$/);
});

test('AC18 nothing moves for those who asked for less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const app = new App(page);
  await app.open();
  const moving = (): Promise<string[]> =>
    page.evaluate(() =>
      [...document.querySelectorAll('*')]
        .filter((el) => {
          const { transitionDuration, animationDuration, animationName } = getComputedStyle(el);
          const isAnimated = animationName !== 'none' && !/^(0s(, )?)+$/.test(animationDuration);
          return isAnimated || !/^(0s(, )?)+$/.test(transitionDuration);
        })
        .map((el) => el.outerHTML.slice(0, 120)),
    );
  expect(await moving()).toEqual([]);
  await SCREENS['run accepted'](app);
  expect(await moving()).toEqual([]);
});
