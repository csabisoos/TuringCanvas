import type { ReactElement } from 'react';
import { shortcut } from '../../ui/shell/menus';

const SHORTCUTS = [
  [shortcut('Z'), 'Undo'],
  [shortcut('Y'), 'Redo'],
  [shortcut('S'), 'Save a copy'],
  ['Delete', 'Delete what is selected'],
];

export function HelpView(): ReactElement {
  return (
    <div className="flex max-w-[72ch] flex-col gap-6 p-7">
      <h1 className="font-math text-[38px] leading-tight font-medium">Help</h1>
      <section>
        <h2 className="mb-2 font-math text-2xl font-semibold">Files</h2>
        <p>
          Everything you draw is saved in this browser while you work. To keep a file elsewhere, or
          to give it to somebody, use File, Save a copy. JFLAP files (.jff) can be opened and saved.
        </p>
      </section>
      <section>
        <h2 className="mb-2 font-math text-2xl font-semibold">Keyboard shortcuts</h2>
        <dl className="grid w-fit grid-cols-[auto_1fr] gap-x-6 gap-y-2">
          {SHORTCUTS.map(([key, action]) => (
            <div key={key} className="contents">
              <dt>
                <kbd className="font-ui font-bold">{key}</kbd>
              </dt>
              <dd>{action}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
