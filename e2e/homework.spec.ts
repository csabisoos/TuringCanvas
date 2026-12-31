import { App } from './app';
import { expect, test } from './fixtures';

/** Binary numbers divisible by 3; the state is the remainder. */
async function drawMultiplesOfThree(app: App): Promise<void> {
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(200, 350);
  await app.addState(450, 350);
  await app.addState(700, 350);
  await app.connect('q0', 'q0', '0');
  await app.connect('q0', 'q1', '1');
  await app.connect('q1', 'q0', '1');
  await app.connect('q1', 'q2', '0');
  await app.connect('q2', 'q1', '0');
  await app.connect('q2', 'q2', '1');
  await app.toggleAccepting('q0');
}

async function run(app: App, input: string): Promise<void> {
  await app.stepThrough(input);
  let steps = input.length;
  while (steps-- > 0) await app.nextStep();
}

test('AC01 a student draws the DFA for multiples of 3 and runs it', async ({ page }) => {
  const app = new App(page);
  await drawMultiplesOfThree(app);
  await run(app, '110');
  await expect(app.result()).toContainText('Accepted');
  await expect(app.result()).toContainText('The input is read and q0 is an accepting state.');
  await run(app, '101');
  await expect(app.result()).toContainText('Rejected');
  await expect(app.result()).toContainText('q2 is not an accepting state');
});

test('the drawing survives a run', async ({ page }) => {
  const app = new App(page);
  await drawMultiplesOfThree(app);
  const labels = (): Promise<string[]> =>
    app
      .canvas()
      .getByRole('button', { name: /^Transition / })
      .evaluateAll((all) => all.map((e) => e.getAttribute('aria-label') ?? '').sort());
  const before = await labels();
  expect(before).toHaveLength(6);
  await app.stepThrough('110');
  await page.getByRole('button', { name: 'Stop and edit' }).click();
  expect(await labels()).toEqual(before);
  for (const name of ['q0', 'q1', 'q2']) await expect(app.state(name)).toBeVisible();
  await expect(app.state('q0')).toHaveAccessibleName('q0, initial, accepting');
});
