import { useAutomataStore } from '../../store/useAutomataStore';
import { isGraph } from '../../store/sessionStore';
import type { TcDocument } from '../../types/document';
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

  const convert: MenuItem[] =
    doc.kind === 'fa'
      ? [
          {
            label: 'NFA to DFA',
            onSelect: () => {
              old.setNfaToDfaModalOpen(true);
            },
          },
          {
            label: 'Minimise the DFA',
            onSelect: () => {
              old.setMinimizationModalOpen(true);
            },
          },
          {
            label: 'To a regular expression',
            onSelect: () => {
              old.setGnfaModalOpen(true);
            },
          },
        ].map((item) => ({ ...item, disabled: isEmpty ? 'Draw a state first' : undefined }))
      : doc.kind === 'grammar'
        ? [
            {
              label: 'To or from a pushdown automaton',
              disabled: doc.rules.length === 0 ? 'Write a rule first' : undefined,
              onSelect: () => {
                old.setCfgPdaModalOpen(true);
              },
            },
          ]
        : [];
  const check: MenuItem[] =
    doc.kind === 'fa'
      ? [
          {
            label: 'Compare with another automaton',
            disabled: isEmpty ? 'Draw a state first' : undefined,
            onSelect: () => {
              old.setCompareModalOpen(true);
            },
          },
        ]
      : [];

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
