import type { ReactElement } from 'react';
import type { ParseOutcome } from '../../types/grammar';

const COLOR: Record<ParseOutcome, string> = {
  accepted: 'text-emerald-400',
  rejected: 'text-red-400',
  conflict: 'text-amber-300',
  limit: 'text-amber-300',
};

export function ParseOutcomeText({
  outcome,
  error,
}: {
  outcome: ParseOutcome;
  error?: string;
}): ReactElement {
  const text =
    outcome === 'accepted'
      ? '✓ Accepted'
      : outcome === 'rejected'
        ? `✗ Rejected. ${error ?? ''}`
        : error;
  return (
    <p role="status" className={`text-sm font-semibold ${COLOR[outcome]}`}>
      {text}
    </p>
  );
}
