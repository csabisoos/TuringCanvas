import type { DocState, MealyDocument, MooreDocument } from '../../types/document';
import { arrange, connect, createDocument } from '../model/edit';
import { requireRunnable } from './prepare';
import { list, step, type Conversion, type ConversionStep } from './steps';
import { mealyToMoore as splitStates } from './transducerConversions';

const shown = (output: string): string => output || 'ε';

/** One step for each state, then the transitions. */
export function mealyToMoore(doc: MealyDocument): Conversion {
  const problem = requireRunnable(doc);
  if (problem !== null) return { ok: false, reason: problem };
  const initial = doc.states.find((s) => s.initial);
  const moore = splitStates({
    states: new Map(
      doc.states.map((s) => [
        s.id,
        { id: s.id, name: s.name, isInitial: s.initial, isAccepting: s.accepting },
      ]),
    ),
    inputAlphabet: new Set(),
    // The first output is what a state writes that is never entered: nothing.
    outputAlphabet: new Set(['']),
    transitions: doc.transitions.flatMap((t) =>
      t.labels.map(({ read, write }) => ({
        fromStateId: t.from,
        toStateId: t.to,
        inputSymbol: read,
        outputSymbol: write,
      })),
    ),
    initialStateId: initial?.id ?? '',
  });
  const nameOf = new Map(doc.states.map((s) => [s.id, s.name]));
  const taken = new Set<string>();
  const states = [...moore.states.values()].map((s): DocState => {
    // A state with one output keeps its id, and so its name.
    let name = nameOf.get(s.id) ?? s.name.replace(/\/$/, '/ε');
    while (taken.has(name)) name += '′';
    taken.add(name);
    const output = s.outputSymbol;
    return { id: s.id, name, x: 0, y: 0, initial: s.isInitial, accepting: false, output };
  });
  const base = createDocument('moore', { name: `${doc.name} as Moore machine` }) as MooreDocument;
  let whole: MooreDocument = { ...base, states };
  for (const t of moore.transitions) {
    whole = connect(whole, t.fromStateId, t.toStateId, [{ read: t.inputSymbol }]).doc;
  }
  const result = arrange(whole, 'hierarchical');

  const steps: ConversionStep[] = [];
  let count = 0;
  for (const { id, name, initial: isInitial } of doc.states) {
    const outputs = [
      ...new Set(
        doc.transitions.filter((t) => t.to === id).flatMap((t) => t.labels.map((l) => l.write)),
      ),
    ];
    const copies = states.slice(count, count + Math.max(1, outputs.length + (isInitial ? 1 : 0)));
    const made = outputs.length === 0 ? copies.slice(0, 1) : copies;
    count += made.length;
    const entered = `${name} is entered with the output${outputs.length === 1 ? '' : 's'} ${list(outputs.map(shown))}`;
    steps.push(
      step(
        outputs.length === 0
          ? `No transition leads to ${name}, so its output is ε.`
          : isInitial
            ? `${entered}. But nothing is written before the first letter, so ${made[0].name} with the output ε is added as the initial state.`
            : outputs.length === 1
              ? `${entered}, so that becomes the output of the state.`
              : `${entered}, so it becomes one state for each: ${list(made.map((s) => s.name))}.`,
        {
          result: { ...result, states: result.states.slice(0, count), transitions: [] },
          sourceMarks: new Map([
            [id, 'active'],
            ...doc.transitions
              .filter((t) => t.to === id)
              .map((t): [string, 'used'] => [t.id, 'used']),
          ]),
          resultMarks: new Map(made.map((s) => [s.id, 'next'])),
        },
      ),
    );
  }
  steps.push(
    step('Every transition keeps its letter and leads to the state with its output.', { result }),
  );
  return { ok: true, source: doc, steps: steps.map((s) => () => s), result };
}

/** One step for each state: its output moves to the transitions that enter it. */
export function mooreToMealy(doc: MooreDocument): Conversion {
  const problem = requireRunnable(doc);
  if (problem !== null) return { ok: false, reason: problem };
  const base = createDocument('mealy', { name: `${doc.name} as Mealy machine` }) as MealyDocument;
  const states = doc.states.map(({ id, name, x, y, initial }): DocState => ({
    id,
    name,
    x,
    y,
    initial,
    accepting: false,
  }));
  const outputs = new Map(doc.states.map((s) => [s.id, s.output ?? '']));
  const all = doc.transitions.map((t) => ({
    ...t,
    labels: t.labels.map(({ read }) => ({ read, write: outputs.get(t.to) ?? '' })),
  }));
  const result: MealyDocument = { ...base, states, transitions: all };
  const initial = doc.states.find((s) => s.initial);
  const first = initial?.output ?? '';
  const loss = first
    ? ` A Mealy machine writes nothing before the first letter, so the ${first} that ${initial?.name ?? ''} writes at the start is lost.`
    : '';
  const done = new Set<string>();
  const steps = doc.states.map((state, i) => {
    done.add(state.id);
    const entering = all.filter((t) => t.to === state.id);
    const isLast = i === doc.states.length - 1;
    const explanation =
      entering.length === 0
        ? `No transition leads to ${state.name}, so its output is not used.`
        : `${state.name} writes ${shown(state.output ?? '')}, so every transition into it writes ${shown(state.output ?? '')}.`;
    return step(explanation + (isLast ? loss : ''), {
      result: isLast ? result : { ...result, transitions: all.filter((t) => done.has(t.to)) },
      sourceMarks: new Map([[state.id, 'active']]),
      resultMarks: new Map(entering.map((t) => [t.id, 'used'])),
    });
  });
  return { ok: true, source: doc, steps: steps.map((s) => () => s), result };
}
