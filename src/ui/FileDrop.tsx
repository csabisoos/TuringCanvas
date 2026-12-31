import { useEffect, useState, type ReactElement } from 'react';
import { openDropped } from './files';

/** A file dropped anywhere is opened; without this the browser would leave the page to show it. */
export function FileDrop(): ReactElement | null {
  const [isOver, setIsOver] = useState(false);
  useEffect(() => {
    const onDragOver = (event: DragEvent): void => {
      if (!event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      setIsOver(true);
    };
    const onDragLeave = (event: DragEvent): void => {
      if (event.relatedTarget === null) setIsOver(false);
    };
    const onDrop = (event: DragEvent): void => {
      const file = event.dataTransfer?.files[0];
      if (!file) return;
      event.preventDefault();
      setIsOver(false);
      void openDropped(file);
    };
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return (): void => {
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, []);
  if (!isOver) return null;
  return (
    <p className="pointer-events-none fixed inset-x-4 top-[72px] bottom-4 z-10 flex items-center justify-center rounded-lg border-2 border-dashed border-spot bg-wash font-math text-2xl font-semibold">
      Drop the file to open it
    </p>
  );
}
