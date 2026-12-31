import type { GraphDocument } from '../../types/document';
import { formatLabel } from '../model/labels';
import { chunk, nameParts, placeName, STATE_RADIUS, transitionLayout } from '../model/notation';

const PX_PER_CM = 60;
const NEW_LINE = ' \\\\{} ';

const TEXT: Partial<Record<string, string>> = {
  '\\': '\\textbackslash{}',
  '^': '\\textasciicircum{}',
  '~': '\\textasciitilde{}',
  '<': '\\textless{}',
  '>': '\\textgreater{}',
  '|': '\\textbar{}',
};

export function escapeTex(text: string): string {
  return text.replace(/[\\{}$&#%_^~<>|]/g, (c) => TEXT[c] ?? `\\${c}`);
}

const SIGNS: Record<string, string> = {
  ε: '\\varepsilon',
  λ: '\\lambda',
  '□': '\\square',
  '⊥': '\\bot',
  '∅': '\\emptyset',
};

/** In math mode; single letters become italic, as in textbooks. */
function math(text: string): string {
  const parts = Array.from(text).map((c) =>
    c in SIGNS
      ? `${SIGNS[c]} `
      : /[a-zA-Z0-9 ,;/()[\]+*=.:!?|<>]/.test(c)
        ? c
        : /[{}$&#%_]/.test(c)
          ? `\\${c}`
          : `\\text{${escapeTex(c)}}`,
  );
  // The space ends a command; before a sign it is not needed.
  return `$${parts
    .join('')
    .replace(/(\\[a-z]+) (?![a-zA-Z])/g, '$1')
    .trim()}$`;
}

function words(text: string): string {
  return escapeTex(text).replace(/[ελ□⊥∅]/g, (c) => `$${SIGNS[c]}$`);
}

function nameOf(name: string): string {
  const { base, index } = nameParts(name);
  if (index === null) return words(name);
  if (!/^[a-zA-Z]+$/.test(base)) return `$\\text{${words(base)}}_{${index}}$`;
  return `$${base.length > 1 ? `\\mathit{${base}}` : base}_{${index}}$`;
}

/** For the TikZ bend, which is the angle at which the curve leaves the state. */
function bendAngle(bend: number, length: number): number {
  // TikZ puts the control points at 0.3915 of the length, so the curve rises to 3/4 of their height.
  const sine = bend / (0.75 * 0.3915 * length);
  return Math.round((Math.asin(Math.min(sine, 1)) * 180) / Math.PI);
}

export function documentToTikz(doc: GraphDocument): string {
  const all = [...doc.states, ...doc.notes];
  const left = Math.min(...all.map((s) => s.x));
  const top = Math.min(...all.map((s) => s.y));
  const at = ({ x, y }: { x: number; y: number }): string => {
    const cm = (px: number): string => (px / PX_PER_CM + 0).toFixed(2);
    return `at (${cm(x - left)}, ${cm(top - y || 0)})`;
  };
  const nodes = new Map(doc.states.map((s, i) => [s.id, `s${i.toString()}`]));
  const states = new Map(doc.states.map((s) => [s.id, s]));

  const body = doc.states.map((s) => {
    const { below } = placeName(s.name);
    const options = [
      doc.kind === 'moore' ? 'state with output' : 'state',
      ...(s.initial ? ['initial'] : []),
      ...(s.accepting ? ['accepting'] : []),
      ...(below ? [`label={below:{${nameOf(s.name)}}}`] : []),
    ].join(', ');
    const name = below ? '' : nameOf(s.name);
    const output = s.output === undefined ? '?' : math(s.output || 'ε');
    const text = doc.kind === 'moore' ? `${name} \\nodepart{lower} ${output}` : name;
    return `  \\node[${options}] (${nodes.get(s.id) ?? ''}) ${at(s)} {${text}};`;
  });
  for (const note of doc.notes) {
    const text = note.text.split('\n').map(words).join(NEW_LINE);
    body.push(
      `  \\node[draw, rounded corners, align=left, text width=3.4cm, anchor=north west] ${at(note)} {${text}};`,
    );
  }

  const edges = doc.transitions.map((t) => {
    const { bend } = transitionLayout(doc, t, (id) => states.get(id) ?? { x: 0, y: 0 });
    const [a, b] = [states.get(t.from), states.get(t.to)];
    const length = a && b ? Math.hypot(b.x - a.x, b.y - a.y) : 0;
    const option =
      t.from === t.to
        ? ' [loop above]'
        : bend > 0 && length > 0
          ? ` [bend left=${bendAngle(bend, length).toString()}]`
          : '';
    const labels = t.labels.map((l) => formatLabel(doc.kind, l));
    const lines =
      doc.kind === 'pda' || doc.kind === 'tm' ? labels : chunk(labels).map((c) => c.join(', '));
    return `    (${nodes.get(t.from) ?? ''}) edge${option} node {${lines.map(math).join(NEW_LINE)}} (${nodes.get(t.to) ?? ''})`;
  });
  if (edges.length > 0) body.push('  \\path[->]', `${edges.join('\n')};`);

  const picture = [
    `\\begin{tikzpicture}[>={Stealth}, auto, initial text={}, every state/.style={minimum size=${((2 * STATE_RADIUS) / PX_PER_CM).toFixed(2)}cm}, every edge/.append style={align=center}]`,
    ...body,
    '\\end{tikzpicture}',
  ];
  // Mapped signs and Latin letters work everywhere.
  const isForeign = Array.from(picture.join('')).some((c) => c > '\u024f');
  return [
    '% \\usepackage{amsmath,amssymb,tikz}',
    '% \\usetikzlibrary{automata,positioning,arrows.meta}',
    ...(isForeign ? ['% Some letters need XeLaTeX or LuaLaTeX, and a font that has them.'] : []),
    ...picture,
    '',
  ].join('\n');
}
