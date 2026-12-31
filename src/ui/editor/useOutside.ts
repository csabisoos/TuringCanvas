import { useEffect, type RefObject } from 'react';

/** Calls `leave` when the user clicks outside or moves the focus out. */
export function useOutside(ref: RefObject<HTMLElement | null>, leave: () => void): void {
  useEffect(() => {
    const isOutside = (target: EventTarget | null): boolean =>
      target instanceof Node && !ref.current?.contains(target);
    const onPointerDown = (event: PointerEvent): void => {
      if (isOutside(event.target)) leave();
    };
    const onFocusIn = (event: FocusEvent): void => {
      if (isOutside(event.target)) leave();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('focusin', onFocusIn);
    return (): void => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('focusin', onFocusIn);
    };
  }, [ref, leave]);
}
