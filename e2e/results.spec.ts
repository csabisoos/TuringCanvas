import { App } from './app';
import { expect, test } from './fixtures';

test('a stuck pushdown automaton is rejected', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Pushdown automaton');
  await app.addState(200, 300);
  await app.addState(500, 300);
  await app.toggleAccepting('q1');
  await app.connect('q0', 'q1', 'a, Z; Z');
  await app.stepThrough('aab');
  await app.nextStep();
  await expect(app.result()).toContainText('Rejected');
});

test('a Turing machine that never halts has no result yet', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Turing machine');
  await app.addState(300, 300);
  await app.connect('q0', 'q0', '□; □, R');
  await app.stepThrough('');
  await page.getByRole('button', { name: 'Fast run trace' }).click();
  await expect(page.getByRole('dialog')).toContainText('No result yet');
});

test('a Mealy machine can be stepped to its last output', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Mealy machine');
  await app.addState(300, 300);
  await app.connect('q0', 'q0', 'a/x');
  await app.stepThrough('aa');
  await app.nextStep();
  await app.nextStep();
  await expect(app.result()).toContainText('Finished');
  await expect(page.getByText('(no output produced yet)')).toHaveCount(0);
  await page.getByRole('button', { name: 'Fast run trace' }).click();
  await expect(page.getByRole('dialog')).toContainText('Finished');
  await expect(page.getByRole('dialog')).not.toContainText('Accepted');
});
