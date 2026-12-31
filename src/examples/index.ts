import {
  addState,
  connect,
  createDocument,
  renameState,
  setAccepting,
  setInitial,
  setOutput,
  setTests,
} from '../core/model/edit';
import { rulesFromText } from '../core/grammar/text';
import { parseLabels } from '../core/model/labels';
import type {
  DocTest,
  GraphDocument,
  GraphKind,
  MooreDocument,
  RegexDocument,
  TcDocument,
} from '../types/document';

interface Example {
  id: string;
  title: string;
  note: string;
  create: () => TcDocument;
}

type Words = Partial<Record<'accept' | 'reject' | 'open', string[]>>;

function testsOf(words: Words): DocTest[] {
  const all: [string, DocTest['expected']][] = [
    ...(words.accept ?? []).map((w): [string, 'accept'] => [w, 'accept']),
    ...(words.reject ?? []).map((w): [string, 'reject'] => [w, 'reject']),
    ...(words.open ?? []).map((w): [string, null] => [w, null]),
  ];
  return all.map(([input, expected], i) => ({ id: `t${i.toString()}`, input, expected }));
}

/**
 * States: 'q0 200 300 >*' (name, place, marks: > initial, * accepting, /1 Moore output).
 * Transitions: 'q0 q1 label text'.
 */
function machine(
  kind: GraphKind,
  name: string,
  states: string[],
  transitions: string[],
  words: Words,
  tapes = 1,
): GraphDocument {
  let doc = createDocument(kind, { name, tapes }) as GraphDocument;
  const ids = new Map<string, string>();
  for (const text of states) {
    const [state, x, y, marks = ''] = text.split(' ');
    const added = addState(doc, { x: Number(x), y: Number(y) });
    ids.set(state, added.id);
    doc = setAccepting(renameState(added.doc, added.id, state), added.id, marks.includes('*'));
    if (marks.includes('>')) doc = setInitial(doc, added.id);
    if (marks.includes('/')) {
      doc = setOutput(doc as MooreDocument, added.id, marks.slice(marks.indexOf('/') + 1));
    }
  }
  for (const text of transitions) {
    const [from, to, ...label] = text.split(' ');
    const parsed = parseLabels(kind, label.join(' '), tapes);
    if (!parsed.ok) throw new Error(`${name}, ${text}: ${parsed.error}`);
    doc = connect(doc, ids.get(from) ?? '', ids.get(to) ?? '', parsed.labels).doc;
  }
  return setTests(doc, testsOf(words));
}

function example(
  id: string,
  title: string,
  note: string,
  create: (title: string) => TcDocument,
): Example {
  return { id, title, note, create: () => create(title) };
}

