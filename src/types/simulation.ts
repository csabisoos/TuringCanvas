/** `limit`: the engine stopped at its step limit without a verdict. */
export type RunOutcome = 'accepted' | 'rejected' | 'limit' | 'error';

export interface ExecutionTraceStep {
  stepIndex: number;
  symbolConsumed: string | null; // null for step 0
  activeStateIds: string[];
  activeStateLabels: string[];
}

export interface FastRunResult {
  input: string;
  accepted: boolean;
  outcome: RunOutcome;
  trace: ExecutionTraceStep[];
  totalSteps: number;
}
