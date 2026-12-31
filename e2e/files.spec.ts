import { readFile } from 'node:fs/promises';
import { App } from './app';
import { expect, test } from './fixtures';

const JSON_FILES = 'tests/fixtures/json';

test('AC04 a reload keeps the drawing', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Pushdown automaton');
  await app.addState(200, 300);
  await app.addState(500, 300);
  await app.toggleAccepting('q1');
  await app.connect('q0', 'q1', 'a, Z; aZ');
  await app.addNote(700, 300, 'remember');
  await expect(page.getByText('Saved in this browser')).toBeVisible();

  await page.reload();
  await expect(app.state('q0')).toHaveAccessibleName(/initial/);
  await expect(app.state('q1')).toHaveAccessibleName(/accepting/);
  await expect(app.transition('q0', 'q1')).toHaveText('a, Z; aZ');
  await expect(app.notes()).toHaveText('remember');
  await app.stepThrough('a');
  await app.nextStep();
  await expect(app.result()).toContainText('Accepted');
});

test.describe('AC06 files of the old version', () => {
  test('open as the right kind', async ({ page }) => {
    const app = new App(page);
    await app.open();
    await app.openFile(`${JSON_FILES}/old-pda.json`);
    await expect(
      app
        .canvas()
        .getByRole('button', { name: /^Transition .*;/ })
        .first(),
    ).toBeVisible();
    await expect(app.definition()).toContainText('Pushdown automaton');
  });

  test('ask for the kind if it is not clear', async ({ page }) => {
    const app = new App(page);
    await app.open();
    await app.openFile(`${JSON_FILES}/old-ambiguous.json`);
    const question = page.getByRole('dialog', { name: 'Which kind of machine is this?' });
    await question.getByRole('button', { name: 'Finite automaton' }).click();
    await expect(question).toHaveCount(0);
    await expect(app.state('q0')).toBeVisible();
  });

  test('leave the drawing alone if they are broken', async ({ page }) => {
    const app = new App(page);
    await app.open();
    await app.openFile(`${JSON_FILES}/old-fa.json`);
    const states = app.states();
    await expect(states.first()).toBeVisible();
    const names = await states.evaluateAll((all) => all.map((s) => s.ariaLabel));
    expect(names.length).toBeGreaterThan(0);
    await app.openFile(`${JSON_FILES}/junk.json`);
    await expect(page.getByRole('alert')).toContainText('not a TuringCanvas or JFLAP file');
    expect(await states.evaluateAll((all) => all.map((s) => s.ariaLabel))).toEqual(names);
    await page.getByRole('alert').getByRole('button', { name: 'Dismiss' }).click();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
});

test('a JFLAP pushdown automaton opens and can be saved as .jff again', async ({ page }, info) => {
  const app = new App(page);
  await app.open();
  await app.openFile('tests/fixtures/jflap/opendsa/WwrPDA.jff');
  const states = app.states();
  await expect(states.first()).toBeInViewport();
  const names = await states.evaluateAll((all) => all.map((s) => s.ariaLabel));

  const download = page.waitForEvent('download');
  await app.fileMenu('Save as JFLAP');
  const copy = info.outputPath('copy.jff');
  await (await download).saveAs(copy);
  const xml = await readFile(copy, 'utf8');
  expect(xml).toContain('<type>pda</type>');
  expect(xml).toContain('<pop>');

  const before = page.url();
  await app.openFile(copy);
  await expect(page).not.toHaveURL(before);
  await expect(states).toHaveCount(names.length);
  expect(await states.evaluateAll((all) => all.map((s) => s.ariaLabel))).toEqual(names);
});

test('AC03 every edit can be undone and done again', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(200, 300);
  await app.addState(500, 300);
  const q0 = app.state('q0');
  const undo = page.getByRole('button', { name: 'Undo', exact: true });
  /** What the user sees: states with their marks and places, transitions, notes. */
  const drawing = (): Promise<string[]> =>
    app
      .canvas()
      .evaluate((canvas) => [
        ...[...canvas.querySelectorAll<HTMLElement>('.react-flow__node')].map(
          (n) => `${n.style.transform} ${n.querySelector('[role=button]')?.ariaLabel ?? ''}`,
        ),
        ...[...canvas.querySelectorAll('[aria-label^=Transition]')].map((t) => t.ariaLabel ?? ''),
      ]);

  const edits: [string, () => Promise<void>][] = [
    ['add', (): Promise<void> => app.addState(350, 500)],
    [
      'rename',
      async (): Promise<void> => {
        await q0.dblclick();
        await app.canvas().getByRole('textbox').fill('start');
        await page.keyboard.press('Enter');
      },
    ],
    ['mark', (): Promise<void> => app.toggleAccepting('q1')],
    [
      'connect',
      async (): Promise<void> => {
        await app.connect('q0', 'q1', 'a');
      },
    ],
    ['drag', (): Promise<void> => app.drag(app.state('q1'), { x: 900, y: 500 })],
    ['note', (): Promise<void> => app.addNote(700, 200, 'text')],
    [
      'arrange',
      async (): Promise<void> => {
        await page.getByRole('button', { name: 'Arrange' }).click();
        await page.getByRole('menuitem', { name: 'Layers' }).click();
      },
    ],
  ];
  for (const [name, change] of edits) {
    const before = await drawing();
    await change();
    await expect.poll(drawing, name).not.toEqual(before);
    const after = await drawing();
    await undo.click();
    await expect.poll(drawing, name).toEqual(before);
    await page.getByRole('button', { name: 'Redo', exact: true }).click();
    await expect.poll(drawing, name).toEqual(after);
    await undo.click();
  }

  await app.connect('q0', 'q1', 'a');
  const before = await drawing();
  const later: [string, () => Promise<void>][] = [
    [
      'relabel',
      async (): Promise<void> => {
        await app.transition('q0', 'q1').dblclick();
        await app.labelField().fill('a, b');
        await page.keyboard.press('Enter');
      },
    ],
    [
      'delete',
      async (): Promise<void> => {
        await q0.click();
        await page.keyboard.press('Delete');
      },
    ],
    [
      'delete several',
      async (): Promise<void> => {
        await q0.click();
        await app.state('q1').click({ modifiers: ['Shift'] });
        await page.getByRole('button', { name: 'Delete', exact: true }).click();
      },
    ],
  ];
  for (const [name, change] of later) {
    await change();
    await expect.poll(drawing, name).not.toEqual(before);
    await undo.click();
    await expect.poll(drawing, name).toEqual(before);
  }
});

test('a label that cannot be read stays open with an explanation', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Mealy machine');
  await app.addState(300, 300);
  await app.drawTransition('q0', 'q0');
  const field = app.labelField();
  await field.fill('a');
  await field.press('Enter');
  await expect(app.canvas()).toContainText('Add the output after a slash');
  await field.fill('a/x');
  await field.press('Enter');
  await expect(app.transition('q0', 'q0')).toHaveText('a/x');
});

