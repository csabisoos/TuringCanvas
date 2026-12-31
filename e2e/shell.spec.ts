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
    const header = await box(page.getByRole('banner'));
    expect(canvas.height).toBeGreaterThan(500);
    expect(canvas.y).toBeGreaterThanOrEqual(header.y + header.height);
  });
}

test('every navigation item opens its own view', async ({ page }) => {
  await page.goto('./');
  for (const name of ['Settings', 'Help']) {
    await page.getByRole('banner').getByRole('link', { name }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
    await page.getByRole('link', { name: 'TuringCanvas' }).click();
    await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(name);
  }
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

test('a file has its own address', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(200, 300);
  await expect(app.saveState()).toHaveText('Saved in this browser');
  const address = page.url();
  expect(address).toMatch(/#\/file\/.+/);

  await page.reload();
  await expect(app.state('q0')).toBeVisible();

  await page.goBack();
  await expect(app.canvas()).toHaveCount(0);
  await page.goForward();
  await expect(app.state('q0')).toBeVisible();
  expect(page.url()).toBe(address);

  await page.goBack();
  await app.openRecent('Untitled');
  await expect(app.state('q0')).toBeVisible();
  expect(page.url()).toBe(address);
});

test('Back during a run and with a dialog open keeps the file', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(200, 300);
  await app.toggleAccepting('q0');
  await app.stepThrough('');
  await page.goBack();
  await expect(app.canvas()).toHaveCount(0);
  await page.goForward();
  await expect(app.state('q0')).toBeVisible();

  await app.fileMenu('Delete file');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.goForward();
  await expect(app.state('q0')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

for (const [address, text] of [
  ['#/file/nowhere', 'This file is not in this browser'],
  ['#/nonsense', 'This address leads nowhere'],
]) {
  test(`${address} returns to the start screen with a notice`, async ({ page }) => {
    await page.goto(`./${address}`);
    await expect(page.getByRole('alert')).toContainText(text);
    await expect(page).toHaveURL(/#\/$/);
    await expect(page.getByRole('main')).toBeVisible();
  });
}

test('rename in the header', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(200, 300);
  const name = page.getByRole('textbox', { name: 'File name' });

  await page.getByRole('button', { name: 'Rename Untitled' }).click();
  await expect(name).toBeFocused();
  await name.fill('Homework 4');
  await name.press('Enter');
  await expect(page.getByRole('button', { name: 'Rename Homework 4' })).toBeFocused();

  await app.fileMenu('Rename');
  await name.fill('   ');
  await name.blur();
  await expect(page.getByRole('button', { name: 'Rename Homework 4' })).toBeVisible();

  await page.getByRole('button', { name: 'Rename Homework 4' }).click();
  await name.fill('not this');
  await name.press('Escape');
  await expect(page.getByRole('button', { name: 'Rename Homework 4' })).toBeVisible();

  await expect(app.saveState()).toHaveText('Saved in this browser');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Rename Homework 4' })).toBeVisible();
});

test('delete a file', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.addState(200, 300);
  await expect(app.saveState()).toHaveText('Saved in this browser');
  const address = page.url();

  await app.fileMenu('Delete file');
  const dialog = page.getByRole('dialog', { name: 'Delete Untitled?' });
  await expect(dialog).toContainText('This cannot be undone.');
  await dialog.getByRole('button', { name: 'Keep file' }).click();
  await expect(app.state('q0')).toBeVisible();

  await app.fileMenu('Delete file');
  await dialog.getByRole('button', { name: 'Delete file' }).click();
  await expect(page).toHaveURL(/#\/$/);
  await page.goto(address);
  await expect(page.getByRole('alert')).toContainText('This file is not in this browser');
});

test('a dialog keeps the focus inside and gives it back', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await app.fileMenu('Delete file');
  const dialog = page.getByRole('dialog');
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    const outside = await page.evaluate(
      () => document.activeElement !== document.body && !document.activeElement?.closest('dialog'),
    );
    expect(outside).toBe(false);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'File', exact: true })).toBeFocused();
});

test('the menus work with the keyboard alone', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await page.getByRole('button', { name: 'File', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'New' })).toBeFocused();
  await page.keyboard.press('Escape');
  for (const [menu, item] of [
    ['Convert', 'NFA to DFA'],
    ['Check', 'Compare with another automaton'],
    ['Help', 'Guide'],
  ]) {
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: menu, exact: true })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitem', { name: item })).toBeFocused();
    await page.keyboard.press('Escape');
  }
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Help');
});

test('Ctrl+S saves a copy', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  await expect(app.canvas()).toBeVisible();
  const download = page.waitForEvent('download');
  await page.keyboard.press('ControlOrMeta+s');
  expect((await download).suggestedFilename()).toBe('Untitled.json');
});

test('grammars and expressions are files too', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await page.getByRole('button', { name: 'Grammar (CFG)', exact: true }).click();
  const rules = page.getByRole('textbox');
  await rules.fill('');
  await page.getByRole('button', { name: 'LL(1) Parser' }).click();
  await expect(page.getByRole('main')).toContainText('Write a rule first');
  await page.getByRole('button', { name: 'Rules Editor' }).click();
  await rules.fill('S -> aSb | ab\nA -> b');
  await expect(app.saveState()).toHaveText('Saved in this browser');
  await page.reload();
  await expect(rules).toHaveValue('S -> aSb | ab\nA -> b');
  await page.getByRole('button', { name: 'Balanced Parentheses' }).click();
  await expect(rules).toHaveValue(/S S/);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(rules).toHaveValue('S -> aSb | ab\nA -> b');

  await page.getByRole('link', { name: 'TuringCanvas' }).click();
  await page.getByRole('button', { name: 'Regular Expression', exact: true }).click();
  await page.getByRole('textbox').fill('(a|b)*abb');
  await expect(app.saveState()).toHaveText('Saved in this browser');
  await page.reload();
  await expect(page.getByRole('textbox')).toHaveValue('(a|b)*abb');
});

for (const width of [1440, 1024, 768, 390]) {
  test(`at ${String(width)} px everything in the header can be reached`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const app = new App(page);
    await app.open();
    await expectHeaderToFit(page, width);
    await app.newFile('Finite automaton');
    await app.addState(100, 200);
    await app.fileMenu('Rename');
    await page
      .getByRole('textbox', { name: 'File name' })
      .fill('A name of sixty characters, which is longer than any header');
    await page.keyboard.press('Enter');
    await expectHeaderToFit(page, width);
    await app.fileMenu('Delete file');
    await expect(page.getByRole('dialog')).toBeInViewport({ ratio: 1 });
  });
}

async function expectHeaderToFit(page: App['page'], width: number): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(overflow).toBeLessThanOrEqual(width);
  const controls = await page.getByRole('banner').locator('a:visible, button:visible').all();
  expect(controls.length).toBeGreaterThan(1);
  let right = 0;
  for (const control of controls) {
    const { x, width: w } = await box(control);
    expect(x).toBeGreaterThanOrEqual(right - 1);
    right = x + w;
  }
  expect(right).toBeLessThanOrEqual(width);
}

test('an error does not follow the user to another screen', async ({ page }) => {
  await page.goto('./#/file/none');
  await expect(page.getByRole('alert')).toContainText('This file is not in this browser');
  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});
