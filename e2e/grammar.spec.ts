import type { Locator, Page } from '@playwright/test';
import { App } from './app';
import { expect, test } from './fixtures';

const ARITHMETIC = 'E -> TD\nD -> +TD | ε\nT -> FU\nU -> *FU | ε\nF -> (E) | i';
const LEFT_RECURSIVE = 'E -> E + T | T\nT -> T * F | F\nF -> ( E ) | i';

const left = (page: Page, n: number): Locator =>
  page.getByRole('textbox', { name: `Variable of rule ${String(n)}`, exact: true });
const right = (page: Page, n: number): Locator =>
  page.getByRole('textbox', { name: `Right side of rule ${String(n)}`, exact: true });
const tab = (page: Page, name: string): Locator => page.getByRole('tab', { name });

async function openGrammar(page: Page, text?: string): Promise<App> {
  const app = new App(page);
  await app.open();
  await app.newFile('Context-free grammar');
  if (text !== undefined) await paste(page, text);
  return app;
}
async function paste(page: Page, text: string): Promise<void> {
  await page.getByRole('button', { name: 'Paste as text' }).click();
  const dialog = page.getByRole('dialog', { name: 'Paste as text' });
  await dialog.getByRole('textbox').fill(text);
  await dialog.getByRole('button', { name: 'Replace all rules' }).click();
}
async function parse(page: Page, method: string, input: string): Promise<Locator> {
  await tab(page, 'Parse').click();
  await page.getByRole('combobox', { name: 'Method' }).selectOption({ label: method });
  await page.getByRole('textbox', { name: 'Input' }).fill(input);
  await expect(page.locator('[aria-busy=true]')).toHaveCount(0);
  const skip = page.getByRole('button', { name: 'Skip to result' });
  if (await skip.isEnabled()) await skip.click();
  return page.getByRole('status', { name: 'Result' });
}
const leaves = async (page: Page): Promise<string> =>
  (
    await page
      .getByRole('img', { name: /^Parse tree/ })
      .locator('[data-leaf]')
      .allTextContents()
  )
    .filter((text) => text !== 'ε')
    .join('');

test('a grammar is typed with the keyboard only and described at once', async ({ page }) => {
  const app = await openGrammar(page);
  await left(page, 1).focus();
  const rules = ARITHMETIC.split('\n').map((line) => line.split(' -> '));
  for (const [i, [variable, alternatives]] of rules.entries()) {
    await expect(left(page, i + 1)).toBeFocused();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type(variable);
    await page.keyboard.press('Tab');
    await expect(right(page, i + 1)).toBeFocused();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type(alternatives);
    if (i < rules.length - 1) await page.keyboard.press('Enter');
  }
  const margin = page.getByRole('complementary', { name: 'Grammar' });
  await expect(margin).toContainText('Context-free (type 2)');
  await expect(margin).toContainText('LL(1): no conflicts');
  await expect(margin).toContainText('No useless symbols');
  await expect(margin).toContainText('= {E, D, T, U, F}');

  // Backspace takes an empty row away.
  await page.keyboard.press('Enter');
  await expect(left(page, 6)).toBeFocused();
  await page.keyboard.press('Backspace');
  await expect(left(page, 6)).toHaveCount(0);
  await expect(right(page, 5)).toBeFocused();

  await page.getByRole('button', { name: 'Delete rule 2' }).click();
  await expect(left(page, 2)).toHaveValue('T');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(right(page, 2)).toHaveValue('+TD | ε');
  await expect(app.saveState()).toHaveText('Saved in this browser');
  await page.reload();
  await expect(right(page, 5)).toHaveValue('(E) | i');
  await expect(left(page, 6)).toHaveCount(0);
});

