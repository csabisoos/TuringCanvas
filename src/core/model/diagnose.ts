import type { AnyLabel, GraphDocument } from '../../types/document';

export interface Diagnostic {
  severity: 'error' | 'info' | 'ok';
  code:
    | 'no-states'
    | 'no-initial'
    | 'conflict'
    | 'no-output'
    | 'deterministic'
    | 'nondeterministic'
    | 'complete'
    | 'incomplete'
    | 'unreachable'
    | 'no-accepting';
  message: string;
  /** The states and transitions this is about. */
  ids: string[];
}

interface Move {
  transitionId: string;
  label: AnyLabel;
}

/** What prevents a run comes first, then facts about the machine. */
export function diagnose(doc: GraphDocument): Diagnostic[] {
  if (doc.states.length === 0) {
    return [{ severity: 'error', code: 'no-states', message: 'Draw a state first.', ids: [] }];
  }
  const errors: Diagnostic[] = [];
  const facts: Diagnostic[] = [];
  const initial = doc.states.find((s) => s.initial);
  if (!initial) {
    errors.push({
      severity: 'error',
      code: 'no-initial',
      message: 'Mark one state as initial.',
      ids: [],
    });
  }
  if (doc.kind === 'moore') {
    for (const { id, name, output } of doc.states) {
      if (output !== undefined) continue;
      const message = `${name} needs an output.`;
      errors.push({ severity: 'error', code: 'no-output', message, ids: [id] });
    }
  }
  const isTransducer = doc.kind === 'mealy' || doc.kind === 'moore';
  const choices = findChoices(doc);
  if (isTransducer) {
    for (const { stateId, name, symbol, moves } of choices) {
      errors.push({
        severity: 'error',
        code: 'conflict',
        message: `${name} has two transitions for ${symbol}.`,
        ids: [stateId, ...moves.map((m) => m.transitionId)],
      });
    }
  } else if (choices.length > 0) {
    const [{ stateId, name, symbol, moves }] = choices;
    const number = moves.length.toString();
    const count = moves.length === 1 ? 'a move' : `${number} moves`;
    facts.push({
      severity: 'info',
      code: 'nondeterministic',
      message:
        doc.kind === 'fa'
          ? `Nondeterministic: ${name} has ${count} on ${symbol}`
          : `Nondeterministic: ${name} has ${number === '2' ? 'two' : number} moves for ${symbol}.`,
      ids: [stateId, ...moves.map((m) => m.transitionId)],
    });
  }
  if (choices.length === 0) {
    const message =
      doc.kind === 'pda' || doc.kind === 'tm'
        ? 'Deterministic: never more than one possible move'
        : 'Deterministic: one move for each symbol';
    facts.push({ severity: 'ok', code: 'deterministic', message, ids: [] });
    if (doc.kind === 'fa') facts.push(...completeness(doc));
  }
  // Without an initial state nothing can be reached, and the error says so already.
  if (!initial) return errors;
  facts.push(...unreachable(doc, initial.id));
  const needsAccepting = !isTransducer && !(doc.kind === 'pda' && doc.acceptance === 'emptyStack');
  if (needsAccepting && !doc.states.some((s) => s.accepting)) {
    const message = 'No state is accepting, so no input is accepted';
    facts.push({ severity: 'info', code: 'no-accepting', message, ids: [] });
  }
  return [...errors, ...facts];
}

/** A run is possible only if this is null. */
export function firstError(doc: GraphDocument): Diagnostic | null {
  return diagnose(doc).find((d) => d.severity === 'error') ?? null;
}

const movesOf = (doc: GraphDocument, stateId: string): Move[] =>
  doc.transitions
    .filter((t) => t.from === stateId)
    .flatMap((t) => t.labels.map((label: AnyLabel) => ({ transitionId: t.id, label })));

/** Whether one starts with the other. */
function overlap(a: string | string[], b: string | string[]): boolean {
  const [x, y] = [Array.from(a), Array.from(b)];
  return x.slice(0, y.length).every((item, i) => item === y[i]);
}

/** Whether some configuration lets the machine choose between the two labels. */
function compete(a: AnyLabel, b: AnyLabel): boolean {
  if ('move' in a && 'move' in b) return a.read.join() === b.read.join();
  if (typeof a.read !== 'string' || typeof b.read !== 'string') return false;
  if ('pop' in a && 'pop' in b) return overlap(a.read, b.read) && overlap(a.pop, b.pop);
  return overlap(a.read, b.read);
}

/** The states with more than one move for the same situation, each with the first such one. */
function findChoices(
  doc: GraphDocument,
): { stateId: string; name: string; symbol: string; moves: Move[] }[] {
  return doc.states.flatMap(({ id: stateId, name }) => {
    const moves = movesOf(doc, stateId);
    if (doc.kind === 'fa') {
      const silent = moves.filter((m) => m.label.read === '');
      if (silent.length > 0) return [{ stateId, name, symbol: 'ε', moves: silent }];
    }
    for (const move of moves) {
      // Each of them competes with every other one, so that all fit the same input.
      const rivals = moves.reduce(
        (found, m) =>
          found.every((r) => r !== m && compete(m.label, r.label)) ? [...found, m] : found,
        [move],
      );
      if (rivals.length < 2) continue;
      const reads = rivals.map(({ label }) =>
        typeof label.read === 'string' ? label.read : label.read.join(', '),
      );
      // For a PDA the letter that competes with ε, otherwise what all rivals read first.
      const sorted = [...reads].sort((a, b) => a.length - b.length);
      const symbol = doc.kind === 'pda' ? sorted[sorted.length - 1] : sorted[0];
      return [{ stateId, name, symbol: symbol || 'ε', moves: rivals }];
    }
    return [];
  });
}

function completeness(doc: GraphDocument): Diagnostic[] {
  const reads = (stateId: string): Set<string> =>
    new Set(movesOf(doc, stateId).map((m) => m.label.read as string));
  const alphabet = [
    ...new Set(doc.states.flatMap((s) => [...reads(s.id)].flatMap((read) => Array.from(read)))),
  ].sort();
  if (alphabet.length === 0) return [];
  const missing = doc.states.flatMap(({ id, name }) => {
    const known = reads(id);
    return alphabet
      .filter((letter) => !known.has(letter))
      .map((letter) => {
        const longer = [...known].find((read) => read.startsWith(letter));
        const problem =
          longer === undefined
            ? `has no move on ${letter}`
            : `reads ${letter} only as part of ${longer}`;
        return { id, problem: `${name} ${problem}` };
      });
  });
  if (missing.length === 0) {
    const message = 'Complete: no missing transitions';
    return [{ severity: 'ok', code: 'complete', message, ids: [] }];
  }
  const [{ problem }] = missing;
  const more = missing.length > 1 ? ` … and ${(missing.length - 1).toString()} more` : '';
  const message = `Incomplete: ${problem}${more}`;
  const ids = [...new Set(missing.map((m) => m.id))];
  return [{ severity: 'info', code: 'incomplete', message, ids }];
}

function unreachable(doc: GraphDocument, initialId: string): Diagnostic[] {
  const reached = new Set([initialId]);
  // A set also visits what is added while it is read.
  for (const id of reached) {
    for (const t of doc.transitions) if (t.from === id && t.labels.length > 0) reached.add(t.to);
  }
  const lost = doc.states.filter((s) => !reached.has(s.id));
  if (lost.length === 0) return [];
  const message = `${lost.map((s) => s.name).join(', ')} cannot be reached`;
  return [{ severity: 'info', code: 'unreachable', message, ids: lost.map((s) => s.id) }];
}
