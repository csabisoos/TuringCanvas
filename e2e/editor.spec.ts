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
