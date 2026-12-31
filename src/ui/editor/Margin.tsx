import { useEffect, useRef, type ReactElement, type ReactNode } from 'react';
import { useSessionStore } from '../../store/sessionStore';
import { Button } from '../components/Button';

const setOpen = (marginOpen: boolean): void => {
  useSessionStore.setState({ marginOpen });
};

/** Opens the margin where there is no room to show it beside the drawing. */
export function MarginButton({ children }: { children: string }): ReactElement {
  const isOpen = useSessionStore((s) => s.marginOpen);
  return (
    <Button
      id="margin-button"
      variant="outline"
      aria-expanded={isOpen}
      className="min-[1100px]:hidden"
      onClick={() => {
        setOpen(true);
      }}
    >
      {children}
    </Button>
  );
}

/** The left column. Below 1100 px it slides over the drawing. */
export function Margin({ label, children }: { label: string; children: ReactNode }): ReactElement {
  const isOpen = useSessionStore((s) => s.marginOpen);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (isOpen) ref.current?.focus();
  }, [isOpen]);
  const close = (): void => {
    setOpen(false);
    document.getElementById('margin-button')?.focus();
  };
  return (
    <>
      {isOpen && (
        <div onClick={close} className="absolute inset-0 z-20 bg-[#16202b8c] min-[1100px]:hidden" />
      )}
      <aside
        ref={ref}
        tabIndex={-1}
        aria-label={label}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || !isOpen) return;
          event.stopPropagation();
          close();
        }}
        className={`flex w-[376px] flex-none flex-col overflow-y-auto bg-margin px-7 pt-7 pb-5 outline-none max-[1099px]:absolute max-[1099px]:inset-y-0 max-[1099px]:left-0 max-[1099px]:z-30 max-[1099px]:max-w-[calc(100vw-40px)] max-[1099px]:shadow-float ${isOpen ? '' : 'max-[1099px]:hidden'}`}
      >
        <Button
          icon="close"
          label={`Close ${label.toLowerCase()}`}
          onClick={close}
          className="absolute top-5 right-4 min-[1100px]:hidden"
        />
        {children}
      </aside>
    </>
  );
}
