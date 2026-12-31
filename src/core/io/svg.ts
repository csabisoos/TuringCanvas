/** A drawing as a picture that looks the same outside of the app: nothing here needs its styles. */
import type { DocNote, DocState, GraphDocument } from '../../types/document';
import {
  ARROW,
  arrowHead,
  drawingBounds,
  INITIAL_ARROW,
  INNER,
  LINE_HEIGHT,
  nameParts,
  placeName,
  room,
  roomOf,
  STATE_RADIUS as R,
  svg,
  transitionLayout,
} from '../model/notation';

const INK = '#16202b';
const PAPER = '#ffffff';
const MARGIN = 24;
const NOTE = { width: 224, letters: 24, line: 21, padding: 12 };

const ENTITIES: Partial<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** XML allows no control characters but tab and new line, not even escaped. */
const isAllowed = (c: string): boolean => c >= ' ' || c === '\n' || c === '\t';

export function escapeXml(text: string): string {
  return Array.from(text)
    .filter(isAllowed)
    .map((c) => ENTITIES[c] ?? c)
    .join('');
}

type Attributes = Record<string, string | number>;

function tag(name: string, attributes: Attributes, content = ''): string {
  const list = Object.entries(attributes)
    .map(([key, value]) => ` ${key}="${escapeXml(value.toString())}"`)
    .join('');
  return `<${name}${list}>${content}</${name}>`;
}

const LINE: Attributes = { fill: 'none', stroke: INK, 'stroke-width': 1.75 };
/** Paper around the letters, so that lines behind them do not disturb. */
const HALO: Attributes = {
  stroke: PAPER,
  'stroke-width': 5,
  'stroke-linejoin': 'round',
  'paint-order': 'stroke',
};

const head = (x: number, y: number, angle: number): string =>
  tag('path', {
    d: arrowHead(),
    fill: INK,
    transform: svg('translate(', x, y, ') rotate(', angle, ')'),
  });

function transitionsOf(doc: GraphDocument): string {
  const at = new Map(doc.states.map((s) => [s.id, s]));
  return doc.transitions
    .map((t) => {
      const { path, tip, label, lines } = transitionLayout(
        doc,
        t,
        (id) => at.get(id) ?? { x: 0, y: 0 },
        true,
      );
      const text = lines
        .map((line, i) => {
          const y = label.y + (i - (lines.length - 1) / 2) * LINE_HEIGHT + 6;
          return tag('tspan', { x: label.x, y }, escapeXml(line));
        })
        .join('');
      return tag(
        'g',
        { 'data-transition': '' },
        tag('path', { ...LINE, d: path }) +
          head(tip.x, tip.y, tip.angle) +
          tag('text', { 'text-anchor': 'middle', 'font-size': 21, fill: INK, ...HALO }, text),
      );
    })
    .join('');
}

function stateOf(state: DocState, isMoore: boolean): string {
  const { text, below } = placeName(state.name);
  const { base, index } = nameParts(text);
  const name =
    index === null
      ? escapeXml(text)
      : tag('tspan', { 'font-style': 'italic' }, escapeXml(base)) +
        tag('tspan', { dy: '.28em', 'font-size': '.68em' }, escapeXml(index));
  const parts = [
    state.initial
      ? tag('path', { ...LINE, d: svg('M', -R - INITIAL_ARROW, 0, 'H', -R - ARROW) }) +
        head(-R - 1, 0, 0)
      : '',
    tag('circle', { ...LINE, r: R, fill: PAPER }),
    state.accepting ? tag('circle', { ...LINE, r: R - INNER }) : '',
    tag(
      'text',
      {
        y: below ? R + 22 : isMoore ? -7 : 8,
        'text-anchor': 'middle',
        'font-size': below ? 19 : isMoore ? 20 : 24,
        fill: INK,
        ...(below ? HALO : {}),
      },
      name,
    ),
    isMoore
      ? tag('path', { ...LINE, 'stroke-width': 1, d: svg('M', -R + 8, 2, 'H', R - 8) }) +
        tag(
          'text',
          { y: 21, 'text-anchor': 'middle', 'font-size': 17, fill: INK },
          escapeXml(state.output === undefined ? '?' : state.output || 'ε'),
        )
      : '',
  ];
  return tag(
    'g',
    { 'data-state': '', transform: svg('translate(', state.x, state.y, ')') },
    parts.join(''),
  );
}

/** The text of a note in lines that fit into its frame. */
function wrap(text: string): string[] {
  return text.split('\n').flatMap((paragraph) => {
    const lines = [''];
    // shortcut: counts letters instead of measuring them, a wide text may come close to the frame
    for (const word of paragraph.split(' ')) {
      const last = lines[lines.length - 1];
      if (last !== '' && room(last) + 1 + room(word) <= NOTE.letters) {
        lines[lines.length - 1] = `${last} ${word}`;
        continue;
      }
      if (last !== '') lines.push('');
      for (const letter of word) {
        const line = lines[lines.length - 1];
        if (room(line) + roomOf(letter) > NOTE.letters) lines.push(letter);
        else lines[lines.length - 1] = line + letter;
      }
    }
    return lines;
  });
}

const noteHeight = (lines: string[]): number => lines.length * NOTE.line + 2 * NOTE.padding;

function noteOf({ x, y, text }: DocNote): string {
  const lines = wrap(text);
  return tag(
    'g',
    { 'data-note': '' },
    tag('rect', {
      ...LINE,
      x,
      y,
      width: NOTE.width,
      height: noteHeight(lines),
      rx: 4,
      fill: PAPER,
      stroke: '#6b7985',
      'stroke-width': 1,
    }) +
      tag(
        'text',
        { 'font-family': "'PT Sans', sans-serif", 'font-size': 15, fill: INK },
        lines
          .map((line, i) =>
            tag(
              'tspan',
              { x: x + NOTE.padding, y: y + NOTE.padding + 15 + i * NOTE.line },
              escapeXml(line),
            ),
          )
          .join(''),
      ),
  );
}

export function documentToSvg(doc: GraphDocument, { fontCss = '' } = {}): string {
  const boxes = [
    ...(doc.states.length > 0 || doc.notes.length === 0 ? [drawingBounds(doc, true)] : []),
    ...doc.notes.map(({ x, y, text }) => ({
      x,
      y,
      width: NOTE.width,
      height: noteHeight(wrap(text)),
    })),
  ];
  const x = Math.min(...boxes.map((b) => b.x)) - MARGIN;
  const y = Math.min(...boxes.map((b) => b.y)) - MARGIN;
  const width = Math.max(...boxes.map((b) => b.x + b.width)) + MARGIN - x;
  const height = Math.max(...boxes.map((b) => b.y + b.height)) + MARGIN - y;
  return tag(
    'svg',
    {
      xmlns: 'http://www.w3.org/2000/svg',
      width,
      height,
      viewBox: svg(x, y, width, height),
      'font-family': "'STIX Two Text', 'STIX Two Math', 'Times New Roman', serif",
    },
    tag('title', {}, escapeXml(doc.name)) +
      (fontCss === '' ? '' : tag('style', {}, escapeXml(fontCss))) +
      tag('rect', { x, y, width, height, fill: PAPER }) +
      transitionsOf(doc) +
      doc.states.map((s) => stateOf(s, doc.kind === 'moore')).join('') +
      doc.notes.map(noteOf).join(''),
  );
}
