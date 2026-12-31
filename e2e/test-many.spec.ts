import { App } from './app';
import { expect, test } from './fixtures';

test('expectations mark differences, and the list survives a reload', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(300, 300);
  await app.toggleAccepting('q0');
  await app.connect('q0', 'q0', 'a');
  await page.getByRole('button', { name: 'Test many' }).click();
  const dialog = page.getByRole('dialog', { name: 'Test many inputs' });
  await dialog.getByRole('button', { name: 'Add input' }).click();
  await expect(dialog.getByLabel('Input 1', { exact: true })).toBeFocused();
  await page.keyboard.type('aa');
  await dialog.getByLabel('Expected for input 1').selectOption('Reject');
  await dialog.getByRole('button', { name: 'Paste list' }).click();
  await dialog.getByLabel('Inputs to add').fill('a  accept\n\nb  reject\nab');
  await dialog.getByRole('button', { name: 'Add to the list' }).click();
  await dialog.getByRole('button', { name: 'Run all' }).click();
  const rows = dialog.getByRole('row');
  await expect(rows.nth(1)).toContainText('✓ Accepted');
  await expect(rows.nth(1)).toContainText('Differs');
  await expect(rows.nth(2)).not.toContainText('Differs');
  await expect(rows.nth(3)).toContainText('✓ Accepted');
  await expect(rows.nth(4)).toContainText('✗ Rejected');
  await expect(rows.nth(5)).toContainText('✗ Rejected');
  await expect(dialog).toContainText('3 tested against expectations, 1 differs');

  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(app.saveState()).toHaveText('Saved in this browser');
  await page.reload();
  await page.getByRole('button', { name: 'Test many' }).click();
  await expect(rows).toHaveCount(6);
  await expect(dialog.getByLabel('Input 1', { exact: true })).toHaveValue('aa');
  await expect(dialog.getByLabel('Expected for input 1')).toHaveValue('reject');
  await dialog.getByRole('button', { name: 'Delete input 1' }).click();
  await expect(rows).toHaveCount(5);
});

test('a machine with output shows it', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.openFile('tests/fixtures/json/mealy-inverter.json');
  await app.menu('Check', 'Test many');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Paste list' }).click();
  await dialog.getByLabel('Inputs to add').fill('0110\n012');
  await dialog.getByRole('button', { name: 'Add to the list' }).click();
  await dialog.getByRole('button', { name: 'Run all' }).click();
  await expect(dialog.getByRole('row').nth(1)).toContainText('1001');
  await expect(dialog.getByRole('row').nth(1)).toContainText('Finished');
  await expect(dialog.getByRole('row').nth(2)).toContainText('No transition');
  await expect(dialog.getByRole('columnheader', { name: 'Expected' })).toHaveCount(0);
});

test('an invalid automaton runs nothing and says why', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(300, 300);
  await app.state('q0').click();
  await app.stateBar('q0').getByRole('button', { name: 'Initial' }).click();
  await page.getByRole('button', { name: 'Test many' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Add input' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Mark one state as initial.');
  await expect(dialog.getByRole('button', { name: 'Run all' })).toBeDisabled();
});