test('the user is told when the browser cannot store the file', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await page.evaluate(() => {
    Storage.prototype.setItem = (): void => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await app.newFile('Finite automaton');
  await app.addState(200, 300);
  await expect(page.getByText('Not saved')).toBeVisible();
  const download = page.waitForEvent('download');
  await app.fileMenu('Save a copy');
  expect((await download).suggestedFilename()).toBe('Untitled.json');
});

test('a conversion asks before it replaces a drawing that is not saved', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await page.evaluate(() => {
    Storage.prototype.setItem = (): void => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await app.newFile('Mealy machine');
  await app.addState(200, 300);
  await app.connect('q0', 'q0', 'a/1');
  await expect(page.getByText('Not saved')).toBeVisible();
  const convert = async (answer: 'accept' | 'dismiss'): Promise<void> => {
    page.once('dialog', (dialog) => void dialog[answer]());
    await page.getByRole('button', { name: 'Open result as new file' }).click();
  };
  await app.menu('Convert', 'To a Moore machine');
  await page.getByRole('button', { name: 'Finish all steps' }).click();
  await convert('dismiss');
  await expect(app.transition('q0', 'q0')).toHaveText('a/1');
  await convert('accept');
  await expect(app.transition('q0', 'q0')).toHaveCount(0);
});

test('an expression with a comma is not turned into a wrong automaton', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Regular expression');
  await page.getByRole('textbox', { name: 'Expression' }).fill('a,b');
  await expect(page.getByRole('main')).toContainText(
    'The letter , has another meaning in the labels',
  );
  await expect(page.getByRole('button', { name: 'Open in editor' })).toBeDisabled();
});

test('text in a note is saved while it is typed', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.tool('Note').click();
  await app.canvas().click({ position: { x: 300, y: 300 } });
  const note = app.notes();
  await app.canvas().getByRole('textbox', { name: 'Note' }).pressSequentially('long text');
  await expect(page.getByText('Saved in this browser')).toBeVisible();
  await page.reload();
  await expect(note).toContainText('long text');
});

test('labels of an opened file are not covered by states', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.openFile('tests/fixtures/jflap/opendsa/WwrPDA.jff');
  const labels = app.canvas().getByRole('button', { name: /^Transition / });
  await expect(labels.first()).toBeVisible();
  /** Labels whose box touches the circle of a state. */
  const covered = await app.canvas().evaluate((canvas) => {
    const circles = [...canvas.querySelectorAll('[data-state-id]')].map((node) => {
      const { x, y, width, height } = node.getBoundingClientRect();
      return { x: x + width / 2, y: y + height / 2, radius: width / 2 };
    });
    return [...canvas.querySelectorAll('[data-transition-id] tspan')]
      .filter((label) => {
        const { left, right, top, bottom } = label.getBoundingClientRect();
        return circles.some(({ x, y, radius }) => {
          const dx = Math.max(left - x, x - right, 0);
          const dy = Math.max(top - y, y - bottom, 0);
          return Math.hypot(dx, dy) < radius;
        });
      })
      .map((label) => label.textContent);
  });
  expect(covered).toEqual([]);

  await labels.first().dblclick();
  await expect(app.labelField()).toBeInViewport({ ratio: 1 });
});
