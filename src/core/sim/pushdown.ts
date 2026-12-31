import type { PdaDocument } from '../../types/document';
import type { Family, Node } from './engine';
import { initialStateId, interner, moves, startsAt, stateNames, type Cell } from './shared';

interface PushdownNode extends Node {
  /** The top; null is the empty stack. */
  stack: Cell | null;
}

const FIRST_SYMBOL = 'Z';

/** The stack below the symbols, or undefined if they are not on top. */
function popped(stack: Cell | null, symbols: string[]): Cell | null | undefined {
  let rest = stack;
  for (const symbol of symbols) {
    if (rest?.symbol !== symbol) return undefined;
    rest = rest.rest;
  }
  return rest;
}

function symbolsOf(stack: Cell | null): string[] {
  const symbols: string[] = [];
  for (let cell = stack; cell; cell = cell.rest) symbols.push(cell.symbol);
  return symbols;
}

export function pushdownFamily(doc: PdaDocument, input: string[]): Family<PushdownNode> {
  const name = stateNames(doc);
  const accepting = new Set(doc.states.filter((s) => s.accepting).map((s) => s.id));
  const cell = interner();
  const from = moves(doc.transitions, ({ read, pop, push }) => ({
    read: Array.from(read),
    pop,
    push: [...push].reverse(),
  }));
  const node = (stateId: string, position: number, stack: Cell | null): PushdownNode => ({
    stateId,
    position,
    stack,
    key: `${stateId}|${position.toString()}|${(stack?.id ?? 0).toString()}`,
  });
  return {
    start: () => node(initialStateId(doc), 0, cell(FIRST_SYMBOL, null)),
    successors: ({ stateId, position, stack }) =>
      from(stateId).flatMap(({ transitionId, to, read, pop, push }) => {
        if (!startsAt(input, position, read)) return [];
        const rest = popped(stack, pop);
        if (rest === undefined) return [];
        const pushed = push.reduce<Cell | null>((below, symbol) => cell(symbol, below), rest);
        return [{ transitionId, node: node(to, position + read.length, pushed) }];
      }),
    accepted: ({ stateId, position, stack }) =>
      position === input.length &&
      (doc.acceptance === 'emptyStack' || accepting.has(stateId)) &&
      (doc.acceptance === 'finalState' || stack === null),
    view: ({ stack }) => ({ stack: symbolsOf(stack) }),
    result: () => ({}),
    acceptReason: ({ stateId }) =>
      ({
        finalState: `The input is read, ${name(stateId)} is an accepting state.`,
        emptyStack: 'The input is read and the stack is empty.',
        both: `The input is read, ${name(stateId)} is an accepting state and the stack is empty.`,
      })[doc.acceptance],
    rejectReason: (all) => {
      const unread = all.reduce((least, n) => Math.min(least, input.length - n.position), Infinity);
      if (unread > 0) {
        const letters = unread === 1 ? '1 letter is' : `${unread.toString()} letters are`;
        return `No branch can continue. ${letters} still unread.`;
      }
      const end = {
        finalState: 'in an accepting state',
        emptyStack: 'with an empty stack',
        both: 'in an accepting state with an empty stack',
      }[doc.acceptance];
      return `The input is read, but no branch ends ${end}.`;
    },
  };
}
