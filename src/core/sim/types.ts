export type Outcome = 'accepted' | 'rejected' | 'limit';

export interface TapeCell {
  index: number;
  symbol: string;
}

/** The written area plus 3 blanks on both sides, at most 41 cells around the head. */
export interface TapeView {
  /** Index 0 is the first input letter. */
  cells: TapeCell[];
  head: number;
}

/** One branch at one moment. */
export interface Configuration {
  id: number;
  parentId: number | null;
  transitionId: string | null;
  stateId: string;
  /** Letters read; always 0 for Turing machines. */
  position: number;
  /** Index 0 is the top. */
  stack?: string[];
  tapes?: TapeView[];
  output?: string;
}

export interface SimStep {
  index: number;
  configurations: Configuration[];
  outcome: Outcome | null;
  /** A complete sentence for the user. */
  reason: string | null;
}

/**
 * stuck: no transition fits. merged: every next configuration is known from another branch or an
 * earlier step. continues: it has a next one, or the run ended before it was needed.
 */
export type Fate = 'accepts' | 'continues' | 'stuck' | 'merged';

export interface Simulation {
  readonly input: string;
  /** Computed so far, always at least step 0. */
  steps(): readonly SimStep[];
  /** Computes one more step; null when an outcome exists. */
  next(): SimStep | null;
  outcome(): Outcome | null;
  /** After 'limit': clears the outcome and raises the limit. */
  extend(extraSteps: number): void;
  /** The transitions that lead from the step to the one after it. */
  movesAfter(stepIndex: number): string[];
  /** The configuration that accepts, if there is one. */
  acceptedId(): number | null;
  /** What became of a branch as far as the simulation went. */
  fate(configurationId: number): Fate;
  /** Output of a transducer, content of a Turing machine's tapes without outer blanks. */
  result(configurationId: number): { output?: string; tapes?: string[] };
}

export interface RunResult {
  outcome: Outcome;
  reason: string;
  /** Number of moves made. */
  steps: number;
  output?: string;
  tapes?: string[];
}