export const EXAMPLES: Example[] = [
  example(
    'multiples-of-3',
    'Binary multiples of 3',
    'Finite automaton that remembers the remainder',
    (name) =>
      machine(
        'fa',
        name,
        ['q0 200 300 >*', 'q1 420 300', 'q2 640 300'],
        ['q0 q0 0', 'q0 q1 1', 'q1 q0 1', 'q1 q2 0', 'q2 q1 0', 'q2 q2 1'],
        { accept: ['', '0', '110', '1001'], reject: ['1', '101', '1000'] },
      ),
  ),
  example('ends-with-ab', 'Ends with ab', 'Nondeterministic finite automaton', (name) =>
    machine(
      'fa',
      name,
      ['q0 200 300 >', 'q1 420 300', 'q2 640 300 *'],
      ['q0 q0 a, b', 'q0 q1 a', 'q1 q2 b'],
      { accept: ['ab', 'aab', 'babab'], reject: ['', 'a', 'aba'] },
    ),
  ),
  example('anbn', 'aⁿbⁿ', 'Pushdown automaton that counts with its stack', (name) =>
    machine(
      'pda',
      name,
      ['q0 200 300 >', 'q1 440 300', 'q2 680 300 *'],
      ['q0 q0 a, Z; aZ | a, a; aa', 'q0 q1 b, a; ε', 'q1 q1 b, a; ε', 'q1 q2 ε, Z; Z'],
      { accept: ['ab', 'aabb', 'aaabbb'], reject: ['', 'aab', 'abb', 'ba'] },
    ),
  ),
  example(
    'even-palindromes',
    'Even palindromes',
    'Nondeterministic pushdown automaton that guesses the middle',
    (name) =>
      machine(
        'pda',
        name,
        ['q0 200 300 >', 'q1 440 300', 'q2 680 300 *'],
        ['q0 q0 a, ε; a | b, ε; b', 'q0 q1 ε, ε; ε', 'q1 q1 a, a; ε | b, b; ε', 'q1 q2 ε, Z; Z'],
        { accept: ['', 'aa', 'abba', 'baab'], reject: ['a', 'ab', 'aba'] },
      ),
  ),
  example(
    'binary-increment',
    'Binary increment',
    'Turing machine that adds one to a binary number',
    (name) =>
      machine(
        'tm',
        name,
        ['right 200 300 >', 'carry 460 300', 'done 720 300 *'],
        [
          'right right 0; 0, R | 1; 1, R',
          'right carry □; □, L',
          'carry carry 1; 0, L',
          'carry done 0; 1, S | □; 1, S',
        ],
        { accept: ['0', '1011', '111'] },
      ),
  ),
  example('anbncn', 'aⁿbⁿcⁿ', 'Turing machine for a language that is not context-free', (name) =>
    machine(
      'tm',
      name,
      ['q0 200 440 >', 'q1 460 440', 'q2 720 440', 'q3 460 680', 'q4 460 200', 'q5 720 200 *'],
      [
        'q0 q1 a; X, R',
        'q1 q1 a; a, R | Y; Y, R',
        'q1 q2 b; Y, R',
        'q2 q2 b; b, R | Z; Z, R',
        'q2 q3 c; Z, L',
        'q3 q3 a; a, L | b; b, L | Y; Y, L | Z; Z, L',
        'q3 q0 X; X, R',
        'q0 q4 Y; Y, R',
        'q4 q4 Y; Y, R | Z; Z, R',
        'q4 q5 □; □, S',
      ],
      { accept: ['abc', 'aabbcc'], reject: ['', 'ab', 'aabbc', 'abcc', 'acb'] },
    ),
  ),
  example('copy', 'Copy to a second tape', 'Turing machine with two tapes', (name) =>
    machine(
      'tm',
      name,
      ['copy 260 300 >', 'done 560 300 *'],
      ['copy copy 0, □; 0, 0, R, R | 1, □; 1, 1, R, R', 'copy done □, □; □, □, S, S'],
      { accept: ['', '0110'] },
      2,
    ),
  ),
  example('never-stops', 'Never stops', 'Turing machine that writes for ever', (name) =>
    machine('tm', name, ['q0 300 300 >', 'q1 560 300 *'], ['q0 q0 □; 1, R', 'q0 q1 0; 0, S'], {
      accept: ['0'],
      open: [''],
    }),
  ),
  example('bit-inverter', 'Bit inverter', 'Mealy machine that swaps 0 and 1', (name) =>
    machine('mealy', name, ['q0 300 300 >'], ['q0 q0 0/1, 1/0'], { open: ['0110', ''] }),
  ),
  example(
    'remainder-by-3',
    'Remainder by 3',
    'Moore machine that writes the remainder after every digit',
    (name) =>
      machine(
        'moore',
        name,
        ['q0 200 300 >/0', 'q1 420 300 /1', 'q2 640 300 /2'],
        ['q0 q0 0', 'q0 q1 1', 'q1 q0 1', 'q1 q2 0', 'q2 q1 0', 'q2 q2 1'],
        { open: ['110', '101'] },
      ),
  ),
  example('arithmetic', 'Arithmetic expressions', 'Grammar for LL(1) parsing', (name) => ({
    ...createDocument('grammar', { name }),
    rules: rulesFromText('E -> TD\nD -> +TD | ε\nT -> FU\nU -> *FU | ε\nF -> (E) | i'),
  })),
  example('ends-with-abb', 'Ends with abb', 'Regular expression', (name) =>
    setTests(
      { ...(createDocument('regex', { name }) as RegexDocument), expression: '(a|b)*abb' },
      testsOf({ accept: ['abb', 'ababb'], reject: ['', 'ab', 'abba'] }),
    ),
  ),
];
