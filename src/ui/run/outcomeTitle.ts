import type { Outcome } from '../../core/sim/types';
import type { GraphKind } from '../../types/document';

/** A machine with output does not decide, so its outcomes have other names. */
export function outcomeTitle(kind: GraphKind, outcome: Outcome): string {
  if (outcome === 'limit') return 'No result yet';
  if (kind === 'mealy' || kind === 'moore') {
    return outcome === 'accepted' ? 'Finished' : 'No transition';
  }
  return outcome === 'accepted' ? 'Accepted' : 'Rejected';
}
