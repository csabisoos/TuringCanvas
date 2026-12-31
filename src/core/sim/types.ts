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

export interface Simulation {
  readonly input: string;
  /** Computed so far, always at least step 0. */
  steps(): readonly SimStep[];
  /** Computes one more step; null when an outcome exists. */
  next(): SimStep | null;
  outcome(): Outcome | null;
  /** After 'limit': clears the outcome and raises the limit. */
  extend(extraSteps: number): void;
  /** The configuration that accepts, if there is one. */
  acceptedId(): number | null;
  /** Output of a transducer, content of a Turing machine's first tape without outer blanks. */
  result(configurationId: number): { output?: string; tape?: string };
}

export interface RunResult {
  outcome: Outcome;
  reason: string;
  /** Number of moves made. */
  steps: number;
  output?: string;
  tape?: string;
  path: Configuration[];
}
