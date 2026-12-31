import type { Connecting } from '../../store/sessionStore';
import type { Point } from '../../types/document';

export type ConnectEvent =
  { type: 'down' | 'move' | 'up'; stateId: string | null; at: Point } | { type: 'cancel' };

/** One way to connect for mouse and touch: drag from state to state, or click both. */
export function connectStep(
  current: Connecting | null,
  event: ConnectEvent,
): { next: Connecting | null; connect: { from: string; to: string } | null } {
  const go = (next: Connecting | null): ReturnType<typeof connectStep> => ({ next, connect: null });
  if (event.type === 'cancel') return go(null);
  const { type, stateId, at } = event;
  if (type === 'down') {
    if (stateId === null) return go(null);
    return go(
      current
        ? { ...current, over: stateId, at, phase: 'drawing' }
        : { from: stateId, over: stateId, at, phase: 'pressed' },
    );
  }
  if (!current) return go(null);
  const { from, phase } = current;
  const hasLeft = phase !== 'pressed' || stateId !== from;
  if (type === 'move') {
    return go({
      ...current,
      over: stateId,
      at,
      phase: phase === 'armed' || !hasLeft ? phase : 'drawing',
    });
  }
  if (phase === 'armed') return go(current);
  if (!hasLeft) return go({ ...current, phase: 'armed' });
  return { next: null, connect: stateId === null ? null : { from, to: stateId } };
}
