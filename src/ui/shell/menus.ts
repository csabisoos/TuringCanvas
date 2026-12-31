import { useAutomataStore } from '../../store/useAutomataStore';
import { diagnose } from '../../core/model/diagnose';
import {
  isGraph,
  useSessionStore,
  type ConversionName,
  type SessionState,
} from '../../store/sessionStore';
import type { DocumentKind, TcDocument } from '../../types/document';
import type { MenuItem } from '../components/Menu';
import { openFromDisk, saveCopy, saveJff } from '../files';
import { navigate } from './route';

const isMac = /Mac|iP(hone|ad)/.test(navigator.userAgent);
export const shortcut = (key: string): string => (isMac ? `⌘${key}` : `Ctrl+${key}`);

const HELP: { label: string; items: MenuItem[] } = {
  label: 'Help',
  items: [
    {
      label: 'Guide',
      onSelect: () => {
        navigate({ view: 'help' });
      },
    },
    {
      label: 'Keyboard shortcuts',
      onSelect: () => {
        navigate({ view: 'help' });
      },
    },
    {
      label: 'Settings',
      onSelect: () => {
        navigate({ view: 'settings' });
      },
    },
  ],
};

const CONVERSIONS: Record<DocumentKind, [label: string, name: ConversionName][]> = {
  fa: [
    ['NFA to DFA', 'toDfa'],
    ['Minimise the DFA', 'minimise'],
    ['To a regular expression', 'toRegex'],
    ['To a regular grammar', 'toGrammar'],
  ],
  pda: [['To a grammar', 'toGrammar']],
  mealy: [['To a Moore machine', 'toMoore']],
  moore: [['To a Mealy machine', 'toMealy']],
  tm: [],
  grammar: [
    ['To a finite automaton', 'toFa'],
    ['To a pushdown automaton', 'toPda'],
  ],
  regex: [['To an ε-NFA', 'toNfa']],
};

/** The menus of an open file. */
export function fileMenus(
  doc: TcDocument,
  rename: () => void,
  askDelete: () => void,
): { label: string; items: MenuItem[] }[] {
  const old = useAutomataStore.getState();
  const isEmpty = isGraph(doc) && doc.states.length === 0;
  const noDrawing = !isGraph(doc)
    ? 'Only drawings can be exported'
    : isEmpty
      ? 'Draw a state first'
      : undefined;

  const open = (dialog: SessionState['dialog']) => (): void => {
    useSessionStore.setState({ dialog });
  };
  const convert = CONVERSIONS[doc.kind].map(([label, name]) => ({
    label,
    disabled: isEmpty ? 'Draw a state first' : undefined,
    onSelect: open(name),
  }));
  const check: MenuItem[] = [];
  if (isGraph(doc)) {
    check.push({
      label: 'Test many',
      hint: 'Run a list of inputs',
      disabled: isEmpty ? 'Draw a state first' : undefined,
      onSelect: open('tests'),
    });
  }
  if (doc.kind === 'fa') {
    const codes = new Set(diagnose(doc).map((d) => d.code));
    check.push({
      label: 'Complete with a trap state',
      disabled: codes.has('nondeterministic')
        ? 'Only for a deterministic automaton'
        : codes.has('incomplete')
          ? undefined
          : 'No transition is missing',
      onSelect: open('complete'),
    });
  }
  if (doc.kind === 'fa' || doc.kind === 'regex') {
    check.push({
      label: 'Compare with another file',
      hint: 'Do both accept the same words?',
      disabled: isEmpty ? 'Draw a state first' : undefined,
      onSelect: open('compare'),
    });
  }

  return [
    {
      label: 'File',
      items: [
        {
          label: 'New',
          hint: 'Choose what to define',
          onSelect: () => {
            navigate({ view: 'start' });
          },
        },
        { label: 'Open', hint: 'A .json or .jff file', onSelect: () => void openFromDisk() },
        {
          label: 'Save a copy',
          hint: 'As a .json file',
          shortcut: shortcut('S'),
          onSelect: saveCopy,
        },
        { label: 'Save as JFLAP', hint: 'As a .jff file', onSelect: saveJff },
        {
          label: 'Export image (PNG)',
          disabled: noDrawing,
          onSelect: () => {
            old.exportImage('png');
          },
        },
        {
          label: 'Export image (SVG)',
          disabled: noDrawing,
          onSelect: () => {
            old.exportImage('svg');
          },
        },
        { label: 'Export LaTeX', disabled: noDrawing, onSelect: old.exportLaTeX },
        { label: 'Rename', onSelect: rename },
        { label: 'Delete file', onSelect: askDelete },
      ],
    },
    { label: 'Convert', items: convert },
    { label: 'Check', items: check },
    HELP,
  ].filter((menu) => menu.items.length > 0);
}
