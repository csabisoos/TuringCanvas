import type { ReactElement } from 'react';
import { useSessionStore } from '../../store/sessionStore';
import { Dialog } from '../components/Dialog';
import { SHORTCUTS, shortcutNames } from '../shell/shortcuts';

export function ShortcutList(): ReactElement {
  return (
    <table aria-label="Keyboard shortcuts" className="w-full max-w-[560px]">
      <thead className="sr-only">
        <tr>
          <th scope="col">Key</th>
          <th scope="col">What it does</th>
        </tr>
      </thead>
      <tbody>
        {SHORTCUTS.map((entry) => (
          <tr key={entry.id} className="border-b border-line">
            <th scope="row" className="w-44 py-2 pr-4 text-left font-normal">
              {shortcutNames(entry).map((name, i) => (
                <span key={name}>
                  {i > 0 && ' or '}
                  <kbd className="font-ui font-bold">{name}</kbd>
                </span>
              ))}
            </th>
            <td>{entry.text}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function ShortcutsDialog(): ReactElement | null {
  const isOpen = useSessionStore((s) => s.dialog === 'shortcuts');
  if (!isOpen) return null;
  return (
    <Dialog
      title="Keyboard shortcuts"
      size="medium"
      onClose={() => {
        useSessionStore.setState({ dialog: null });
      }}
    >
      <ShortcutList />
    </Dialog>
  );
}
