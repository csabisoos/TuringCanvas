import { App } from './app';
import { expect, test } from './fixtures';

test('a run shows its computation, and steps go both ways', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(200, 300);
  await app.addState(500, 300);
  await app.toggleAccepting('q1');
  await app.connect('q0', 'q1', 'a');
  await app.connect('q1', 'q0', 'b');
  await app.stepThrough('aba');
  const steps = page.getByRole('list', { name: 'Steps' }).getByRole('button');
  await expect(steps).toHaveCount(1);
  await expect(app.configuration()).toHaveAccessibleName('Step 0: (q0, aba)');
  await expect(app.state('q0')).toHaveAccessibleName('q0, initial, active');
  await expect(page.getByRole('img', { name: 'Input aba, 0 symbols read' })).toBeVisible();

  await page.keyboard.press('ArrowRight');
  await expect(app.configuration()).toHaveAccessibleName('Step 1: (q1, ba)');
  await page.keyboard.press('ArrowLeft');
  await expect(app.configuration()).toHaveAccessibleName('Step 0: (q0, aba)');
  await page.getByRole('button', { name: 'Skip to result' }).click();
  await expect(app.result()).toContainText('The input is read and q1 is an accepting state.');
  await expect(steps).toHaveCount(4);
  await expect(page.getByRole('main')).toContainText('step 3 of 3');
  await expect(page.getByRole('button', { name: 'Next step' })).toBeDisabled();
  // The keyboard is not lost with the button that is off now.
  await expect(page.getByRole('button', { name: 'Back', exact: true })).toBeFocused();
  await steps.nth(1).click();
  await expect(app.configuration()).toHaveAccessibleName('Step 1: (q1, ba)');
});

test('an accepting active state keeps its double circle', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(300, 300);
  await app.toggleAccepting('q0');
  await app.run('');
  const circles = app.state('q0').locator('circle');
  await expect(circles).toHaveCount(2);
  const [fill, inner] = [
    await circles.first().evaluate((c) => getComputedStyle(c).fill),
    await circles.last().evaluate((c) => getComputedStyle(c).stroke),
  ];
  expect(inner).not.toBe(fill);
});

test('nothing can be edited during a run, and the input and selection come back', async ({
  page,
}) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(200, 300);
  await app.addState(500, 300);
  await app.connect('q0', 'q1', 'a');
  await app.state('q1').click();
  await app.stepThrough('a');
  await expect(page.getByRole('toolbar', { name: 'Tools' })).toHaveCount(0);
  const before = await app.state('q0').boundingBox();
  await app.drag(app.state('q0'), { x: (before?.x ?? 0) + 200, y: (before?.y ?? 0) + 100 });
  await page.keyboard.press('Delete');
  await app.canvas().dblclick({ position: { x: 60, y: 600 } });
  await app.state('q0').dblclick();
  await expect(app.canvas().getByRole('textbox')).toHaveCount(0);
  await page.getByRole('button', { name: 'Stop and edit' }).click();
  await expect(app.states()).toHaveCount(2);
  await expect(app.state('q1')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('textbox', { name: 'Input' })).toHaveValue('a');
});

test('a run plays by itself and pauses at the result', async ({ page }) => {
  await page.goto('./#/settings');
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(300, 300);
  await app.connect('q0', 'q0', 'a');
  await app.stepThrough('aa');
  await page.getByRole('button', { name: 'Play' }).click();
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(app.result()).toContainText('Rejected');
  await expect(page.getByRole('button', { name: 'Play' })).toBeDisabled();
  // Space plays and pauses, a step by hand pauses too.
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.getByRole('main').focus();
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();
});

test('every branch of a nondeterministic run can be followed', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(200, 300);
  await app.addState(450, 300);
  await app.addState(700, 300);
  await app.toggleAccepting('q2');
  await app.connect('q0', 'q0', 'a, b');
  await app.connect('q0', 'q1', 'a');
  await app.connect('q1', 'q2', 'b');
  await app.run('ab');
  await expect(app.result()).toContainText('Accepted');
  await expect(page.getByRole('main')).toContainText('Step 2, 2 branches');
  // The accepting branch is chosen.
  await expect(app.configuration()).toHaveAccessibleName('Step 2: (q2, ε)');
  const path = page.getByRole('list', { name: 'Steps' }).getByRole('button');
  await expect(path.nth(1)).toHaveAccessibleName('Step 1: (q1, b)');
  await page.getByRole('list', { name: 'Branches' }).getByRole('button', { name: /q0/ }).click();
  await expect(path.nth(1)).toHaveAccessibleName('Step 1: (q0, b)');
});

test('a deep stack shows its top', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Pushdown automaton');
  await app.addState(300, 300);
  await app.connect('q0', 'q0', 'a, ε; a');
  await app.run('a'.repeat(30));
  await expect(page.getByText('+ 19 below')).toBeVisible();
  await expect(page.getByRole('img', { name: /^Stack, top first: a a/ })).toBeVisible();
});

test('the presentation view steps with the arrow key', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.openFile('tests/fixtures/json/increment.json');
  await app.stepThrough('1011');
  await page.getByRole('button', { name: 'Presentation view' }).click();
  await expect(page.getByRole('banner')).toHaveCount(0);
  await expect(page.getByRole('main')).toContainText('q0 1011');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('img', { name: /, head at 1$/ })).toBeVisible();
  await page.getByRole('button', { name: 'Show definition' }).click();
  await expect(app.definition()).toContainText('Turing machine');
  await page.getByRole('button', { name: 'Leave presentation view' }).click();
  await expect(page.getByRole('banner')).toBeVisible();
  await expect(page.getByRole('img', { name: /, head at 1$/ })).toBeVisible();
});
