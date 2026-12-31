import { useEffect, useState, type ReactElement, type ReactNode } from 'react';
import { canStore, listFiles, loadFile, type FileEntry } from '../../store/library';
import type { TcDocument } from '../../types/document';
import { KIND_NAMES, newFile, openDropped } from '../files';
import { formatRoute } from '../shell/route';
import { ageOf } from './age';

/** The recent files, and every kind of file in the class of languages it can describe. */
export function StartScreen(): ReactElement {
  const isDropping = useFileDrop();
  return (
    <div className="relative grid min-h-full flex-none grid-cols-[376px_1fr] max-[1279px]:grid-cols-[300px_1fr] max-[1099px]:grid-cols-1 max-[1099px]:content-start">
      <RecentFiles />
      <section
        aria-labelledby="start-title"
        className="px-12 py-8 max-[1279px]:px-8 max-[699px]:px-4"
      >
        <h1
          id="start-title"
          className="font-math text-[38px] leading-[1.15] font-medium max-[699px]:text-[30px]"
        >
          What do you want to define?
        </h1>
        <p className="mt-2 max-w-[60ch] text-[17px] text-soft">
          Each one sits in the class of languages it can describe.
        </p>
        <Languages />
      </section>
      {isDropping && (
        <p className="pointer-events-none fixed inset-x-4 top-[72px] bottom-4 z-10 flex items-center justify-center rounded-lg border-2 border-dashed border-spot bg-wash font-math text-2xl font-semibold">
          Drop the file to open it
        </p>
      )}
    </div>
  );
}

// ── Recent files ─────────────────────────────────────────────────────────────

const SHOWN = 8;
const SHOWN_NARROW = 3;

function RecentFiles(): ReactElement {
  const [files] = useState(listFiles);
  const [isStoring] = useState(canStore);
  const [now] = useState(Date.now);
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? files : files.slice(0, SHOWN);

  return (
    <section
      aria-labelledby="recent-title"
      className="flex flex-col bg-margin p-7 max-[1099px]:border-b max-[1099px]:border-line max-[1099px]:px-8 max-[1099px]:py-5 max-[699px]:px-4"
    >
      <h2 id="recent-title" className="font-math text-2xl font-semibold">
        Recent
      </h2>
      {files.length === 0 ? (
        <p className="mt-2 text-soft">Your files will appear here.</p>
      ) : (
        <ul className="mt-3">
          {shown.map((file, i) => (
            <li
              key={file.id}
              className={`border-t border-line ${!showAll && i >= SHOWN_NARROW ? 'max-[1099px]:hidden' : ''}`}
            >
              <a
                href={formatRoute({ view: 'file', id: file.id })}
                className="group block rounded py-2.5"
              >
                <b className="block truncate group-hover:underline" title={file.name}>
                  {file.name}
                </b>
                <small className="block text-sm text-soft">{describe(file, now)}</small>
              </a>
            </li>
          ))}
        </ul>
      )}
      {!showAll && files.length > SHOWN_NARROW && (
        <button
          type="button"
          onClick={() => {
            setShowAll(true);
          }}
          className={`h-10 cursor-pointer self-start rounded font-bold text-spot underline underline-offset-4 pointer-coarse:h-11 ${files.length <= SHOWN ? 'min-[1100px]:hidden' : ''}`}
        >
          Show all {files.length} files
        </button>
      )}
      <p className="mt-auto pt-4 text-sm text-soft max-[1099px]:pt-2">
        {isStoring
          ? 'Files stay in this browser. Save a copy to keep them elsewhere.'
          : 'This browser does not keep files here. Save a copy before you leave.'}
      </p>
    </section>
  );
}

function describe(file: FileEntry, now: number): string {
  const doc = loadFile(file.id)?.doc;
  const size = doc && sizeOf(doc);
  return [KIND_NAMES[file.kind], size, `edited ${ageOf(file.updatedAt, now)}`]
    .filter(Boolean)
    .join(', ');
}

function sizeOf(doc: TcDocument): string {
  if (doc.kind === 'regex') return '';
  const [count, unit] =
    doc.kind === 'grammar' ? [doc.rules.length, 'rule'] : [doc.states.length, 'state'];
  return `${count.toString()} ${unit}${count === 1 ? '' : 's'}`;
}

// ── Classes of languages ─────────────────────────────────────────────────────

/**
 * On a wide window every class is an oval inside the next larger one, and every name has its
 * place in percent of the picture. On a narrow window the same elements are nested lists.
 */
const OVAL =
  'absolute rounded-[50%] border-[1.5px] border-ink bg-spot/[.055] max-[1099px]:static max-[1099px]:mt-4 max-[1099px]:rounded-lg max-[1099px]:p-4';
