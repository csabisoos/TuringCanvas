import { App, centre, type FileKind } from './app';
import { expect, test } from './fixtures';

/** A label as typed, as shown, and one with its exact error. */
const KINDS: {
  kind: FileKind;
  good: string;
  shown: string;
  bad: string;
  error: string | RegExp;
}[] = [
  {
    kind: 'Finite automaton',
    good: '1,0',
    shown: '1, 0',
    bad: '0/1',
    error: /cannot be symbols/,
  },
  {
    kind: 'Pushdown automaton',
    good: 'a,Z;aZ',
    shown: 'a, Z; aZ',
    bad: 'a, Z',
    error: 'Add the push part after a semicolon, for example a, Z; aZ.',
  },
  { kind: 'Turing machine', good: '0;1,R', shown: '0; 1, R', bad: '0; 1', error: /move|L, R/i },
  { kind: 'Mealy machine', good: 'a/x', shown: 'a/x', bad: 'a', error: /output after a slash/ },
  { kind: 'Moore machine', good: 'a, b', shown: 'a, b', bad: '', error: /./ },
];

for (const { kind, good, shown, bad, error } of KINDS) {
  test(`labels of a ${kind}`, async ({ page }) => {
    const app = new App(page);
    await app.open();
    await app.newFile(kind);
    await app.addState(250, 300);
    await app.addState(550, 300);
    await app.drawTransition('q0', 'q1');
    const field = app.labelField();
    await field.fill(bad);
    await field.press('Enter');
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    const message = page.locator(`[id="${(await field.getAttribute('id')) ?? ''}-error"]`);
    await expect(message).toHaveText(error);
    await field.press('Escape');
    // Nothing was half saved.
    await expect(field).toHaveCount(0);
    await expect(app.transition('q0', 'q1')).toHaveCount(0);

    await app.connect('q0', 'q1', good);
    const transition = app.transition('q0', 'q1');
    await expect(transition).toHaveText(shown);
    // Clicking elsewhere keeps the old label if the new one cannot be read, else saves it.
    await transition.dblclick();
    await field.fill(kind === 'Moore machine' ? 'ε' : 'x;;;');
    await app.canvas().click({ position: { x: 60, y: 600 } });
    await expect(field).toHaveCount(0);
    await expect(transition).toHaveText(shown);
  });
}

test('clicking elsewhere saves a label that can be read', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(250, 300);
  await app.connect('q0', 'q0', 'a');
  await app.transition('q0', 'q0').locator('tspan').dblclick();
  await app.labelField().fill('b');
  await app.canvas().click({ position: { x: 60, y: 600 } });
  await expect(app.transition('q0', 'q0')).toHaveText('b');
});

test('a second transition between the same states adds a label', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(250, 300);
  await app.addState(550, 300);
  await app.connect('q0', 'q1', 'a');
  await app.connect('q0', 'q1', 'b');
  await expect(app.transition('q0', 'q1')).toHaveCount(1);
  await expect(app.transition('q0', 'q1')).toHaveText('a, b');
});

test('two clicks connect as well as a drag, and Escape cancels', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(250, 300);
  await app.addState(550, 300);
  await app.tool('Transition').click();
  await app.state('q0').click();
  await page.keyboard.press('Escape');
  await app.state('q1').click();
  await app.state('q0').click();
  await expect(app.labelField()).toHaveAccessibleName('Read on q1 to q0');
  // An empty field is ε in a finite automaton.
  await app.labelField().press('Enter');
  await expect(app.transition('q1', 'q0')).toHaveText('ε');
});

test('deleting the first state ends drawing a transition', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(250, 300);
  await app.addState(550, 300);
  await app.tool('Transition').click();
  await app.state('q1').click();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(app.state('q1')).toHaveCount(0);
  await app.state('q0').click();
  await expect(app.labelField()).toHaveCount(0);
});

test('undoing the target ends drawing a transition too', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(250, 300);
  await app.addState(550, 300);
  await app.tool('Transition').click();
  await app.state('q0').click();
  await app.state('q1').hover();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(app.states()).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(app.canvas().getByRole('textbox')).toHaveCount(0);
});

