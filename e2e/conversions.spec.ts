import type { Locator, Page } from '@playwright/test';
import { App } from './app';
import { expect, test } from './fixtures';

const dialog = (page: Page): Locator => page.getByRole('dialog');

/** Does all steps of the conversion and opens its result. */
async function convert(app: App, menu: 'Convert' | 'Check', item: string): Promise<void> {
  await app.menu(menu, item);
  const finish = dialog(app.page).getByRole('button', { name: 'Finish all steps' });
  if (await finish.isEnabled()) await finish.click();
  await dialog(app.page).getByRole('button', { name: 'Open result as new file' }).click();
  await expect(app.page.getByText('Your original is unchanged.')).toBeVisible();
}

async function openExample(app: App, name: string): Promise<void> {
  await app.page.getByRole('link', { name: 'TuringCanvas' }).click();
  await app.page.getByRole('button', { name: 'Examples' }).click();
  await dialog(app.page)
    .getByRole('button', { name: new RegExp(`^${name},`) })
    .click();
}

/** From the open file back to a file by its name. */
async function open(app: App, name: string): Promise<void> {
  await app.page.getByRole('link', { name: 'TuringCanvas' }).click();
  await app.openRecent(name);
}

async function drawEndsWithAb(app: App): Promise<void> {
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(250, 300);
  await app.addState(450, 300);
  await app.addState(650, 300);
  await app.toggleAccepting('q2');
  await app.connect('q0', 'q0', 'a, b');
  await app.connect('q0', 'q1', 'a');
  await app.connect('q1', 'q2', 'b');
}

test('an NFA becomes a DFA step by step, and then a minimal one', async ({ page }) => {
  const app = new App(page);
  await drawEndsWithAb(app);
  await app.menu('Convert', 'NFA to DFA');
  await expect(dialog(page)).toHaveAccessibleName('Convert NFA to DFA');
  await expect(dialog(page)).toContainText('The DFA starts in A = {q0}, the initial state.');
  const next = dialog(page).getByRole('button', { name: 'Next step' });
  for (let i = 0; i < 4; i++) await next.click();
  await expect(dialog(page)).toContainText('q0 goes to q0 and q1 goes to q2. The new set is C.');
  await expect(dialog(page).getByRole('rowheader', { name: 'C = {q0, q2}' })).toBeVisible();
  await expect(
    dialog(page).getByRole('button', { name: 'Open result as new file' }),
  ).toBeDisabled();
  await dialog(page).getByRole('button', { name: 'Finish all steps' }).click();
  await dialog(page).getByRole('button', { name: 'Open result as new file' }).click();
  await expect(app.states()).toHaveCount(3);
  await expect(page).toHaveTitle(/ as DFA, /);

  await convert(app, 'Convert', 'Minimise the DFA');
  await expect(page).toHaveTitle(/, minimal, /);
  await expect(app.states()).toHaveCount(3);
  await expect(await app.run('aab')).toContainText('Accepted');
  await expect(await app.run('aba')).toContainText('Rejected');

  await open(app, 'Untitled Finite');
  await expect(app.state('q1')).toBeVisible();
  await expect(app.transition('q0', 'q1')).toHaveText('a');
});

test('what cannot be converted says why', async ({ page }) => {
  const app = new App(page);
  await drawEndsWithAb(app);
  await app.menu('Convert', 'Minimise the DFA');
  await expect(dialog(page).getByRole('alert')).toHaveText(
    'Convert it to a DFA first. q0 has 2 moves on a.',
  );
  // Keys do not reach the drawing behind the window.
  await page.keyboard.press('Delete');
  await dialog(page).getByRole('button', { name: 'Back to the file' }).click();
  await expect(app.states()).toHaveCount(3);
});

test('an automaton becomes a regular expression', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await openExample(app, 'Binary multiples of 3');
  await app.menu('Convert', 'To a regular expression');
  await dialog(page).getByRole('button', { name: 'Next step' }).click();
  await expect(dialog(page)).toContainText('is removed');
  await dialog(page).getByRole('button', { name: 'Finish all steps' }).click();
  await dialog(page).getByRole('button', { name: 'Open result as new file' }).click();
  await expect(page).toHaveTitle(/^Binary multiples of 3 as expression/);
  await expect(page.getByRole('textbox', { name: 'Expression' })).toHaveValue(/\|/);
});

