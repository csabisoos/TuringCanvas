import { Fragment, useEffect, useRef, useState, type ReactElement } from 'react';
import { redo, undo, useDocumentStore, edit } from '../../store/documentStore';
import { stopRun, useSessionStore } from '../../store/sessionStore';
import { Button } from '../components/Button';
import { Dialog } from '../components/Dialog';
import { Field } from '../components/Field';
import { Icon } from '../components/Icon';
import { Menu } from '../components/Menu';
import { deleteOpenFile, openFromDisk, saveCopy } from '../files';
import { Examples } from '../start/Examples';
import { fileMenus } from './menus';
import { isShortcut, withCommand } from './shortcuts';

const LINK =
  'inline-flex h-10 items-center rounded px-3 max-[699px]:px-2 text-[15px] hover:bg-wash pointer-coarse:h-11';

/** The header is made anew for every address. */
const isAt = (address: string): 'page' | undefined =>
  window.location.hash === address ? 'page' : undefined;

export function Header({
  mode,
  title,
}: {
  mode: 'start' | 'editing' | 'running' | 'plain';
  /** Where the user is, if the screen itself does not say it. */
  title?: string;
}): ReactElement {
  const [showsExamples, setShowsExamples] = useState(false);
  const isFile = mode === 'editing' || mode === 'running';
  return (
    <header className="flex h-14 flex-none items-center gap-1 border-b border-line bg-paper pr-4 pl-6 font-ui text-ink max-[1099px]:pl-4 max-[699px]:pr-2">
      <a
        href="#/"
        aria-current={mode === 'start' ? 'page' : undefined}
        className={`mr-4 max-[699px]:mr-0 rounded font-math text-[21px] font-semibold ${isFile ? 'max-[699px]:sr-only max-[699px]:focus:not-sr-only' : ''}`}
      >
        TuringCanvas
      </a>
      {isFile ? (
        <FileControls isRunning={mode === 'running'} />
      ) : (
        <>
          <span className="min-w-0 flex-1 truncate text-soft">{title}</span>
          {mode === 'start' && (
            <>
              <Button icon="open" onClick={() => void openFromDisk()}>
                <span className="max-[699px]:sr-only">Open file</span>
              </Button>
              <Button
                className="max-[699px]:px-2"
                onClick={() => {
                  setShowsExamples(true);
                }}
              >
                Examples
              </Button>
            </>
          )}
          <a href="#/help" aria-current={isAt('#/help')} className={LINK}>
            Help
          </a>
          <a href="#/settings" aria-current={isAt('#/settings')} className={LINK}>
            Settings
          </a>
          {showsExamples && (
            <Examples
              onClose={() => {
                setShowsExamples(false);
              }}
            />
          )}
        </>
      )}
    </header>
  );
}

