import {
  useRef,
  useState,
  useSyncExternalStore,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';
import { closeDocument, discardEdits } from '../../store/documentStore';
import {
  deleteFile,
  filesIndex,
  listFiles,
  sizeOfFiles,
  subscribeToFiles,
} from '../../store/library';
import { updateSettings, useSettings, type Settings } from '../../store/settingsStore';
import { Button } from '../components/Button';
import { Dialog } from '../components/Dialog';

const THEMES: [Settings['theme'], string][] = [
  ['light', 'Light'],
  ['dark', 'Dark'],
  ['system', 'Same as the system'],
];
const SPEEDS: [number, string][] = [
  [1500, 'Slow'],
  [900, 'Normal'],
  [300, 'Fast'],
];

const count = (n: number): string => `${n.toLocaleString('en-US')} ${n === 1 ? 'file' : 'files'}`;

export function SettingsScreen(): ReactElement {
  const { theme, showGrid, playbackMs } = useSettings();
  // Earlier versions stored other times.
  const [speed] = [...SPEEDS].sort(
    ([a], [b]) => Math.abs(a - playbackMs) - Math.abs(b - playbackMs),
  )[0];
  return (
    <div className="max-w-[640px] px-10 pt-7 pb-10 max-[700px]:px-4">
      <h1 className="mb-6 font-math text-[38px] leading-tight font-medium">Settings</h1>
      <Choice
        legend="Theme"
        name="theme"
        options={THEMES}
        value={theme}
        onChange={(next) => {
          updateSettings({ theme: next });
        }}
      />
      <Section title="Drawing">
        <label className="flex min-h-10 w-fit items-center gap-3 pointer-coarse:min-h-11">
          <input
            type="checkbox"
            className="size-5 accent-spot"
            checked={showGrid}
            onChange={({ target }) => {
              updateSettings({ showGrid: target.checked });
            }}
          />
          Show grid points
        </label>
      </Section>
      <Choice
        legend="Playback speed"
        name="speed"
        options={SPEEDS}
        value={speed}
        onChange={(next) => {
          updateSettings({ playbackMs: next });
        }}
      />
      <Files />
    </div>
  );
}

function Section({
  title,
  heading,
  children,
}: {
  title: string;
  heading?: Ref<HTMLHeadingElement>;
  children: ReactNode;
}): ReactElement {
  return (
    <section className="border-t border-line py-5">
      <h2 ref={heading} tabIndex={-1} className="mb-1.5 font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Choice<T extends string | number>({
  legend,
  name,
  options,
  value,
  onChange,
}: {
  legend: string;
  name: string;
  options: [T, string][];
  value: T;
  onChange: (value: T) => void;
}): ReactElement {
  return (
    <fieldset className="border-t border-line py-5">
      <legend className="float-left mb-1.5 w-full font-bold">{legend}</legend>
      <div className="clear-both flex flex-wrap gap-x-7">
        {options.map(([option, label]) => (
          <label
            key={option}
            className="flex min-h-10 items-center gap-2.5 pointer-coarse:min-h-11"
          >
            <input
              type="radio"
              name={name}
              className="size-5 accent-spot"
              checked={option === value}
              onChange={() => {
                onChange(option);
              }}
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Files(): ReactElement {
  const index = useSyncExternalStore(subscribeToFiles, filesIndex);
  const [isAsking, setIsAsking] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const files = listFiles(index);
  // Files without content are not listed on the start screen either.
  const shown = files.filter((file) => !file.isBlank).length;
  const close = (): void => {
    setIsAsking(false);
  };
  return (
    <Section title="Files in this browser" heading={heading}>
      <p className="mb-3">
        {shown === 0
          ? 'No files'
          : `${count(shown)}, ${Math.ceil(sizeOfFiles() / 1024).toLocaleString('en-US')} KB`}
      </p>
      <Button
        variant="outline"
        icon="trash"
        disabled={shown === 0}
        onClick={() => {
          setIsAsking(true);
        }}
      >
        Delete all files
      </Button>
      {isAsking && (
        <Dialog
          title={`Delete ${count(shown)}?`}
          onClose={close}
          footer={
            <>
              <Button
                variant="primary"
                onClick={() => {
                  // The file that was open last would come back with the browser's Back.
                  discardEdits();
                  closeDocument();
                  for (const { id } of files) deleteFile(id);
                  close();
                  // The button that opened the question is switched off now.
                  requestAnimationFrame(() => heading.current?.focus());
                }}
              >
                Delete {count(shown)}
              </Button>
              <Button variant="outline" onClick={close}>
                Keep files
              </Button>
            </>
          }
        >
          <p>This cannot be undone. To keep a file, open it and use File, Save a copy before.</p>
        </Dialog>
      )}
    </Section>
  );
}
