import type { RunResult } from '../core/sim/types';

export interface ExecutionTraceStep {
  stepIndex: number;
  /** What was read on the way here; null for step 0. */
  symbolConsumed: string | null;
  state: string;
}

/** One finished run with the branch that decided it. */
export interface FastRunResult extends Omit<RunResult, 'steps' | 'path'> {
  input: string;
  trace: ExecutionTraceStep[];
  totalSteps: number;
}
