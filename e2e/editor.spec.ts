import { App, box } from './app';
import { expect, test } from './fixtures';

test.beforeEach(async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
});

test('a student marks a state as accepting', async ({ page }) => {
  const app = new App(page);
  await app.addState(200, 300);
  await app.toggleAccepting('q0');
  await expect(app.state('q0')).toHaveAccessibleName(/accepting/);
});

test('Backspace deletes the selected state and its transitions', async ({ page }) => {
  const app = new App(page);
  await app.addState(200, 300);
  await app.addState(500, 300);
  await app.connect('q0', 'q1', 'a');
  await app.connect('q1', 'q1', 'b');
  await app.state('q0').click();
  await page.keyboard.press('Backspace');
  await expect(app.state('q0')).toHaveCount(0);
  await expect(app.transition('q0', 'q1')).toHaveCount(0);
  await expect(app.transition('q1', 'q1')).toBeVisible();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(app.state('q0')).toBeVisible();
  await expect(app.transition('q0', 'q1')).toBeVisible();
});

test('Backspace in a label field only edits text', async ({ page }) => {
  const app = new App(page);
  await app.addState(200, 300);
  await app.addState(500, 300);
  await app.connect('q0', 'q1', 'ab');
  await app.state('q0').click();
  await app.transition('q0', 'q1').click();
  const field = app.canvas().getByRole('textbox');
  await field.press('End');
  await field.press('Backspace');
  await field.press('Enter');
  await expect(app.state('q0')).toBeVisible();
  await expect(app.transition('q0', 'q1')).toHaveAccessibleName('Transition q0 to q1 on a');
});

test('a note can be dragged', async ({ page }) => {
  const app = new App(page);
  await page.getByRole('button', { name: 'Add Sticky Note Annotation' }).click();
  const note = page.locator('.react-flow__node-annotationNode');
  const before = await box(note);
  await app.drag(note, { x: before.x + 300, y: before.y + 200 });
  const after = await box(note);
  expect(after.x - before.x).toBeGreaterThan(100);
  expect(after.y - before.y).toBeGreaterThan(60);
});

test('loops and opposite transitions are readable', async ({ page }) => {
  const app = new App(page);
  await app.addState(250, 300);
  await app.addState(500, 300);
  await app.connect('q0', 'q0', '0');
  await app.connect('q0', 'q1', '1');
  await app.connect('q1', 'q0', '1');
  const boxes = [
    await box(app.transition('q0', 'q0')),
    await box(app.transition('q0', 'q1')),
    await box(app.transition('q1', 'q0')),
    await box(app.state('q0')),
    await box(app.state('q1')),
  ];
  for (const [i, a] of boxes.entries()) {
    for (const b of boxes.slice(i + 1)) {
      const apart =
        a.x + a.width <= b.x ||
        b.x + b.width <= a.x ||
        a.y + a.height <= b.y ||
        b.y + b.height <= a.y;
      expect(apart).toBe(true);
    }
  }
});

test('the selected state and transition look different', async ({ page }) => {
  const app = new App(page);
  await app.addState(200, 300);
  await app.addState(500, 300);
  await app.connect('q0', 'q1', 'a');
  const pane = app.canvas().locator('.react-flow__pane');
  const circle = app.state('q0').locator('.rounded-full').first();
  const outline = (): Promise<string> => circle.evaluate((el) => getComputedStyle(el).outlineStyle);
  const line = app.canvas().locator('.react-flow__edge-path');
  const stroke = (): Promise<string> => line.evaluate((el) => getComputedStyle(el).stroke);

  await pane.click({ position: { x: 5, y: 5 } });
  await expect.poll(outline).toBe('none');
  const plain = await stroke();
  await app.state('q0').click();
  await expect.poll(outline).toBe('solid');
  const from = await box(app.state('q0'));
  await page.mouse.click(from.x + from.width + 40, from.y + from.height / 2);
  await expect.poll(stroke).not.toBe(plain);
});

test('a note stays visible while the selection changes', async ({ page }) => {
  const app = new App(page);
  await app.addState(200, 300);
  await page.getByRole('button', { name: 'Add Sticky Note Annotation' }).click();
  const note = page.locator('.react-flow__node-annotationNode');
  await expect(note).toBeVisible();
  await note.evaluate((el) => {
    new MutationObserver(() => {
      if (getComputedStyle(el).visibility === 'hidden') el.dataset.blinked = 'yes';
    }).observe(el, { attributes: true, attributeFilter: ['style'] });
  });
  await app
    .canvas()
    .locator('.react-flow__pane')
    .click({ position: { x: 5, y: 5 } });
  await app.state('q0').click();
  await expect(note).toBeVisible();
  await expect(note).not.toHaveAttribute('data-blinked');
});

test('selecting text in a note does not move it', async ({ page }) => {
  const app = new App(page);
  await page.getByRole('button', { name: 'Add Sticky Note Annotation' }).click();
  const note = page.locator('.react-flow__node-annotationNode');
  await note.locator('.cursor-text').click();
  const field = note.getByRole('textbox');
  await field.fill('some longer text');
  const before = await box(note);
  const inside = await box(field);
  await app.drag(field, { x: inside.x + inside.width - 4, y: inside.y + inside.height - 4 });
  expect(await box(note)).toEqual(before);
});
