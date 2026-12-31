/**
 * PDA — Pushdown Automaton Domain Model
 *
 * Implements non-deterministic PDA (NPDA) 7-tuple model:
 * (Q, Σ, Γ, δ, q0, Z0, F)
 * Pure TypeScript: zero UI, zero React, zero DOM.
 */
import type { State } from '../types/automata';
import type { AcceptanceCriteria, PDAData } from '../types/pda';

export class PDA {
  public readonly data: PDAData;

  constructor(
    states: State[],
    inputAlphabet: Set<string>,
    stackAlphabet: Set<string>,
    initialStackSymbol = 'Z',
    acceptanceCriteria: AcceptanceCriteria = 'finalState',
  ) {
    if (states.length === 0) {
      throw new Error('PDA invariant violated: state set must be non-empty.');
    }

    const stateMap = new Map<string, State>();
    for (const s of states) {
      if (stateMap.has(s.id)) {
        throw new Error(`PDA invariant violated: duplicate state id "${s.id}".`);
      }
      stateMap.set(s.id, s);
    }

    const initials = states.filter((s) => s.isInitial);
    if (initials.length !== 1) {
      throw new Error(
        `PDA invariant violated: expected exactly 1 initial state, got ${initials.length.toString()}.`,
      );
    }

    if (inputAlphabet.size === 0) {
      throw new Error('PDA invariant violated: input alphabet must be non-empty.');
    }

    if (stackAlphabet.size === 0) {
      throw new Error('PDA invariant violated: stack alphabet must be non-empty.');
    }

    if (!stackAlphabet.has(initialStackSymbol)) {
      throw new Error(
        `PDA invariant violated: initial stack symbol "${initialStackSymbol}" must be in stack alphabet.`,
      );
    }

    this.data = {
      states: stateMap,
      inputAlphabet: new Set(inputAlphabet),
      stackAlphabet: new Set(stackAlphabet),
      transitions: [],
      initialStackSymbol,
      acceptanceCriteria,
    };
  }

  public addTransition(
    fromStateId: string,
    toStateId: string,
    inputSymbol: string,
    popSymbol: string,
    pushSymbols: string[],
  ): void {
    if (!this.data.states.has(fromStateId)) {
      throw new Error(`PDA error: fromState "${fromStateId}" does not exist.`);
    }
    if (!this.data.states.has(toStateId)) {
      throw new Error(`PDA error: toState "${toStateId}" does not exist.`);
    }

    const normInput = inputSymbol === 'ε' || inputSymbol === '' ? '' : inputSymbol;
    if (normInput !== '' && !this.data.inputAlphabet.has(normInput)) {
      throw new Error(`PDA error: symbol "${normInput}" is not in input alphabet.`);
    }

    const normPop = popSymbol === 'ε' || popSymbol === '' ? '' : popSymbol;
    if (normPop !== '' && !this.data.stackAlphabet.has(normPop)) {
      throw new Error(`PDA error: symbol "${normPop}" is not in stack alphabet.`);
    }

    const normPush: string[] = [];
    for (const sym of pushSymbols) {
      if (sym !== 'ε' && sym !== '') {
        if (!this.data.stackAlphabet.has(sym)) {
          throw new Error(`PDA error: symbol "${sym}" is not in stack alphabet.`);
        }
        normPush.push(sym);
      }
    }

    this.data.transitions.push({
      fromStateId,
      toStateId,
      inputSymbol: normInput,
      popSymbol: normPop,
      pushSymbols: normPush,
    });
  }
}