const CLASS_NAME =
  'absolute inset-x-0 text-center font-math text-xl italic max-[1099px]:static max-[1099px]:text-left';
const NAMES = 'max-[1099px]:flex max-[1099px]:flex-wrap max-[1099px]:gap-x-6';
const NAME =
  'inline-flex h-10 cursor-pointer items-center rounded text-[17px] font-bold whitespace-nowrap text-spot underline decoration-1 underline-offset-4 hover:decoration-2 pointer-coarse:h-11 min-[1280px]:text-lg';

function Languages(): ReactElement {
  return (
    <div className="relative mt-4 aspect-[980/690] max-[1279px]:mb-24 max-[1099px]:mb-0 w-full max-w-[980px] max-[1099px]:aspect-auto">
      <Oval name="Recursively enumerable languages" at="inset-x-0 top-0 h-[97%]" title="top-[3.5%]">
        <ul className={NAMES}>
          <Place at="top-[15.5%] left-[33%]">
            <Create kind="tm">Turing machine</Create>
          </Place>
          <Place at="top-[15.5%] left-[67%]">
            <Create kind="tm" tapes={2}>
              Multi-tape Turing machine
            </Create>
          </Place>
        </ul>
        <Oval
          name="Context-free languages"
          at="inset-x-[9.7%] top-[26%] h-[70.5%]"
          title="top-[5%]"
        >
          <ul className={NAMES}>
            <Place at="top-[21%] left-[23.5%]">
              <Create kind="pda">Pushdown automaton</Create>
            </Place>
            <Place at="top-[21%] left-[53%]">
              <Create kind="grammar" rules="S -> aSb | ε">
                Context-free grammar
              </Create>
            </Place>
            <Place at="top-[21%] left-[79.5%]">
              <Pumping family="context-free" />
            </Place>
          </ul>
          <Oval name="Regular languages" at="inset-x-[12%] top-[36%] h-[60%]" title="top-[9%]">
            <ul className={NAMES}>
              <Place at="top-[36%] left-[30%]">
                <Create kind="fa">Finite automaton</Create>
              </Place>
              <Place at="top-[36%] left-[70%]">
                <Create kind="regex">Regular expression</Create>
              </Place>
              <Place at="top-[60%] left-[30%]">
                <Create kind="grammar" rules="S -> aS | b">
                  Regular grammar
                </Create>
              </Place>
              <Place at="top-[60%] left-[70%]">
                <Pumping family="regular" />
              </Place>
            </ul>
          </Oval>
        </Oval>
      </Oval>
      <div className="absolute -bottom-4 left-0 max-[1279px]:top-full max-[1279px]:mt-2 max-[1099px]:static max-[1099px]:mt-4 max-[1099px]:px-4">
        <h2 className="font-math text-xl italic">Machines with output</h2>
        <ul
          className={`flex flex-col max-[1279px]:flex-row max-[1279px]:gap-x-6 max-[1279px]:flex-wrap`}
        >
          <li>
            <Create kind="mealy">Mealy machine</Create>
          </li>
          <li>
            <Create kind="moore">Moore machine</Create>
          </li>
        </ul>
      </div>
    </div>
  );
}

function Oval(props: {
  name: string;
  at: string;
  title: string;
  children: ReactNode;
}): ReactElement {
  return (
    <div className={`${OVAL} ${props.at} max-[1099px]:h-auto`}>
      <h2 className={`${CLASS_NAME} ${props.title}`}>{props.name}</h2>
      {props.children}
    </div>
  );
}

/** The middle of a name. */
function Place({ at, children }: { at: string; children: ReactNode }): ReactElement {
  return (
    <li className={`absolute -translate-1/2 max-[1099px]:static max-[1099px]:translate-0 ${at}`}>
      {children}
    </li>
  );
}

function Create({
  kind,
  children,
  ...options
}: {
  kind: TcDocument['kind'];
  tapes?: number;
  rules?: string;
  children: string;
}): ReactElement {
  return (
    <button
      type="button"
      className={NAME}
      onClick={() => {
        newFile(kind, options);
      }}
    >
      {children}
    </button>
  );
}

function Pumping({ family }: { family: 'regular' | 'context-free' }): ReactElement {
  return (
    <a href={formatRoute({ view: 'pumping', family })} className={NAME}>
      Pumping lemma<span className="sr-only">&nbsp;for {family} languages</span>
    </a>
  );
}

// ── Dropping a file ──────────────────────────────────────────────────────────

/** Whether a file is held over the page. */
function useFileDrop(): boolean {
  const [isOver, setIsOver] = useState(false);
  useEffect(() => {
    const onDragOver = (event: DragEvent): void => {
      if (!event.dataTransfer?.types.includes('Files')) return;
      // Without this the browser would leave the page and show the file.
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
    return () => {
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, []);
  return isOver;
}
