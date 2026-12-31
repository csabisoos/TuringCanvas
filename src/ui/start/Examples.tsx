import type { ReactElement } from 'react';
import { EXAMPLES } from '../../examples';
import { Dialog } from '../components/Dialog';
import { openNew } from '../files';

export function Examples({ onClose }: { onClose: () => void }): ReactElement {
  return (
    <Dialog title="Examples" size="medium" onClose={onClose}>
      <ul className="grid grid-cols-2 gap-x-7 max-[699px]:grid-cols-1">
        {EXAMPLES.map(({ id, title, note, create }) => (
          <li key={id} className="border-t border-line">
            <button
              type="button"
              aria-label={`${title}, ${note}`}
              onClick={() => {
                onClose();
                openNew(create());
              }}
              className="h-full w-full cursor-pointer rounded px-2 py-2.5 text-left hover:bg-wash"
            >
              <b className="block">{title}</b>
              <small className="block text-sm text-soft">{note}</small>
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
