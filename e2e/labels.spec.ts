import { App, type FileKind } from './app';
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
