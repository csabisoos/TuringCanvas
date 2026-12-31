import { App } from './app';
import { expect, test } from './fixtures';

test('AC18 the homework can be done with the keyboard alone', async ({ page }) => {
  const app = new App(page);
  const { keyboard } = page;
  /** Tabs to a control, as a user would. */
  const tabTo = async (name: RegExp): Promise<void> => {
    for (let i = 0; i < 60; i++) {
      const found = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return '';
        const label = (el as HTMLInputElement).labels?.[0]?.textContent;
        return el.getAttribute('aria-label') ?? label ?? el.textContent ?? '';
      });
      if (name.test(found)) return;
      await keyboard.press('Tab');
    }
    throw new Error(`Tab never reaches ${name.source}`);
  };
  await app.open();
  await tabTo(/^Finite automaton$/);
  await keyboard.press('Enter');

  await tabTo(/^Drawing$/);
  await keyboard.press('s');
  await keyboard.press('Enter');
  await keyboard.press('Enter');
  await expect(app.states()).toHaveCount(2);
  await keyboard.press('v');

  // q1 accepts.
  await tabTo(/^q1/);
  await keyboard.press('Space');
  await tabTo(/^Accepting$/);
  await keyboard.press('Space');
  await expect(app.state('q1')).toHaveAccessibleName('q1, accepting');
  await keyboard.press('Escape');
  await expect(app.state('q1')).toBeFocused();

  // q1 to q0 on b: T, then the arrows choose the target.
  await keyboard.press('t');
  await keyboard.press('ArrowRight');
  await expect(page.getByText('Transition from q1 to q0. Press Enter to add it.')).toBeAttached();
  await keyboard.press('Enter');
  await keyboard.type('b');
  await keyboard.press('Enter');
  await expect(app.transition('q1', 'q0')).toBeFocused();

  // q0 to q1 on a.
  await keyboard.press('Shift+Tab');
  await keyboard.press('Shift+Tab');
  await expect(app.state('q0')).toBeFocused();
  await keyboard.press('t');
  await keyboard.press('Tab');
  await keyboard.press('Enter');
  await keyboard.type('a');
  await keyboard.press('Enter');
  await expect(app.transition('q0', 'q1')).toHaveText('a');

  await tabTo(/^Input$/);
  await keyboard.type('aba');
  await keyboard.press('Enter');
  await expect(app.configuration()).toHaveAccessibleName('Step 0: (q0, aba)');
  await keyboard.press('ArrowRight');
  await keyboard.press('ArrowRight');
  await keyboard.press('ArrowRight');
  await expect(app.result()).toContainText('Accepted');

  await tabTo(/^Stop and edit$/);
  await keyboard.press('Enter');
  await tabTo(/^File$/);
  await keyboard.press('Enter');
  const download = page.waitForEvent('download');
  for (let i = 0; i < 3; i++) await keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem', { name: 'Save as JFLAP' })).toBeFocused();
  await keyboard.press('Enter');
  expect((await download).suggestedFilename()).toMatch(/\.jff$/);
});

test('letters typed into a field do not change the tool', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(200, 300);
  await page.getByRole('textbox', { name: 'Input' }).pressSequentially('stvn');
  await expect(app.tool('Select')).toHaveAttribute('aria-pressed', 'true');
  await app.connect('q0', 'q0', 'stvn');
  await expect(app.tool('Select')).toHaveAttribute('aria-pressed', 'true');
  await app.state('q0').dblclick();
  await app.canvas().getByRole('textbox', { name: 'Name of q0' }).pressSequentially('stn');
  await page.keyboard.press('Enter');
  await expect(app.state('stn')).toBeVisible();
  await expect(app.tool('Select')).toHaveAttribute('aria-pressed', 'true');
});

test('arrow keys move a selected state, and Delete removes it', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(200, 300);
  const before = await app.state('q0').boundingBox();
  await app.state('q0').focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  const after = await app.state('q0').boundingBox();
  expect([(after?.x ?? 0) - (before?.x ?? 0), (after?.y ?? 0) - (before?.y ?? 0)]).toEqual([
    10, 10,
  ]);
  await page.keyboard.press('Delete');
  await expect(app.states()).toHaveCount(0);
});

test('the keyboard stays on the screen when a run is stopped', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.openExample('Ends with ab Nondeterministic');
  await app.run('ab');
  await page.getByRole('button', { name: 'Stop and edit' }).press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
});
