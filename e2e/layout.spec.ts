import type { Page } from '@playwright/test';
import { App, box, centre } from './app';
import { expect, test } from './fixtures';

/** Nothing covers a control, and the page does not scroll sideways. */
async function expectCleanScreen(page: Page): Promise<void> {
  const covered = await page.evaluate(() => {
    const isOwn = (el: Element): boolean => {
      const { x, y, width, height } = el.getBoundingClientRect();
      const top = document.elementFromPoint(x + width / 2, y + height / 2);
      return top !== null && (el.contains(top) || top.contains(el));
    };
    return [...document.querySelectorAll<HTMLElement>('button, input, select')]
      .filter((el) => el.checkVisibility() && el.getBoundingClientRect().width > 1 && !isOwn(el))
      .map((el) => el.ariaLabel ?? el.textContent);
  });
  expect(covered).toEqual([]);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(0);
}

for (const [width, height] of [
  [1440, 900],
  [1024, 768],
  [768, 1024],
  [390, 844],
]) {
  const isPhone = width < 700;
  test.describe(`AC17 at ${String(width)} × ${String(height)}`, () => {
    test.use({ viewport: { width, height }, hasTouch: isPhone });

    test('the homework can be done', async ({ page }) => {
      const app = new App(page);
      const { touchscreen } = page;
      await app.open();
      await app.newFile('Finite automaton');
      await expectCleanScreen(page);
      const x = (i: number): number =>
        Math.round(width < 1100 ? width * (0.2 + 0.3 * i) : 200 + 250 * i);
      if (isPhone) {
        const canvas = await box(app.canvas());
        await app.tool('State').tap();
        for (const i of [0, 1, 2]) {
          await touchscreen.tap(canvas.x + x(i), canvas.y + 300);
          await expect(app.states()).toHaveCount(i + 1);
        }
        await app.tool('Transition').tap();
        for (const [from, to, label] of [
          ['q0', 'q0', '0'],
          ['q0', 'q1', '1'],
          ['q1', 'q0', '1'],
          ['q1', 'q2', '0'],
          ['q2', 'q1', '0'],
          ['q2', 'q2', '1'],
        ]) {
          for (const name of [from, to]) {
            const { x: cx, y: cy } = await centre(app.state(name));
            await touchscreen.tap(cx, cy);
          }
          await app.labelField().fill(label);
          await expect(app.labelField()).toBeInViewport({ ratio: 1 });
          await app.labelField().press('Enter');
        }
        await app.tool('Select').tap();
        await app.state('q0').tap();
        await app.stateBar('q0').getByRole('button', { name: 'Accepting' }).tap();
      } else {
        for (const i of [0, 1, 2]) await app.addState(x(i), 300);
        await app.connect('q0', 'q0', '0');
        await app.connect('q0', 'q1', '1');
        await app.connect('q1', 'q0', '1');
        await app.connect('q1', 'q2', '0');
        await app.connect('q2', 'q1', '0');
        await app.connect('q2', 'q2', '1');
        await app.toggleAccepting('q0');
      }
      await expectCleanScreen(page);

      if (width < 1100) {
        await page.getByRole('button', { name: 'Definition', exact: true }).click();
        await expect(app.definition().getByRole('row')).toHaveCount(4);
        await expect(app.definition()).toBeInViewport({ ratio: 1 });
        await page.keyboard.press('Escape');
        await expect(app.definition()).toHaveCount(0);
      }
      await app.stepThrough('110');
      await expectCleanScreen(page);
      await app.stepToEnd();
      await expect(app.result()).toContainText('Accepted');
      await expectCleanScreen(page);
      await expect(await app.run('101')).toContainText('Rejected');
      await page.getByRole('button', { name: 'Stop and edit' }).click();
      const download = page.waitForEvent('download');
      await app.fileMenu('Save as JFLAP');
      expect((await download).suggestedFilename()).toMatch(/\.jff$/);
    });

    test('the presentation view fits', async ({ page }) => {
      const app = new App(page);
      await app.open();
      await app.openFile('tests/fixtures/json/copy-two-tapes.json');
      await app.stepThrough('01');
      await expectCleanScreen(page);
      await page.getByRole('button', { name: 'Presentation view' }).click();
      await expect(page.getByRole('button', { name: 'Leave presentation view' })).toBeVisible();
      await expectCleanScreen(page);
    });
  });
}

for (const width of [1440, 1280, 1024, 768, 390]) {
  test(`AC17 a notice does not cover an open menu at ${String(width)} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    const app = new App(page);
    await app.open();
    await app.openFile('tests/fixtures/jflap/opendsa/EmptyStack.jff');
    await app.fileMenu('Save as JFLAP');
    await expect(page.getByRole('status').filter({ hasText: 'empty stack' })).toBeVisible();
    await page
      .getByRole('button', { name: /^(File|Menu)$/ })
      .filter({ visible: true })
      .click();
    // A trial click fails if something else would get it.
    const items = await page.getByRole('menuitem', { disabled: false }).all();
    expect(items.length).toBeGreaterThan(5);
    for (const item of items) await item.click({ trial: true });
  });
}
