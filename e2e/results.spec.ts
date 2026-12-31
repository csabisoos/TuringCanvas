import { readFile } from 'node:fs/promises';
import { App } from './app';
import { expect, test } from './fixtures';

test('AC07 a stuck pushdown automaton is rejected', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Pushdown automaton');
  await app.addState(200, 300);
  await app.addState(500, 300);
  await app.toggleAccepting('q1');
  await app.connect('q0', 'q1', 'a, Z; Z');
  await app.stepThrough('aab');
  await app.nextStep();
  await expect(app.result()).toContainText('Rejected');
  await expect(app.result()).toContainText('No branch can continue. 2 letters are still unread.');
});

test('a Turing machine that never halts has no result yet', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Turing machine');
  await app.addState(300, 300);
  await app.connect('q0', 'q0', '□; 1, R');
  await app.stepThrough('');
  await page.getByRole('button', { name: 'Fast run trace' }).click();
  await expect(page.getByRole('dialog')).toContainText('No result yet');
});

const OPENDSA = 'tests/fixtures/jflap/opendsa';
const JSON_FILES = 'tests/fixtures/json';

/** Words each machine accepts and rejects. Two files do less than their names say; see PROGRESS. */
const FILES: [string, string[], string[]][] = [
  ['DFAevena', ['', 'aa'], ['a']],
  ['NFA2DFA2a', ['ab', 'aab', 'abab'], ['', 'aba']],
  ['aRE', ['a'], ['', 'aa']],
  ['lambdaRE', [''], ['a']],
  ['WwrPDA', ['aa', 'bb'], ['', 'ab', 'abba']],
  ['EmptyStack', ['abcc', 'aabccc'], ['abc']],
  ['TManbncn', [], ['abc', 'ab', '']],
  ['TMabc', ['', 'c', 'aabbcc'], ['ba', 'aca']],
  ['TMPlusone', ['I##'], ['I']],
];

test.describe('AC05 a JFLAP file gives the same results after saving it again', () => {
  for (const [name, accepted, rejected] of FILES) {
    test(name, async ({ page }, info) => {
      const app = new App(page);
      await app.open();
      const check = async (): Promise<void> => {
        for (const word of accepted) {
          await expect(await app.runFast(word), `"${word}"`).toContainText('Accepted');
        }
        for (const word of rejected) {
          await expect(await app.runFast(word), `"${word}"`).toContainText('Rejected');
        }
        await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();
      };
      await app.openFile(`${OPENDSA}/${name}.jff`);
      await check();
      const download = page.waitForEvent('download');
      await app.fileMenu('Save as JFLAP');
      const path = info.outputPath(`${name}.jff`);
      await (await download).saveAs(path);
      expect(await readFile(path, 'utf8')).toContain('<structure>');
      await app.openFile(path);
      // The drawing before it is in a run; a file that has just opened is not.
      await expect(page.getByRole('button', { name: 'Switch to Simulate' })).toBeVisible();
      await check();
    });
  }
});

test('AC07 aⁿbⁿ accepts 200 letters', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Pushdown automaton');
  await app.addState(200, 300);
  await app.addState(500, 300);
  await app.addState(500, 500);
  await app.toggleAccepting('q2');
  await app.connect('q0', 'q0', 'a, Z; aZ|a, a; aa');
  await app.connect('q0', 'q1', 'b, a; ε');
  await app.connect('q1', 'q1', 'b, a; ε');
  await app.connect('q1', 'q2', 'ε, Z; Z');
  await expect(await app.runFast('a'.repeat(100) + 'b'.repeat(100))).toContainText('Accepted');
  await expect(await app.runFast('aab')).toContainText('Rejected');
});

test('AC08 a Turing machine adds one', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.openFile(`${JSON_FILES}/increment.json`);
  await app.stepThrough('1011');
  await expect(page.getByRole('group', { name: 'Tape 1: □□□1011□□□, head at 0' })).toBeVisible();
  await app.stepToEnd();
  await expect(app.result()).toContainText('The machine reached q2, an accepting state.');
  await expect(page.getByRole('group', { name: /^Tape 1: □□□1100□+, head at 1$/ })).toBeVisible();
  await expect(await app.runFast('111')).toContainText('Tape: 1000');
});

test('AC08 a machine with two tapes copies its input', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.openFile(`${JSON_FILES}/copy-two-tapes.json`);
  await app.stepThrough('01');
  await expect(page.getByRole('group', { name: /^Tape 2: □+, head at 0$/ })).toBeVisible();
  await app.stepToEnd();
  await expect(app.result()).toContainText('Accepted');
  for (const tape of ['1', '2']) {
    await expect(
      page.getByRole('group', { name: new RegExp(`^Tape ${tape}: □+01□+, head at 2$`) }),
    ).toBeVisible();
  }
});

