import type { ReactElement, ReactNode } from 'react';

export function Shell({
  header,
  children,
}: {
  header: ReactNode;
  children: ReactNode;
}): ReactElement {
  return (
    <div className="flex h-dvh flex-col bg-paper font-ui text-ink">
      {header}
      <main
        tabIndex={-1}
        className="relative outline-none flex min-h-0 flex-1 flex-col overflow-auto"
      >
        {children}
      </main>
    </div>
  );
}
