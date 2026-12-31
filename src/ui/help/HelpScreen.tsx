import { Fragment, type ReactElement, type ReactNode } from 'react';
import { EXAMPLES } from '../../examples';
import { Button } from '../components/Button';
import { openNew } from '../files';
import { ShortcutList } from './ShortcutsDialog';

const Sign = ({ children }: { children: string }): ReactElement => (
  <code className="font-math text-[1.15em]">{children}</code>
);

function Rows({ head, rows }: { head: string[]; rows: ReactNode[][] }): ReactElement {
  return (
    <div className="max-w-full overflow-x-auto" tabIndex={0} role="group" aria-label={head[0]}>
      <table className="w-full min-w-[480px]">
        <thead>
          <tr className="border-b-[1.5px] border-ink text-left">
            {head.map((text) => (
              <th key={text} scope="col" className="py-2 pr-4">
                {text}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([first, ...others], i) => (
            <tr key={i} className="border-b border-line align-top">
              <th scope="row" className="py-2 pr-4 text-left font-normal">
                {first}
              </th>
              {others.map((cell, k) => (
                <td key={k} className="py-2 pr-4">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const SECTIONS: { title: string; example?: string; content: ReactNode }[] = [
  {
    title: 'Draw a machine',
    example: 'multiples-of-3',
    content: (
      <>
        <p>
          Choose what to define on the start screen. Take the tool State and click on the drawing to
          add states. The first one is the initial state.
        </p>
        <p>
          Take the tool Transition and drag from one state to another, or click the same state twice
          for a loop. Then type the label and press Enter.
        </p>
        <p>
          Click a state to rename it, to make it initial or accepting, or to delete it. Undo takes
          back every change. The definition on the left always describes the drawing. On a narrow
          screen, the button Definition opens it.
        </p>
      </>
    ),
  },
  {
    title: 'Label transitions',
    example: 'even-palindromes',
    content: (
      <>
        <Rows
          head={['Machine', 'One label', 'Means', 'Several labels']}
          rows={[
            ['Finite automaton, Moore machine', <Sign>a</Sign>, 'read a', 'commas'],
            [
              'Pushdown automaton',
              <Sign>a, Z; aZ</Sign>,
              'read a, take Z from the stack, put aZ on it',
              '| or new lines (Shift+Enter)',
            ],
            [
              'Turing machine',
              <Sign>0; 1, R</Sign>,
              'read 0, write 1, move right (L is left, S stays)',
              '| or new lines (Shift+Enter)',
            ],
            [
              'Turing machine with two tapes',
              <Sign>a, □; a, a, R, R</Sign>,
              'what both tapes read; what both write, then both moves',
              '| or new lines (Shift+Enter)',
            ],
            ['Mealy machine', <Sign>0/1</Sign>, 'read 0, write 1', 'commas'],
          ].map((row) => row.map((cell, i) => <Fragment key={i}>{cell}</Fragment>))}
        />
        <p>
          ε means that nothing is read, taken or put. □ is an empty cell of a tape. In{' '}
          <Sign>aZ</Sign> the a is on top of the Z. A stack symbol with several letters stands in
          angle brackets, for example <Sign>{'<T1>'}</Sign>.
        </p>
      </>
    ),
  },
  {
    title: 'Run and read the result',
    example: 'binary-increment',
    content: (
      <>
        <p>
          Type a word into Input. Run shows the result at once, Step through shows every step. An
          empty field is the empty word ε.
        </p>
        <Rows
          head={['Machine', 'Accepted', 'Rejected']}
          rows={[
            [
              'Finite automaton',
              'The input is read, and the automaton is in an accepting state.',
              'No branch does that.',
            ],
            [
              'Pushdown automaton',
              'The input is read, and the automaton is in an accepting state, or its stack is empty, or both. You choose the rule in the definition.',
              'No branch does that.',
            ],
            [
              'Turing machine',
              'The machine reaches an accepting state. The input need not be read.',
              'The machine stops in another state, or it repeats itself for ever.',
            ],
          ]}
        />
        <p>
          Mealy and Moore machines do not accept. They say Finished when the input is read, and No
          transition when they get stuck before.
        </p>
        <p>
          No result yet means that the limit was reached before the machine stopped. It does not
          mean that the word is rejected. You can let the machine go on.
        </p>
        <p>
          A nondeterministic machine follows all branches at the same time. Show tree draws them.
          Check, Test many runs a list of words.
        </p>
      </>
    ),
  },
  {
    title: 'Convert',
    example: 'ends-with-ab',
    content: (
      <>
        <p>
          The menu Convert of an open file lists what the file can become: an NFA a DFA, for
          example, or a pushdown automaton a grammar. Each step is explained. The result opens as a
          new file, and yours stays as it is.
        </p>
        <p>
          Check, Compare with another file says whether two automata or expressions accept the same
          words. If not, it shows a shortest word that only one of them accepts.
        </p>
      </>
    ),
  },
  {
    title: 'Expressions and grammars',
    example: 'arithmetic',
    content: (
      <>
        <p>
          In expressions, <Sign>r|s</Sign> or <Sign>r+s</Sign> means either one, <Sign>r*</Sign>{' '}
          means zero or more times, ε is the empty word and ∅ is no word at all. A backslash makes a
          letter of a sign, as in <Sign>\*</Sign>.
        </p>
        <p>
          In grammars, each line has a variable on the left. Separate alternatives with | and leave
          the right side empty for ε. The variable of the first line is the start symbol. Without
          spaces, every character is a symbol of its own. With spaces, as in <Sign>id + id</Sign>,
          symbols can have several letters.
        </p>
      </>
    ),
  },
  {
    title: 'Files and JFLAP',
    content: (
      <>
        <p>
          Your files are saved in this browser while you work, and nowhere else. If you delete the
          data of this site in the browser, they are gone. To keep a file elsewhere, or to give it
          to somebody, use File, Save a copy.
        </p>
        <p>
          JFLAP files (.jff) can be opened and saved. These are left out when a .jff file is saved:
          test words, notes, acceptance by empty stack, symbols with several letters, and signs with
          a backslash in expressions. A message names what was left out.
        </p>
        <p>
          Finite automata, pushdown automata and Turing machines with one tape were tested with
          files made by JFLAP. Mealy and Moore machines, several tapes, grammars and expressions
          follow the description of the format, but were not checked against original JFLAP files.
        </p>
      </>
    ),
  },
  {
    title: 'Keyboard',
    content: (
      <>
        <ShortcutList />
        <p>
          With the tool for states, Enter adds a state while the drawing has the focus. After T on a
          state, the arrow keys choose where the transition goes, and Enter adds it.
        </p>
      </>
    ),
  },
];

const idOf = (title: string): string => title.toLowerCase().replace(/ /g, '-');

export function HelpScreen(): ReactElement {
  return (
    <div className="grid max-w-[1160px] grid-cols-[240px_minmax(0,1fr)] gap-x-12 px-10 pt-7 pb-16 max-[899px]:grid-cols-1 max-[700px]:px-4">
      <div>
        <h1 className="mb-4 font-math text-[38px] leading-tight font-medium">Help</h1>
        <nav aria-label="Contents" className="sticky top-7 -ml-3">
          <ul>
            {SECTIONS.map(({ title }) => (
              <li key={title}>
                {/* No link: the address of the page is taken by its screens. */}
                <Button
                  className="w-full justify-start! text-left"
                  onClick={() => {
                    const heading = document.getElementById(idOf(title));
                    heading?.scrollIntoView();
                    heading?.focus({ preventScroll: true });
                  }}
                >
                  {title}
                </Button>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div>
        {SECTIONS.map(({ title, example, content }) => (
          <section
            key={title}
            aria-labelledby={idOf(title)}
            className="border-b border-line py-7 last:border-0"
          >
            <h2
              id={idOf(title)}
              tabIndex={-1}
              className="mb-3 scroll-mt-5 font-math text-2xl font-semibold"
            >
              {title}
            </h2>
            <div className="flex max-w-[72ch] flex-col gap-3.5">
              {content}
              {example && <TryIt id={example} />}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function TryIt({ id }: { id: string }): ReactElement | null {
  const example = EXAMPLES.find((e) => e.id === id);
  if (!example) return null;
  return (
    <Button
      variant="outline"
      className="self-start"
      onClick={() => {
        openNew(example.create());
      }}
    >
      Try it: {example.title}
    </Button>
  );
}