test('AC08 a machine that never stops has no result yet and can go on', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.openFile(`${JSON_FILES}/never-stops.json`);
  await app.stepThrough('');
  await page.getByLabel('Simulation step scrubber').press('End');
  await expect(app.result()).toContainText('No result yet');
  await expect(app.result()).toContainText('still running after 1,000 steps');
  await page.getByRole('button', { name: 'Run 10,000 more steps' }).click();
  await expect(app.result()).toContainText('still running after 11,000 steps');
  // The head is far to the right of what fits into the panel.
  await expect(page.getByText('▲', { exact: true })).toBeInViewport({ ratio: 1 });
});

test.describe('AC09 step to the end and show the output', () => {
  for (const [file, input, output] of [
    ['mealy-inverter', '0110', '1001'],
    ['moore-mod3', '110', '0100'],
  ]) {
    test(file, async ({ page }) => {
      const app = new App(page);
      await app.open();
      await app.openFile(`${JSON_FILES}/${file}.json`);
      await app.stepThrough(input);
      await app.stepToEnd();
      await expect(app.result()).toContainText('Finished');
      await expect(app.result()).toContainText(`The output is ${output}.`);
      const result = await app.runFast(`${input}2`);
      await expect(result).toContainText('No transition');
      await expect(result).toContainText(`The output so far is ${output}.`);
      await expect(result).not.toContainText('Rejected');
    });
  }
});

test.describe('AC10 many tests agree with single runs', () => {
  for (const [file, words] of [
    [`${OPENDSA}/DFAevena.jff`, ['aa', 'a']],
    [`${OPENDSA}/EmptyStack.jff`, ['abcc', 'abc']],
    [`${OPENDSA}/TMabc.jff`, ['aabbcc', 'ba']],
    [`${JSON_FILES}/never-stops.json`, ['1', '']],
  ] as const) {
    test(file.replace(/^.*\//, ''), async ({ page }) => {
      const app = new App(page);
      await app.open();
      await app.openFile(file);
      const single: string[] = [];
      for (const word of words) {
        const dialog = await app.runFast(word);
        await expect(dialog).toContainText(/Accepted|Rejected|No result yet/);
        const text = await dialog.innerText();
        single.push(/Accepted|Rejected|No result yet/.exec(text)?.[0] ?? '');
      }
      await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();

      await page.getByRole('button', { name: 'Open multiple run batch test table' }).click();
      await page
        .getByRole('button', { name: /Import/ })
        .first()
        .click();
      // Everything is expected to be accepted, so a rejected word differs.
      await page.locator('textarea').fill(words.map((w) => `${w || 'ε'},accept`).join('\n'));
      await page.getByRole('button', { name: 'Import', exact: true }).click();
      await page.getByRole('button', { name: /Run All/ }).click();
      const rows = page
        .getByRole('row')
        .filter({ has: page.getByRole('combobox') })
        .filter({ hasNot: page.getByRole('button', { name: 'Add', exact: true }) });
      await expect(rows).toHaveCount(words.length);
      const shown = { Accepted: 'Pass', Rejected: 'Fail', 'No result yet': 'No result yet' };
      for (const [i, outcome] of single.entries()) {
        await expect(rows.nth(i)).toContainText(shown[outcome as keyof typeof shown]);
      }
    });
  }
});

test('a machine with very many branches stays usable', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Pushdown automaton');
  await app.addState(200, 200);
  await app.connect('q0', 'q0', 'ε, ε; A | ε, ε; B');
  await app.stepThrough('a');
  await page.getByLabel('Simulation step scrubber').press('End');
  await expect(app.result()).toContainText('No result yet');
  const branches = page.getByLabel('Branch:');
  await expect(branches.getByRole('option').last()).toHaveText('… and 16,284 more');
  await expect(branches.getByRole('option')).toHaveCount(101);
});

test('the computation tree tells branches that join from dead ends', async ({ page }) => {
  const app = new App(page);
  await app.open();
  await app.newFile('Finite automaton');
  for (const [x, y] of [
    [100, 200],
    [300, 100],
    [300, 300],
    [500, 200],
  ]) {
    await app.addState(x, y);
  }
  await app.toggleAccepting('q3');
  await app.connect('q0', 'q1', 'a');
  await app.connect('q0', 'q2', 'a');
  await app.connect('q1', 'q3', 'b');
  await app.connect('q2', 'q3', 'b');
  await page.getByRole('button', { name: 'Switch to Simulate' }).click();
  await page.getByRole('button', { name: 'Open nondeterministic computation tree' }).click();
  await expect(page.getByText('✓ Accept')).toBeVisible();
  await expect(page.getByText('Continues like another branch')).toBeVisible();
  await expect(page.getByText('Dead end')).toHaveCount(0);
});