test('AC11 every conversion keeps the language, and Compare says so', async ({ page }) => {
  test.slow();
  const app = new App(page);
  await drawEndsWithAb(app);
  await convert(app, 'Convert', 'NFA to DFA');
  await convert(app, 'Convert', 'Minimise the DFA');
  // One transition less, so that there is something to complete.
  await open(app, 'Untitled Finite');
  await convert(app, 'Convert', 'To a regular expression');

  await openExample(app, 'Binary multiples of 3');
  await app.transition('q2', 'q1').click();
  await page.keyboard.press('Delete');
  await convert(app, 'Check', 'Complete with a trap state');
  await expect(app.state('trap')).toBeVisible();
  await compare(app, 'Binary multiples of 3 (');
  await expect(dialog(page)).toContainText('Both accept exactly the same words.');
  await page.keyboard.press('Escape');

  await open(app, 'Untitled Finite');
  for (const name of [
    'Untitled as DFA (',
    'Untitled as DFA, minimal (',
    'Untitled as expression (',
  ]) {
    await compare(app, name);
    await expect(dialog(page)).toContainText('Same language');
    await page.keyboard.press('Escape');
  }

  await compare(app, 'Binary multiples of 3 (');
  await expect(dialog(page)).toContainText('Different languages');
  await expect(dialog(page)).toContainText(
    'ε is accepted by Binary multiples of 3 but not by Untitled.',
  );
  await dialog(page).getByRole('button', { name: 'Step through this word' }).click();
  await expect(app.result()).toContainText('Rejected');
  await open(app, 'Binary multiples of 3 Finite');
  await expect(await app.run('')).toContainText('Accepted');
});

async function compare(app: App, name: string): Promise<void> {
  await app.menu('Check', 'Compare with another file');
  const field = dialog(app.page).getByRole('combobox', { name: 'Compare with' });
  const labels = await field.locator('option').allTextContents();
  await field.selectOption({ label: labels.find((text) => text.startsWith(name)) });
}

test('the sentence of a step stays in view, and the keyboard starts at the next step', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  for (const x of [200, 400, 600, 800]) await app.addState(x, 300);
  await app.toggleAccepting('q3');
  await app.connect('q0', 'q0', 'a, b');
  await app.connect('q0', 'q1', 'a');
  await app.connect('q1', 'q2', 'a, b');
  await app.connect('q2', 'q3', 'a, b');
  await app.menu('Convert', 'NFA to DFA');
  await expect(dialog(page).getByRole('button', { name: 'Next step' })).toBeFocused();
  for (let i = 0; i < 16; i++) {
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toContainText(`Step ${String(i + 2)} of 17`);
    await expect(dialog(page).getByText(/^From \w on/)).toBeInViewport({ ratio: 1 });
    await expect(dialog(page).getByRole('columnheader', { name: 'b' })).toBeInViewport({
      ratio: 1,
    });
  }
  await page.goBack();
  await page.goForward();
  await expect(app.states().first()).toBeVisible();
  await expect(dialog(page)).toHaveCount(0);
});

test('files with the same name are told apart when they are compared', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(300, 300);
  await app.page.getByRole('link', { name: 'TuringCanvas' }).click();
  await app.newFile('Finite automaton');
  await app.addState(300, 300);
  await app.toggleAccepting('q0');
  await compare(app, 'Untitled (finite automaton, edited just now)');
  await expect(dialog(page)).toContainText('ε is accepted by this file but not by the other file.');
});

test('comparing with a file that another tab deleted says so', async ({ page, context }) => {
  const app = new App(page);
  await app.open();
  await openExample(app, 'Ends with ab');
  await openExample(app, 'Binary multiples of 3');
  await compare(app, 'Ends with ab (');
  await expect(dialog(page)).toContainText('Different languages');

  const other = new App(await context.newPage());
  await other.open();
  await other.openRecent('Ends with ab');
  await other.fileMenu('Delete');
  await other.page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(dialog(page)).toContainText('not in this browser any more');
});

test('AC13 a Mealy machine becomes a Moore machine and comes back', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Mealy machine');
  await app.addState(250, 300);
  await app.addState(550, 300);
  await app.connect('q0', 'q1', 'a/x');
  await app.connect('q1', 'q0', 'a/y');
  await app.connect('q1', 'q1', 'b/z');
  await expect(await app.run('aba')).toContainText('xzy');
  await convert(app, 'Convert', 'To a Moore machine');
  await expect(await app.run('aba')).toContainText('xzy');
  await convert(app, 'Convert', 'To a Mealy machine');
  await expect(await app.run('aba')).toContainText('xzy');
});

test('AC13 a pushdown automaton becomes a grammar', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await openExample(app, 'aⁿbⁿ');
  await convert(app, 'Convert', 'To a grammar');
  await expect(page).toHaveTitle(/ as grammar, /);
  await expect(page.getByRole('textbox').first()).toHaveValue(/^S/);
});
