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
  await page.getByRole('button', { name: 'Add Sticky Note Annotation' }).click();
  await expect(page.getByText('Saved in this browser')).toBeVisible();

  await page.reload();
  await app.openRecent('Untitled');
  await expect(app.state('q0')).toHaveAccessibleName(/initial/);
  await expect(app.state('q1')).toHaveAccessibleName(/accepting/);
  await expect(app.transition('q0', 'q1')).toHaveText('a, Z; aZ');
  await expect(page.locator('.react-flow__node-annotationNode')).toHaveCount(1);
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
    await page.getByRole('button', { name: 'Switch to Simulate' }).click();
    await expect(page.getByText('PDA Stack Visualizer')).toBeVisible();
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
    const states = app.canvas().getByRole('img', { name: /state/ });
    const names = await states.evaluateAll((all) => all.map((s) => s.ariaLabel));
    expect(names.length).toBeGreaterThan(0);
    await app.openFile(`${JSON_FILES}/junk.json`);
    await expect(page.getByRole('alert')).toContainText('not a TuringCanvas or JFLAP file');
    expect(await states.evaluateAll((all) => all.map((s) => s.ariaLabel))).toEqual(names);
    await page.getByRole('alert').getByRole('button', { name: 'Close' }).click();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
});

test('a JFLAP pushdown automaton opens and can be saved as .jff again', async ({ page }, info) => {
  const app = new App(page);
  await app.open();
  await app.openFile('tests/fixtures/jflap/opendsa/WwrPDA.jff');
  const states = app.canvas().getByRole('img', { name: /state/ });
  await expect(states.first()).toBeInViewport();
  const names = await states.evaluateAll((all) => all.map((s) => s.ariaLabel));

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save as .jff' }).click();
  const copy = info.outputPath('copy.jff');
  await (await download).saveAs(copy);
  const xml = await readFile(copy, 'utf8');
  expect(xml).toContain('<type>pda</type>');
  expect(xml).toContain('<pop>');

  // Leave edit mode, so that its return shows that the copy has opened.
  await page.getByRole('button', { name: 'Switch to Simulate' }).click();
  await app.openFile(copy);
  await expect(page.getByRole('button', { name: 'Switch to Simulate' })).toBeVisible();
  await expect(states).toHaveCount(names.length);
  expect(await states.evaluateAll((all) => all.map((s) => s.ariaLabel))).toEqual(names);
});

test('every edit can be undone', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(200, 300);
  await app.addState(500, 300);
  const q0 = app.state('q0');
  const undo = page.getByRole('button', { name: 'Undo canvas action' });
  /** What the user sees: states with their marks and places, transitions, notes. */
  const drawing = (): Promise<string[]> =>
    app
      .canvas()
      .evaluate((canvas) => [
        ...[...canvas.querySelectorAll<HTMLElement>('.react-flow__node')].map(
          (n) =>
            `${n.style.transform} ${n.querySelector('[role=img]')?.ariaLabel ?? ''} ${n.innerText}`,
        ),
        ...[...canvas.querySelectorAll('[aria-label^=Transition]')].map((t) => t.ariaLabel ?? ''),
      ]);

  const edits: [string, () => Promise<void>][] = [
    ['add', () => page.getByRole('button', { name: 'Add State', exact: true }).click()],
    [
      'rename',
      async () => {
        await q0.getByText('q0').dblclick();
        await app.canvas().getByRole('textbox').fill('start');
        await page.keyboard.press('Enter');
      },
    ],
    ['mark', () => app.toggleAccepting('q1')],
    [
      'connect',
      async () => {
        await app.drawTransition('q0', 'q1');
      },
    ],
    ['drag', () => app.drag(app.state('q1'), { x: 900, y: 500 })],
    ['note', () => page.getByRole('button', { name: 'Add Sticky Note Annotation' }).click()],
  ];
  for (const [name, change] of edits) {
    const before = await drawing();
    await change();
    await expect.poll(drawing, name).not.toEqual(before);
    await undo.click();
    await expect.poll(drawing, name).toEqual(before);
  }

  await app.connect('q0', 'q1', 'a');
  const before = await drawing();
  const later: [string, () => Promise<void>][] = [
    [
      'relabel',
      async () => {
        await app.transition('q0', 'q1').click();
        await app.canvas().getByRole('textbox').fill('a, b');
        await page.keyboard.press('Enter');
      },
    ],
    [
      'delete',
      async () => {
        await q0.click();
        await page.keyboard.press('Delete');
      },
    ],
    ['clear', () => page.getByRole('button', { name: 'Clear all states and transitions' }).click()],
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
  const field = app.canvas().getByRole('textbox');
  await field.fill('a');
  await field.press('Enter');
  await expect(app.canvas().getByRole('alert')).toContainText('Add the output after a slash');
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
  await page.getByRole('button', { name: 'Save a copy' }).click();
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
    await page.getByRole('button', { name: 'Open Transducer Conversion Modal' }).click();
    page.once('dialog', (dialog) => void dialog[answer]());
    await page.getByRole('button', { name: /^Apply/ }).click();
  };
  await convert('dismiss');
  await expect(app.transition('q0', 'q0')).toHaveText('a/1');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await convert('accept');
  await expect(app.transition('q0', 'q0')).toHaveCount(0);
});

test('an expression with a comma is not turned into a wrong automaton', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await page.getByRole('button', { name: /Regular Expression to NFA/ }).click();
  await page.getByLabel('Regular Expression').fill('a,b');
  await page.getByRole('button', { name: /Generate|Compile/ }).click();
  await expect(page.getByRole('alert')).toContainText('cannot be symbols');
});

test('text in a note is saved while it is typed', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await page.getByRole('button', { name: 'Add Sticky Note Annotation' }).click();
  const note = page.locator('.react-flow__node-annotationNode');
  await note.getByText('Click to write note...').click();
  await note.getByRole('textbox').pressSequentially('long text');
  await expect(page.getByText('Saved in this browser')).toBeVisible();
  await page.reload();
  await app.openRecent('Untitled');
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
    const circles = [...canvas.querySelectorAll('.react-flow__node')].map((node) => {
      const { x, y, width, height } = node.getBoundingClientRect();
      return { x: x + width / 2, y: y + height / 2, radius: width / 2 };
    });
    return [...canvas.querySelectorAll('[aria-label^=Transition]')]
      .filter((label) => {
        const { left, right, top, bottom } = label.getBoundingClientRect();
        return circles.some(({ x, y, radius }) => {
          const dx = Math.max(left - x, x - right, 0);
          const dy = Math.max(top - y, y - bottom, 0);
          return Math.hypot(dx, dy) < radius;
        });
      })
      .map((label) => label.ariaLabel);
  });
  expect(covered).toEqual([]);

  await labels.first().click();
  const hint = app.canvas().getByText(/^Read, pop; push/);
  expect(
    await hint.evaluate((el) => {
      const { left, right, top, height } = el.getBoundingClientRect();
      return [left + 2, right - 2].every((x) =>
        el.contains(document.elementFromPoint(x, top + height / 2)),
      );
    }),
  ).toBe(true);
});
