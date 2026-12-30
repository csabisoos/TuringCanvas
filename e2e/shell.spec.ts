import { App, box, type FileKind } from './app';
import { expect, test } from './fixtures';

const KINDS: FileKind[] = [
  'Finite automaton',
  'Pushdown automaton',
  'Turing machine',
  'Multi-tape Turing machine',
  'Mealy machine',
  'Moore machine',
];

test('the start screen opens without errors', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('main')).toBeVisible();
});

for (const kind of KINDS) {
  test(`a new ${kind} opens an uncovered canvas`, async ({ page }) => {
    const app = new App(page);
    await app.open();
    await app.newFile(kind);
    await expect(app.canvas()).toBeVisible();
    const canvas = await box(app.canvas());
    const navigation = await box(page.getByRole('navigation', { name: 'Main navigation' }));
    expect(canvas.height).toBeGreaterThan(500);
    expect(canvas.x).toBeGreaterThanOrEqual(navigation.x + navigation.width);
  });
}

test('every navigation item opens its own view', async ({ page }) => {
  await page.goto('./');
  const navigation = page.getByRole('navigation', { name: 'Main navigation' });
  const headings: Record<string, string> = {
    Dashboard: 'Choose a machine type to begin',
    Settings: 'Settings',
    Help: 'Help',
  };
  await expect(navigation.getByRole('button')).toHaveCount(Object.keys(headings).length);
  for (const [item, heading] of Object.entries(headings).reverse()) {
    await navigation.getByRole('button', { name: item }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
  }
});

test('collapsing the navigation gives the space to the content', async ({ page }) => {
  await page.goto('./');
  const navigation = page.getByRole('navigation', { name: 'Main navigation' });
  const widths: number[] = [];
  for (let i = 0; i < 2; i++) {
    const nav = await box(navigation);
    widths.push(nav.width);
    expect((await box(page.getByRole('main'))).x).toBe(nav.x + nav.width);
    await page.getByRole('button', { name: 'Toggle sidebar' }).click();
  }
  expect(widths[1]).toBeLessThan(widths[0] ?? 0);
});

test('one undo keypress undoes one change', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  const add = page.getByRole('button', { name: 'Add State', exact: true });
  await add.click();
  await add.click();
  await expect(app.state('q1')).toBeVisible();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(app.state('q1')).toHaveCount(0);
  await expect(app.state('q0')).toBeVisible();
});