test('pasted text is checked before it replaces the rules', async ({ page }) => {
  await openGrammar(page);
  await paste(page, 'S -> aS | b\nhello');
  const dialog = page.getByRole('dialog', { name: 'Paste as text' });
  await expect(dialog.getByRole('alert')).toContainText(
    'Line 2 has no arrow. Write a rule like S -> aS | b.',
  );
  await dialog.getByRole('textbox').fill('S -> aS | b\n\nA -> c');
  await dialog.getByRole('button', { name: 'Replace all rules' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(right(page, 1)).toHaveValue('aS | b');
  await expect(left(page, 2)).toHaveValue('A');
  await expect(page.getByRole('complementary')).toContainText('Useless symbols: A, c');
});

test('a wrong rule is marked, and a grammar that is not context-free says why', async ({
  page,
}) => {
  await openGrammar(page, 'S -> aA\naA -> b');
  for (const name of ['Simplify', 'Parse']) {
    await tab(page, name).click();
    await expect(page.getByRole('tabpanel')).toContainText(
      'Only context-free grammars can be parsed here. The rule aA → b has two symbols on the left.',
    );
  }
  await tab(page, 'Rules').click();
  await left(page, 2).fill('');
  await expect(page.getByText('Write the variable that this rule replaces.')).toBeVisible();
  await tab(page, 'Parse').click();
  await expect(page.getByRole('tabpanel')).toContainText('Correct the marked rule first');
});

test('AC14 a grammar is simplified step by step, and each result can be opened', async ({
  page,
}) => {
  await openGrammar(page, 'S -> ASB | ε\nA -> aAS | a\nB -> SbS | A | bb');
  await tab(page, 'Simplify').click();
  const panel = page.getByRole('tabpanel');
  await expect(panel.getByRole('heading', { level: 2 })).toHaveText([
    /Remove ε-rules/,
    /Remove unit rules/,
    /Remove useless symbols/,
    /Chomsky normal form/,
  ]);
  await expect(panel).toContainText('CNF keeps it as the single rule S0 → ε.');
  const first = panel.getByRole('region', { name: 'Remove ε-rules' });
  await expect(first.locator('del')).toHaveText(['S → ε']);
  await expect(first.getByRole('listitem').filter({ has: page.locator('del') })).toContainText(
    'removed',
  );
  await panel
    .getByRole('region', { name: 'Chomsky normal form' })
    .getByRole('button', { name: /^Open as new file/ })
    .click();
  await expect(page).toHaveTitle(/Chomsky normal form/);
  await expect(page.getByText('Your original is unchanged.')).toBeVisible();
  await expect(left(page, 1)).toHaveValue('S0');
  await expect(await parse(page, 'CYK', 'abb')).toContainText('Accepted');
});

test('AC14 LL(1) shows stack, input, table and tree', async ({ page }) => {
  await openGrammar(page, ARITHMETIC);
  await tab(page, 'Parse').click();
  await page.getByRole('textbox', { name: 'Input' }).fill('i+i*i');
  const margin = page.getByRole('complementary', { name: 'LL(1) parse' });
  const now = margin.locator('[aria-current=step]');
  await expect(now).toContainText('(E$, i+i*i$)');
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Next step' }).click();
  await expect(now).toContainText('(D$, +i*i$)');
  await expect(now).toContainText('step 5 of 16');
  await expect(margin).toContainText('D sees +, so it becomes +TD.');
  await expect(page.locator('td[aria-current]')).toHaveText('+TD');
  expect(await leaves(page)).toBe('iD');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(now).toContainText('(UD$, +i*i$)');

  await expect(await parse(page, 'LL(1)', 'i+i*i')).toContainText('Accepted');
  expect(await leaves(page)).toBe('i+i*i');
  const rejected = await parse(page, 'LL(1)', 'i+');
  await expect(rejected).toContainText('Rejected');
  await expect(rejected).toContainText('but ( or i was expected.');
});

test('AC14 SLR(1) reads what LL(1) cannot decide', async ({ page }) => {
  await openGrammar(page, LEFT_RECURSIVE);
  const conflict = await parse(page, 'LL(1)', 'i+i*i');
  await expect(conflict).toContainText('Conflict');
  await expect(conflict).not.toContainText('Rejected');
  await expect(await parse(page, 'SLR(1)', 'i+i*i')).toContainText('Accepted');
  expect(await leaves(page)).toBe('i+i*i');
  await page.getByText('Item sets').click();
  await expect(page.getByRole('tabpanel')).toContainText("E' → •E");
});

test('AC14 CYK fills its table by length', async ({ page }) => {
  await openGrammar(page, 'S -> aSb | ab');
  await tab(page, 'Parse').click();
  await page.getByRole('combobox', { name: 'Method' }).selectOption({ label: 'CYK' });
  await page.getByRole('textbox', { name: 'Input' }).fill('aabb');
  const cells = page.getByRole('table', { name: 'Parse table' }).getByRole('cell');
  const filled = async (): Promise<number> =>
    (await cells.allTextContents()).filter((text) => text !== '').length;
  expect(await filled()).toBe(4);
  await page.getByRole('button', { name: 'Next step' }).click();
  await expect.poll(filled).toBe(7);
  await expect(await parse(page, 'CYK', 'aabb')).toContainText('Accepted');
  expect(await leaves(page)).toBe('aabb');
  await expect(page.getByRole('complementary')).toContainText('Chomsky normal form');
});

test('a parse is stepped with the keyboard, and plays', async ({ page }) => {
  await openGrammar(page, 'S -> aS | b');
  await tab(page, 'Parse').click();
  await page.getByRole('textbox', { name: 'Input' }).fill('aab');
  const now = page.locator('[aria-current=step]');
  await page.getByRole('button', { name: 'Next step' }).click();
  await page.keyboard.press('ArrowRight');
  await expect(now).toContainText('step 2');
  await page.keyboard.press('ArrowLeft');
  await expect(now).toContainText('step 1');
  await page.getByRole('button', { name: 'Play' }).click();
  await expect(page.getByRole('status', { name: 'Result' })).toContainText('Accepted', {
    timeout: 15_000,
  });
});

test('symbols of several letters are read as one', async ({ page }) => {
  await openGrammar(page, 'Expr -> Expr + id | id');
  await expect(await parse(page, 'SLR(1)', 'id+id')).toContainText('Accepted');
  await expect(await parse(page, 'CYK', 'id + id')).toContainText('Accepted');
});

test('AC13 a regular grammar becomes an automaton and comes back', async ({ page }) => {
  const app = await openGrammar(page, 'S -> aS | bA\nA -> ε');
  await tab(page, 'Convert').click();
  await page.getByRole('button', { name: 'Convert to a finite automaton' }).click();
  const dialog = page.getByRole('dialog', { name: 'Convert to a finite automaton' });
  await expect(dialog).toContainText('Each variable becomes a state.');
  await dialog.getByRole('button', { name: 'Finish all steps' }).click();
  await dialog.getByRole('button', { name: 'Open result as new file' }).click();
  await expect(app.states()).toHaveCount(3);
  await expect(await app.run('aab')).toContainText('Accepted');
  await expect(await app.run('aba')).toContainText('Rejected');

  await app.menu('Convert', 'To a regular grammar');
  const back = page.getByRole('dialog', { name: 'Convert to a grammar' });
  await back.getByRole('button', { name: 'Finish all steps' }).click();
  await back.getByRole('button', { name: 'Open result as new file' }).click();
  await expect(left(page, 1)).toHaveValue('S');
  await expect(page.getByRole('complementary')).toContainText('Regular (type 3)');
});

test('AC13 a context-free grammar becomes a pushdown automaton', async ({ page }) => {
  const app = await openGrammar(page, 'S -> aSb | ab');
  await app.menu('Convert', 'To a finite automaton');
  const refusal = page.getByRole('dialog', { name: 'Convert to a finite automaton' });
  await expect(refusal.getByRole('alert')).toContainText('The rule S → aSb is not regular');
  await refusal.getByRole('button', { name: 'Back to the file' }).click();
  await tab(page, 'Convert').click();
  await page.getByRole('button', { name: 'Convert to a pushdown automaton' }).click();
  const dialog = page.getByRole('dialog', { name: 'Convert to a pushdown automaton' });
  await dialog.getByRole('button', { name: 'Finish all steps' }).click();
  await dialog.getByRole('button', { name: 'Open result as new file' }).click();
  await expect(app.states()).toHaveCount(3);
  await expect(await app.run('aabb')).toContainText('Accepted');
  await expect(await app.run('aab')).toContainText('Rejected');
});

test('the used cell of a wide parse table is not covered, and long variables are readable', async ({
  page,
}) => {
  await openGrammar(page, 'E -> E + Term | Term\nTerm -> Term * MMMM | MMMM\nMMMM -> ( E ) | id');
  const variable = page.getByRole('textbox', { name: 'Variable of rule 3' });
  expect(await variable.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 700, height: 900 });
  await parse(page, 'SLR(1)', 'id + id * id');
  const cell = page.locator('td[aria-current]');
  const back = page.getByRole('button', { name: 'Back', exact: true });
  while (await back.isEnabled()) {
    await back.click();
    if ((await cell.count()) === 0) continue;
    const isFree = await cell.evaluate((el) => {
      const { left, top, height } = el.getBoundingClientRect();
      const head = el.parentElement?.firstElementChild?.getBoundingClientRect();
      const column = el.closest('table')?.querySelector('thead th')?.getBoundingClientRect();
      return left >= (head?.right ?? 0) - 1 && top + height / 2 > (column?.bottom ?? 0);
    });
    expect(isFree).toBe(true);
  }
});
