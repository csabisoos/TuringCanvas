import type { HTMLAttributes } from 'react';
import { useSessionStore } from '../../store/sessionStore';

/** Parts of the drawing are buttons while it can be edited, and pictures during a run. */
export function useItemRole(
  selected: boolean | undefined,
): Pick<HTMLAttributes<Element>, 'role' | 'tabIndex' | 'aria-pressed'> {
  const canEdit = useSessionStore((s) => s.run === null);
  return canEdit
    ? { role: 'button', tabIndex: 0, 'aria-pressed': selected ?? false }
    : { role: 'img' };
}
