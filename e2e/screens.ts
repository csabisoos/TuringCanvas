import { expect } from '@playwright/test';
import type { App } from './app';

async function drawMultiples(app: App): Promise<void> {
  await app.newFile('Finite automaton');
  await app.addState(250, 300);
  await app.addState(550, 300);
  await app.toggleAccepting('q1');
  await app.connect('q0', 'q1', 'a');
  await app.connect('q1', 'q0', 'b');
}

async function openGrammar(app: App): Promise<void> {
  await app.newFile('Context-free grammar');
  await app.page.getByRole('button', { name: 'Paste as text' }).click();
  const dialog = app.page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('S -> aSb | A\nA -> ε | c');
  await dialog.getByRole('button', { name: 'Replace all rules' }).click();
  await expect(dialog).toHaveCount(0);
}

const grammarTab =
  (name: string) =>
  async (app: App): Promise<void> => {
    await openGrammar(app);
    await app.page.getByRole('tab', { name }).click();
  };

const link =
  (name: string) =>
  async (app: App): Promise<void> => {
    await app.page.getByRole('link', { name, exact: true }).click();
    await expect(app.page.getByRole('button', { name: 'Examples' })).toHaveCount(0);
    await expect(app.page.getByText('Loading…')).toHaveCount(0);
  };

/** Every screen in the states that look different, each reached from the start screen. */
export const SCREENS: Record<string, (app: App) => Promise<void>> = {
  start: async () => {
    // It is open already.
  },
  'start with a file': async (app) => {
    await drawMultiples(app);
    await expect(app.saveState()).toHaveText('Saved in this browser');
    await app.page.getByRole('link', { name: 'TuringCanvas' }).click();
    await expect(app.page.getByRole('region', { name: 'Recent' })).toBeVisible();
  },
  examples: async (app) => {
    await app.page.getByRole('button', { name: 'Examples' }).click();
  },
  'empty editor': (app) => app.newFile('Finite automaton'),
  'state selected': async (app) => {
    await drawMultiples(app);
    await app.state('q0').click();
    await expect(app.stateBar('q0')).toBeVisible();
  },
  'label popover': async (app) => {
    await drawMultiples(app);
    await app.transition('q0', 'q1').dblclick();
    await expect(app.labelField()).toBeVisible();
  },
  'Moore machine': async (app) => {
    await app.openFile('tests/fixtures/json/moore-mod3.json');
    await expect(app.states()).toHaveCount(3);
  },
  'pushdown automaton': async (app) => {
    await app.openExample('Even palindromes');
  },
  'two tapes': async (app) => {
    await app.openExample('Copy to a second tape');
  },
  'unusual names': async (app) => {
    await drawMultiples(app);
    await app.renameState('q0', 'a<b&c');
    await app.connect('a<b&c', 'a<b&c', '#, &, <, a');
  },
  'convert menu': async (app) => {
    await drawMultiples(app);
    await app.page.getByRole('button', { name: 'Convert', exact: true }).click();
  },
  'check menu': async (app) => {
    await drawMultiples(app);
    await app.page.getByRole('button', { name: 'Check', exact: true }).click();
  },
  'help menu': async (app) => {
    await drawMultiples(app);
    await app.page.getByRole('button', { name: 'Help', exact: true }).click();
  },
  'file menu': async (app) => {
    await drawMultiples(app);
    await app.page.getByRole('button', { name: 'File', exact: true }).click();
  },
  'run accepted': async (app) => {
    await drawMultiples(app);
    await expect(await app.run('aba')).toContainText('Accepted');
  },
  'run rejected': async (app) => {
    await drawMultiples(app);
    await expect(await app.run('ab')).toContainText('Rejected');
  },
  'run without a result': async (app) => {
    await app.openFile('tests/fixtures/json/never-stops.json');
    await expect(await app.run('')).toContainText('No result yet');
  },
  presentation: async (app) => {
    await drawMultiples(app);
    await app.stepThrough('aba');
    await app.nextStep();
    await app.page.getByRole('button', { name: 'Presentation view' }).click();
  },
  'test many': async (app) => {
    await drawMultiples(app);
    await app.menu('Check', 'Test many');
    const dialog = app.page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Paste list' }).click();
    await dialog.getByLabel('Inputs to add').fill('a  accept\nb  accept');
    await dialog.getByRole('button', { name: 'Add to the list' }).click();
    await dialog.getByRole('button', { name: 'Run all' }).click();
    await expect(dialog).toContainText('1 differs');
  },
  conversion: async (app) => {
    await drawMultiples(app);
    await app.menu('Convert', 'NFA to DFA');
    await app.page.getByRole('dialog').getByRole('button', { name: 'Next step' }).click();
  },
  compare: async (app) => {
    await drawMultiples(app);
    await app.menu('Check', 'Compare with another file');
  },
  latex: async (app) => {
    await drawMultiples(app);
    await app.fileMenu('Export LaTeX');
  },
  'delete a file': async (app) => {
    await drawMultiples(app);
    await app.fileMenu('Delete file');
  },
  regex: async (app) => {
    await app.newFile('Regular expression');
    await app.page.getByRole('textbox', { name: 'Expression' }).fill('(a|b)*abb');
    await expect(app.page.getByText('Equivalent ε-NFA, 11 states')).toBeVisible();
    const word = app.page.getByRole('textbox', { name: 'Word to test' });
    await word.fill('abb');
    await word.press('Enter');
  },
  'regex with a mistake': async (app) => {
    await app.newFile('Regular expression');
    await app.page.getByRole('textbox', { name: 'Expression' }).fill('ab(a|b');
    await expect(app.page.getByText('Close the bracket')).toBeVisible();
  },
  'grammar rules': openGrammar,
  'grammar as text': async (app) => {
    await openGrammar(app);
    await app.page.getByRole('button', { name: 'Paste as text' }).click();
  },
  'grammar simplify': grammarTab('Simplify'),
  'grammar parse': async (app) => {
    await grammarTab('Parse')(app);
    await app.page.getByRole('textbox', { name: 'Input' }).fill('acb');
    await app.page.getByRole('button', { name: 'Next step' }).click();
    await app.page.getByRole('button', { name: 'Next step' }).click();
  },
  'grammar convert': grammarTab('Convert'),
  'pumping word': link('Pumping lemma for regular languages'),
  'pumping split': async (app) => {
    await link('Pumping lemma for context-free languages')(app);
    await app.page.getByRole('button', { name: 'Suggest a word' }).click();
    await app.page.getByRole('button', { name: 'Use this word' }).click();
    await app.page.getByRole('spinbutton', { name: 'i' }).fill('2');
  },
  'pumping result': async (app) => {
    await link('Pumping lemma for regular languages')(app);
    await app.page.getByRole('button', { name: 'Suggest a word' }).click();
    await app.page.getByRole('button', { name: 'Use this word' }).click();
    await app.page.getByRole('button', { name: 'Check', exact: true }).click();
    await expect(app.page.getByRole('status', { name: 'Result' })).not.toBeEmpty();
  },
  settings: link('Settings'),
  'settings with files': async (app) => {
    await SCREENS['start with a file'](app);
    await link('Settings')(app);
  },
  help: link('Help'),
  shortcuts: async (app) => {
    await drawMultiples(app);
    await app.menu('Help', 'Keyboard shortcuts');
  },
};
