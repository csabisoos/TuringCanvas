import { App } from './app';
import { expect, test } from './fixtures';

test('AC12 an expression is tested, explained and opened as an automaton', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Regular expression');
  const field = page.getByRole('textbox', { name: 'Expression' });
  await expect(field).toBeFocused();
  await page.keyboard.type('(a|b)*abb');
  await expect(page.getByText('Equivalent ε-NFA, 11 states')).toBeVisible();
  await expect(app.definition()).toContainText('Σ= {a, b}');

  const word = page.getByRole('textbox', { name: 'Word to test' });
  for (const text of ['abb', 'babb', 'aba', '']) {
    await word.fill(text);
    await word.press('Enter');
  }
  const words = page.getByRole('table', { name: 'Test words' }).getByRole('row');
  await expect(words).toHaveText([/abb.*Matches/, /babb.*Matches/, /aba.*No match/, /ε.*No match/]);

  await page.getByRole('button', { name: 'Show step by step' }).click();
  const dialog = page.getByRole('dialog', { name: 'Convert to an ε-NFA' });
  await expect(dialog).toContainText('a: one transition from q2 to q3 reads a.');
  await dialog.getByRole('button', { name: 'Finish all steps' }).click();
  await expect(dialog).toContainText('accepts in q10');
  await dialog.getByRole('button', { name: 'Close' }).click();

  await page.getByRole('button', { name: 'Open in editor' }).click();
  await expect(page.getByText('Your original is unchanged.')).toBeVisible();
  await expect(app.states()).toHaveCount(11);
  await expect(await app.run('babb')).toContainText('Accepted');
  await expect(await app.run('aba')).toContainText('Rejected');
});

test('AC12 a wrong expression shows where the problem is and keeps the last drawing', async ({
  page,
}) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Regular expression');
  const field = page.getByRole('textbox', { name: 'Expression' });
  await expect(page.getByText('Type an expression')).toBeVisible();
  await field.fill('a|b');
  await expect(page.getByText('Equivalent ε-NFA, 6 states')).toBeVisible();
  await field.fill('ab(a|b');
  await expect(page.getByText('Close the bracket opened at position 3.')).toBeVisible();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByText('Automaton of the last expression without a mistake')).toBeVisible();
  await expect(page.getByRole('img', { name: 'Automaton' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open in editor' })).toBeDisabled();

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(field).not.toHaveAttribute('aria-invalid', 'true');
});

test('test words are kept, and differences from what was expected are marked', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Regular expression');
  await page.getByRole('textbox', { name: 'Expression' }).fill('a*');
  const word = page.getByRole('textbox', { name: 'Word to test' });
  await word.fill('aab  accept');
  await page.getByRole('button', { name: 'Test', exact: true }).click();
  const words = page.getByRole('table', { name: 'Test words' }).getByRole('row');
  await expect(words).toHaveText([/aab.*No match.*Differs/]);
  await page.getByRole('textbox', { name: 'Expression' }).fill('a*b');
  await expect(words).toHaveText([/aab.*Matches/]);
  await expect(words).not.toContainText('Differs');
  await expect(app.saveState()).toHaveText('Saved in this browser');
  await page.reload();
  await expect(words).toHaveText([/aab.*Matches/]);
  await page.getByRole('button', { name: 'Delete aab' }).click();
  await expect(words).toHaveCount(0);
});

test('a long expression is not drawn but can be opened', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Regular expression');
  await page.getByRole('textbox', { name: 'Expression' }).fill('a|b|'.repeat(13) + 'c');
  await expect(
    page.getByText('The automaton has 56 states.').or(page.getByRole('img', { name: 'Automaton' })),
  ).toBeVisible();
  await page.getByRole('textbox', { name: 'Expression' }).fill('a|b|'.repeat(20) + 'c');
  await expect(
    page.getByText('The automaton has 84 states. Open it in the editor to see it.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Open in editor' }).click();
  await expect(app.states()).toHaveCount(84);
});