test('T after a click on a state goes on with the mouse', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(250, 300);
  await app.addState(550, 300);
  await app.state('q0').click();
  await page.keyboard.press('t');
  await expect(app.tool('Transition')).toHaveAttribute('aria-pressed', 'true');
  await app.state('q1').click();
  await expect(app.labelField()).toHaveAccessibleName('Read on q0 to q1');
});

test('leaving a field without typing changes nothing', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(250, 300);
  await app.addState(550, 300);
  await app.drawTransition('q0', 'q1');
  await app.canvas().click({ position: { x: 60, y: 600 } });
  await expect(app.labelField()).toHaveCount(0);
  await expect(app.transition('q0', 'q1')).toHaveCount(0);

  await page.getByRole('link', { name: 'TuringCanvas' }).click();
  await app.newFile('Moore machine');
  await app.addState(250, 300);
  await app.state('q0').click();
  await app.stateBar('q0').getByRole('button', { name: 'Output' }).click();
  await expect(app.canvas().getByRole('textbox')).toBeFocused();
  await app.canvas().click({ position: { x: 60, y: 600 } });
  await expect(app.canvas().getByRole('textbox')).toHaveCount(0);
  await expect(page.getByRole('main')).toContainText('q0 needs an output.');
});

test('Shift adds a state to the selection', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(250, 300);
  await app.addState(550, 300);
  await app.state('q0').click();
  await app.state('q1').click({ modifiers: ['Shift'] });
  await page.keyboard.press('Delete');
  await expect(app.states()).toHaveCount(0);
});

test('keys do not reach the drawing behind the LaTeX window', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(250, 300);
  await app.state('q0').click();
  await app.fileMenu('Export LaTeX');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Delete');
  await expect(app.states()).toHaveCount(1);
});

test.describe('with fingers', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test('a pinch that starts on a state draws no transition', async ({ page }) => {
    const app = new App(page);
    await app.open();
    await app.newFile('Finite automaton');
    await app.addState(120, 200);
    await app.tool('Transition').click();
    const a = await centre(app.state('q0'));
    const touch = await page.context().newCDPSession(page);
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...points: object[]): unknown =>
      touch.send('Input.dispatchTouchEvent', { type, touchPoints: points as never });
    const other = { x: a.x + 60, y: a.y + 200 };
    await send('touchStart', { ...a, id: 0 });
    await send('touchStart', { ...a, id: 0 }, { ...other, id: 1 });
    for (const by of [15, 30, 45]) {
      const first = { x: a.x - by, y: a.y - by, id: 0 };
      await send('touchMove', first, { x: other.x + by, y: other.y + by, id: 1 });
    }
    await send('touchEnd');
    // Whatever the fingers began would be on screen after the next picture.
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(done)));
    await expect(app.labelField()).toHaveCount(0);
  });
});

test('a state cannot take the name of another one', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(250, 300);
  await app.addState(550, 300);
  await app.state('q1').dblclick();
  const field = app.canvas().getByRole('textbox', { name: 'Name of q1' });
  await field.fill('q0');
  await expect(app.canvas().getByRole('alert')).toContainText('q0');
  await field.press('Enter');
  await expect(field).toBeVisible();
  await field.fill('end');
  await field.press('Enter');
  await expect(app.state('end')).toBeFocused();
});

test('a Moore state has an output, also ε', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Moore machine');
  await app.addState(250, 300);
  const output = async (text: string): Promise<void> => {
    await app.state('q0').click();
    await app.stateBar('q0').getByRole('button', { name: 'Output' }).click();
    const field = app.canvas().getByRole('textbox', { name: 'Output of q0' });
    await field.fill(text);
    await field.press('Enter');
  };
  await expect(app.state('q0')).toHaveAccessibleName('q0, initial, no output yet');
  await output('');
  await expect(app.state('q0')).toHaveAccessibleName('q0, initial, output ε');
  await output('1');
  await expect(app.state('q0')).toHaveAccessibleName('q0, initial, output 1');
  await output('ε');
  await expect(app.state('q0')).toHaveAccessibleName('q0, initial, output ε');
});
