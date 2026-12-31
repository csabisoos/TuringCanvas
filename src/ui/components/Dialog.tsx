import { useId, useLayoutEffect, useRef, type ReactElement, type ReactNode } from 'react';
import { Button } from './Button';

const WIDTH = { small: 'w-[480px]', medium: 'w-[760px]', large: 'w-[1320px]' };

interface Props {
  title: string;
  size?: keyof typeof WIDTH;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** The content goes to the edges, and its parts scroll by themselves if they are high enough. */
  flush?: boolean;
}

/** Open for as long as it is rendered. The browser keeps the focus inside and gives it back. */
export function Dialog({
  title,
  size = 'small',
  onClose,
  children,
  footer,
  flush = false,
}: Props): ReactElement {
  const titleId = useId();
  const ref = useRef<HTMLDialogElement>(null);

  // A layout effect, because the focus goes back only if the element is still in the page.
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return (): void => {
      dialog?.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={() => {
        // The browser may close it without asking, after Escape twice.
        if (!ref.current?.open) onClose();
      }}
      className={`m-auto max-h-[calc(100dvh-32px)] max-w-[calc(100vw-32px)] flex-col overflow-hidden rounded-lg border border-line bg-paper font-ui text-ink shadow-float backdrop:bg-[#16202b8c] open:flex max-[700px]:h-dvh max-[700px]:max-h-none max-[700px]:w-screen max-[700px]:max-w-none max-[700px]:rounded-none ${WIDTH[size]}`}
    >
      <header className="flex items-center gap-4 pt-4 pr-4 pb-3 pl-7">
        <h2 id={titleId} className="min-w-0 flex-1 wrap-anywhere font-math text-2xl font-semibold">
          {title}
        </h2>
        <Button icon="close" label="Close" onClick={onClose} />
      </header>
      <div
        className={`min-h-0 flex-1 ${flush ? 'flex flex-col overflow-y-auto' : 'overflow-auto px-7 pb-6'}`}
      >
        {children}
      </div>
      {footer && (
        <footer className="flex flex-wrap items-center gap-2 border-t border-line px-7 py-3">
          {footer}
        </footer>
      )}
    </dialog>
  );
}
