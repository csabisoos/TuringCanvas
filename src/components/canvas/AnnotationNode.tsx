import { useState, type ReactElement } from 'react';
import type { NodeProps } from '@xyflow/react';
import { useAutomataStore } from '../../store/useAutomataStore';

/** Every time a note is edited is one step for undo. */
let editCount = 0;

export interface AnnotationNodeData {
  text: string;
  [key: string]: unknown;
}

export function AnnotationNode({ id, data }: NodeProps): ReactElement {
  const updateAnnotation = useAutomataStore((s) => s.updateAnnotation);
  const deleteAnnotation = useAutomataStore((s) => s.deleteAnnotation);

  const saved = (data as AnnotationNodeData).text;
  const [text, setText] = useState(saved);
  const [isEditing, setIsEditing] = useState(false);

  return (
    <div className="min-w-44 max-w-72 rounded-xl border shadow-lg backdrop-blur-md p-3 flex flex-col gap-2 transition-all bg-amber-950/80 border-amber-600/70">
      {/* Header bar: drag handle, delete */}
      <div className="flex items-center justify-end border-b border-white/10 pb-1.5 drag-handle cursor-grab">
        <button
          type="button"
          onClick={() => {
            deleteAnnotation(id);
          }}
          className="text-white/40 hover:text-white text-xs px-1 cursor-pointer"
          title="Delete Note"
        >
          ✕
        </button>
      </div>

      {/* Note Body */}
      {isEditing ? (
        <textarea
          autoFocus
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            updateAnnotation(id, e.target.value, `note ${editCount.toString()}`);
          }}
          onBlur={() => {
            setIsEditing(false);
          }}
          className="nodrag w-full bg-transparent resize-none focus:outline-none font-sans text-xs leading-relaxed text-amber-100"
          rows={3}
        />
      ) : (
        <div
          onClick={() => {
            setText(saved);
            editCount++;
            setIsEditing(true);
          }}
          className="font-sans text-xs leading-relaxed min-h-8 cursor-text select-text whitespace-pre-wrap text-amber-100"
        >
          {saved || <span className="opacity-40 italic">Click to write note...</span>}
        </div>
      )}
    </div>
  );
}