function FileControls({ isRunning }: { isRunning: boolean }): ReactElement | null {
  const doc = useDocumentStore((s) => s.doc);
  const canUndo = useDocumentStore((s) => !isRunning && s.past.length > 0);
  const canRedo = useDocumentStore((s) => !isRunning && s.future.length > 0);
  const [isRenaming, setIsRenaming] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  useGlobalKeys(canUndo, canRedo);
  if (!doc) return null;

  const menus = fileMenus(
    doc,
    () => {
      setIsRenaming(true);
    },
    () => {
      setIsDeleting(true);
    },
  );
  return (
    <>
      <FileName name={doc.name} isRenaming={isRenaming} setIsRenaming={setIsRenaming} />
      <SaveState />
      <span className="flex-1" />
      {isRunning ? (
        // The keys keep "Stop and edit" from becoming "Redo" with the focus on it.
        <Fragment key="run">
          <Button
            icon="fit"
            title="Presentation view"
            onClick={() => {
              useSessionStore.setState({ presenting: true });
            }}
          >
            <span className="max-[699px]:sr-only">Presentation view</span>
          </Button>
          <Button variant="outline" icon="close" onClick={stopRun}>
            Stop and edit
          </Button>
        </Fragment>
      ) : (
        <Fragment key="edit">
          <Button icon="undo" label="Undo" disabled={!canUndo} onClick={undo} />
          <Button
            icon="redo"
            label="Redo"
            disabled={!canRedo}
            onClick={redo}
            className="max-[699px]:hidden"
          />
          <div className="flex gap-1 max-[1099px]:hidden">
            {menus.map((menu) => (
              <Menu key={menu.label} {...menu} />
            ))}
          </div>
          <div className="min-[1100px]:hidden">
            <Menu
              label="Menu"
              items={[
                {
                  label: 'Redo',
                  shortcut: withCommand('Y'),
                  disabled: canRedo ? undefined : 'Nothing to redo',
                  onSelect: redo,
                },
                ...menus.flatMap((menu) => menu.items),
              ]}
            />
          </div>
        </Fragment>
      )}
      {isDeleting && (
        <Dialog
          title={`Delete ${doc.name}?`}
          onClose={() => {
            setIsDeleting(false);
          }}
          footer={
            <>
              <Button variant="primary" onClick={deleteOpenFile}>
                Delete file
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setIsDeleting(false);
                }}
              >
                Keep file
              </Button>
            </>
          }
        >
          <p>This cannot be undone.</p>
        </Dialog>
      )}
    </>
  );
}

function FileName({
  name,
  isRenaming,
  setIsRenaming,
}: {
  name: string;
  isRenaming: boolean;
  setIsRenaming: (isRenaming: boolean) => void;
}): ReactElement {
  const [draft, setDraft] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  /** With the keyboard the focus stays on the name; after a click elsewhere it is there. */
  const finish = (accept: boolean, keepFocus: boolean): void => {
    const next = draft?.trim();
    if (accept && next) edit((doc) => (doc.name === next ? doc : { ...doc, name: next }));
    setDraft(null);
    setIsRenaming(false);
    if (keepFocus) {
      requestAnimationFrame(() => heading.current?.querySelector('button')?.focus());
    }
  };

  return (
    <h1 ref={heading} className="min-w-0">
      {isRenaming ? (
        <Field
          label="File name"
          hideLabel
          autoFocus
          value={draft ?? name}
          onChange={setDraft}
          onBlur={() => {
            finish(true, false);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === 'Escape') {
              finish(event.key === 'Enter', true);
            }
          }}
        />
      ) : (
        <Button
          aria-label={`Rename ${name}`}
          title={name}
          className="max-w-full font-bold"
          onClick={() => {
            setIsRenaming(true);
          }}
        >
          <span className="truncate">{name}</span>
        </Button>
      )}
    </h1>
  );
}

function SaveState(): ReactElement {
  const state = useDocumentStore((s) => s.saveState);
  if (state === 'failed') {
    return (
      <span
        role="status"
        className="flex flex-none items-center gap-1 text-sm font-bold whitespace-nowrap text-no"
      >
        <Icon name="alert" />
        Not saved
      </span>
    );
  }
  return (
    <span role="status" className="text-sm whitespace-nowrap text-soft max-[1099px]:sr-only">
      {state === 'saving' ? 'Saving…' : 'Saved in this browser'}
    </span>
  );
}

function useGlobalKeys(canUndo: boolean, canRedo: boolean): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.altKey || document.querySelector('dialog[open]')) return;
      if (isShortcut(event, 'save')) {
        event.preventDefault();
        saveCopy();
        return;
      }
      const isRedo = isShortcut(event, 'redo');
      if (!isRedo && !isShortcut(event, 'undo')) return;
      // Fields undo their own text.
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea')) return;
      event.preventDefault();
      if (isRedo ? canRedo : canUndo) (isRedo ? redo : undo)();
    };
    window.addEventListener('keydown', onKeyDown);
    return (): void => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [canUndo, canRedo]);
}
