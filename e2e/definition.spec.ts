import { App } from './app';
import { expect, test } from './fixtures';

test('AC02 the definition follows the drawing, and a cell selects its transition', async ({
  page,
}) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(200, 300);
  await app.addState(500, 300);
  await app.toggleAccepting('q1');
  await app.connect('q0', 'q1', '1');
  await app.connect('q1', 'q0', '0, 1');
  const panel = app.definition();
  await expect(panel).toContainText('= (Q, Σ, δ, q0, F)');
  await expect(panel).toContainText('= {q0, q1}');
  await expect(panel).toContainText('= {0, 1}');
  await expect(panel).toContainText('= {q1}');
  await expect(panel.getByRole('row')).toHaveText(['δ01', '→ q0q1', '* q1q0q0']);
  await expect(panel).toContainText('Incomplete: q0 has no move on 0');

  await panel.getByRole('row').nth(1).getByRole('button').click();
  await expect(app.transition('q0', 'q1')).toHaveAttribute('aria-pressed', 'true');
  await expect(app.transition('q1', 'q0')).toHaveAttribute('aria-pressed', 'false');
  // The other way round.
  await app.transition('q1', 'q0').locator('tspan').click();
  await expect(panel.getByRole('button', { pressed: true })).toHaveCount(2);
});

test('an empty canvas invites to draw and cannot run', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await expect(page.getByText('Draw your first state')).toBeVisible();
  for (const name of ['Step through', 'Run', 'Test many']) {
    await expect(page.getByRole('button', { name, exact: true })).toBeDisabled();
  }
  await page.getByRole('button', { name: 'Add a state' }).click();
  await expect(app.state('q0')).toBeInViewport({ ratio: 1 });
  await expect(page.getByText('Draw your first state')).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+z');
  await app.canvas().dblclick({ position: { x: 200, y: 200 } });
  await expect(app.state('q0')).toHaveAccessibleName('q0, initial');
});

test('a machine that cannot run says why and shows where', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Moore machine');
  await app.addState(250, 300);
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  const problem = page.getByRole('main').getByRole('alert');
  await expect(problem).toContainText('q0 needs an output.');
  await app.canvas().click({ position: { x: 60, y: 600 } });
  await problem.getByRole('button', { name: 'Show it' }).click();
  await expect(app.state('q0')).toHaveAttribute('aria-pressed', 'true');
});

test('AC07 a pushdown automaton can accept by empty stack', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Pushdown automaton');
  await app.addState(250, 300);
  await app.connect('q0', 'q0', 'a, Z; ε');
  await expect(app.definition()).toContainText('δ(q0, a, Z) = (q0, ε)');
  await expect(await app.run('a')).toContainText('Rejected');
  await page.getByRole('button', { name: 'Stop and edit' }).click();
  await page.getByLabel('Accepts by').selectOption('Empty stack');
  await expect(await app.run('a')).toContainText('Accepted');
});

test('the number of tapes can change with transitions in place', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Turing machine');
  await app.addState(250, 300);
  await app.connect('q0', 'q0', '1; 1, R');
  const tapes = page.getByLabel('Tapes', { exact: true });
  await tapes.selectOption('2');
  const dialog = page.getByRole('dialog', { name: 'Change to 2 tapes?' });
  await expect(dialog).toContainText('Every transition gets a blank and S for the new tape.');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(tapes).toHaveValue('1');
  await tapes.selectOption('2');
  await dialog.getByRole('button', { name: 'Change' }).click();
  await expect(app.transition('q0', 'q0')).toHaveText('1, □; 1, □, R, S');
});

test('a long table shows eight rows first', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(100, 200);
  await app.connect('q0', 'q0', '0, 1, 2, 3, 4, 5, 6, 7, 8, 9');
  await page.keyboard.press('s');
  for (let i = 0; i < 9; i++) await app.canvas().click({ position: { x: 200 + 70 * i, y: 450 } });
  await expect(app.states()).toHaveCount(10);
  await expect(app.definition().getByRole('row')).toHaveCount(9);
  await app.definition().getByRole('button', { name: 'Show all 10 rows' }).click();
  await expect(app.definition().getByRole('row')).toHaveCount(11);
  await expect(app.transition('q0', 'q0')).toHaveText(/0, 1, 2, 3, \+6$/);
});

test('a deterministic automaton can be completed', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(200, 300);
  await app.connect('q0', 'q0', 'a');
  await app.addState(500, 300);
  await app.connect('q0', 'q1', 'b');
  await app.menu('Check', 'Complete with a trap state');
  await page.getByRole('button', { name: 'Open result as new file' }).click();
  await expect(app.definition()).toContainText('Complete: no missing transitions');
  await expect(app.state('trap')).toBeVisible();
});
