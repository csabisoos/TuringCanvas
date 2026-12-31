import { useState, type ReactElement } from 'react';
import { documentToTikz } from '../../core/io/tikz';
import { download } from '../../platform/files';
import type { GraphDocument } from '../../types/document';
import { Button } from '../components/Button';
import { Dialog } from '../components/Dialog';

export function LatexDialog({
  doc,
  onClose,
}: {
  doc: GraphDocument;
  onClose: () => void;
}): ReactElement {
  const [copy, setCopy] = useState<'' | 'done' | 'failed'>('');
  const text = documentToTikz(doc);
  return (
    <Dialog
      title="LaTeX of the drawing"
      size="medium"
      onClose={onClose}
      footer={
        <>
          <Button
            variant="primary"
            onClick={() => {
              // Async, because without https there is no clipboard at all.
              const write = async (): Promise<void> => {
                await navigator.clipboard.writeText(text);
              };
              write().then(
                () => {
                  setCopy('done');
                },
                () => {
                  setCopy('failed');
                },
              );
            }}
          >
            Copy
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              download(`${doc.name}.tex`, text, 'application/x-tex');
            }}
          >
            Save as .tex
          </Button>
          <p role="status">
            {copy === 'done' && 'Copied'}
            {copy === 'failed' && 'The browser did not allow it. Select the text and copy it.'}
          </p>
        </>
      }
    >
      <p className="mb-3">
        Put the two lines after % at the start of your document, without the %.
      </p>
      <textarea
        readOnly
        aria-label="LaTeX"
        value={text}
        rows={14}
        wrap="off"
        className="block w-full resize-none rounded border border-edge bg-paper p-3 font-mono text-[15px]"
      />
    </Dialog>
  );
}
