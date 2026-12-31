import type { ReactElement } from 'react';
import { removeItems } from '../../core/model/edit';
import { editGraph } from '../../store/documentStore';
import { setTool, useSessionStore, type Tool } from '../../store/sessionStore';
import { Button } from '../components/Button';

const TOOLS: { tool: Tool; label: string; key: string }[] = [
  { tool: 'select', label: 'Select', key: 'V' },
  { tool: 'state', label: 'State', key: 'S' },
  { tool: 'transition', label: 'Transition', key: 'T' },
  { tool: 'note', label: 'Note', key: 'N' },
];

export function ToolPalette(): ReactElement {
  const current = useSessionStore((s) => s.tool);
  const selection = useSessionStore((s) => s.selection);
  return (
    <div
      role="toolbar"
      aria-label="Tools"
      className="absolute top-5 left-6 z-5 flex gap-0.5 rounded-md border border-line bg-paper p-1 max-[1099px]:top-4 max-[1099px]:left-4 max-[699px]:top-2 max-[699px]:left-2"
    >
      {TOOLS.map(({ tool, label, key }) => (
        <Button
          key={tool}
          variant="tool"
          icon={tool}
          pressed={current === tool}
          aria-keyshortcuts={key}
          title={`${label} (${key})`}
          onClick={() => {
            setTool(tool);
          }}
        >
          <span className="max-[699px]:sr-only">{label}</span>
          <kbd aria-hidden="true" className="font-ui text-[13px] opacity-75 max-[1099px]:hidden">
            {key}
          </kbd>
        </Button>
      ))}
      <Button
        icon="trash"
        disabled={selection.size === 0}
        title="Delete what is selected"
        onClick={() => {
          editGraph((doc) => removeItems(doc, selection));
        }}
      >
        <span className="max-[699px]:sr-only">Delete</span>
      </Button>
    </div>
  );
}
