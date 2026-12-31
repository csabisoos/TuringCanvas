import type {
  AnyLabel,
  DocState,
  GraphDocument,
  GraphKind,
  Point,
  TcDocument,
} from '../../types/document';
import { parseGrammar } from '../grammar/Grammar';
import { noteUnreadable } from '../model/adapters';
import { arrange, connect, createDocument, freeStateName, moveItems } from '../model/edit';
import { BLANK, formatStack, parseLabels } from '../model/labels';
import {
  FileError,
  type LikelyKind,
  NOT_OUR_FILE,
  readJson,
  type ReadResult,
  unreadableNotice,
} from './json';

/*
 * JFLAP 7.1 files. Finite automata, pushdown automata and Turing machines with one tape are
 * checked against real files (tests/fixtures/jflap/opendsa). Unverified, written from memory:
 * several tapes, <transout>, <output>, grammars and regular expressions.
 */

const KINDS: Partial<Record<string, GraphKind>> = {
  fa: 'fa',
  pda: 'pda',
  turing: 'tm',
  mealy: 'mealy',
  moore: 'moore',
};
const MIN_DISTANCE = 90;
const SEPARATOR = /[,;/|]/;

/** Opens a file of either format. */
/** `likely`: the kind to choose if the content of an old file fits several. */
export function openText(fileName: string, text: string, likely?: LikelyKind): ReadResult {
  const content = text.replace(/^\uFEFF/, '').trim();
  const name = fileName.replace(/\.[^.]*$/, '') || fileName;
  return content.startsWith('<') ? readJff(content, name) : readJson(content, name, likely);
}

// ── Reading ──────────────────────────────────────────────────────────────────

const children = (parent: Element, tag: string): Element[] =>
  Array.from(parent.children).filter((child) => child.tagName === tag);
const child = (parent: Element, tag: string): Element | undefined =>
  Array.from(parent.children).find((c) => c.tagName === tag);
const textOf = (element: Element | undefined): string => element?.textContent?.trim() ?? '';

export function readJff(text: string, name: string): ReadResult {
  try {
    const xml = new DOMParser().parseFromString(text, 'text/xml');
    if (xml.querySelector('parsererror')) {
      throw new FileError(
        text.includes('<structure')
          ? 'This JFLAP file is damaged. It is not valid XML.'
          : NOT_OUR_FILE,
      );
    }
    const structure = xml.documentElement;
    if (structure.tagName !== 'structure') throw new FileError(NOT_OUR_FILE);
    const type = textOf(child(structure, 'type')).toLowerCase();
    if (type === 'grammar') return ok(readGrammar(structure, name));
    if (type === 're') return ok(readExpression(structure, name));
    const kind = KINDS[type];
    if (!kind) throw new FileError(`JFLAP files of the type "${type}" are not supported.`);
    const { doc, unreadable } = readAutomaton(structure, kind, name);
    return { status: 'ok', doc, notice: unreadableNotice(unreadable) };
  } catch (error) {
    if (error instanceof FileError) return { status: 'error', message: error.message };
    throw error;
  }
}

const ok = (doc: TcDocument): ReadResult => ({ status: 'ok', doc, notice: null });

function readGrammar(structure: Element, name: string): TcDocument {
  const rules = children(structure, 'production').map((production, i) => ({
    id: `r${i.toString()}`,
    left: textOf(child(production, 'left')),
    right: textOf(child(production, 'right')) || 'ε',
  }));
  return { ...createDocument('grammar', { name }), kind: 'grammar', rules };
}

/** JFLAP writes ! for ε, and only + for "or". */
function readExpression(structure: Element, name: string): TcDocument {
  const expression = textOf(child(structure, 'expression'))
    .replace(/[\\.|]/g, '\\$&')
    .replace(/!/g, 'ε');
  return { ...createDocument('regex', { name }), kind: 'regex', expression, tests: [] };
}

function readAutomaton(
  structure: Element,
  kind: GraphKind,
  name: string,
): { doc: GraphDocument; unreadable: number } {
  // Older versions of JFLAP have no <automaton> around the states.
  const automaton = child(structure, 'automaton') ?? structure;
  if (children(automaton, 'block').length > 0) {
    throw new FileError('Turing machines with building blocks are not supported.');
  }
  const tapes = Number(textOf(child(structure, 'tapes') ?? child(automaton, 'tapes')) || '1');
  if (![1, 2, 3, 4, 5].includes(tapes)) {
    throw new FileError(
      `Turing machines with 1 to 5 tapes are supported, but this one has ${tapes.toString()}.`,
    );
  }

  const states = readStates(automaton, kind);
  let doc = {
    ...createDocument(kind, { name, tapes }),
    states: [...states.values()],
  } as GraphDocument;
  // Without an accepting state only the empty stack can accept. The file does not say.
  if (doc.kind === 'pda' && !doc.states.some((s) => s.accepting)) {
    doc = { ...doc, acceptance: 'emptyStack' };
  }
  doc = spread(doc);

  let unreadable = 0;
  children(automaton, 'transition').forEach((element, i) => {
    const place = `Transition ${(i + 1).toString()}`;
    const end = (tag: 'from' | 'to'): DocState => {
      const id = textOf(child(element, tag));
      if (id === '') throw new FileError(`${place} has no valid ${tag}.`);
      const state = doc.states.find((s) => s.id === `s${id}`);
      if (state) return state;
      const does = tag === 'from' ? 'starts at' : 'points to';
      throw new FileError(`${place} ${does} state ${id}, which is not in the file.`);
    };
    const [from, to] = [end('from'), end('to')];
    const { label, text } = readLabel(element, kind, tapes);
    if (label) {
      doc = connect(doc, from.id, to.id, [label]).doc;
    } else {
      doc = noteUnreadable(doc, from, to, text, unreadable);
      unreadable++;
    }
  });
  return { doc, unreadable };
}

/** The states by id. A missing position is NaN. */
function readStates(automaton: Element, kind: GraphKind): Map<string, DocState> {
  const states = new Map<string, DocState>();
  const names = new Set<string>();
  children(automaton, 'state').forEach((element, i) => {
    const id = `s${element.getAttribute('id') ?? i.toString()}`;
    if (states.has(id)) {
      const place = `State ${(i + 1).toString()}`;
      throw new FileError(`${place} has the same id as something else in the file.`);
    }
    const wanted = element.getAttribute('name')?.trim() ?? '';
    const name = wanted === '' || names.has(wanted) ? freeStateName(names) : wanted;
    names.add(name);
    const position = (tag: 'x' | 'y'): number => parseFloat(textOf(child(element, tag)));
    const output = child(element, 'output');
    states.set(id, {
      id,
      name,
      x: position('x'),
      y: position('y'),
      initial:
        child(element, 'initial') !== undefined && ![...states.values()].some((s) => s.initial),
      accepting: child(element, 'final') !== undefined,
      ...(kind === 'moore' && output ? { output: textOf(output) } : {}),
    });
  });
  return states;
}

/** Makes sure that no two states overlap: scales the drawing up, or arranges it anew. */
function spread(doc: GraphDocument): GraphDocument {
  const isPlaced = doc.states.every((s) => Number.isFinite(s.x) && Number.isFinite(s.y));
  let closest = Infinity;
  doc.states.forEach((a, i) => {
    for (const b of doc.states.slice(i + 1)) {
      closest = Math.min(closest, Math.hypot(a.x - b.x, a.y - b.y));
    }
  });
  if (isPlaced && closest >= MIN_DISTANCE) return doc;
  // Two states nearly on one spot would blow the drawing up; then its shape says little anyway.
  if (!isPlaced || closest < MIN_DISTANCE / 5) {
    const states = doc.states.map((s) => ({ ...s, x: 0, y: 0 }));
    return arrange({ ...doc, states }, 'circular');
  }
  const scale = MIN_DISTANCE / closest;
  const scaled = (s: DocState): [string, Point] => [s.id, { x: s.x * scale, y: s.y * scale }];
  return moveItems(doc, new Map(doc.states.map(scaled)));
}

/** `text` shows what the file says if it is no valid label. */
function readLabel(
  element: Element,
  kind: GraphKind,
  tapes: number,
): { label: AnyLabel | undefined; text: string } {
  const one = (tag: string): string => textOf(child(element, tag));
  const perTape = (tag: string): string[] =>
    Array.from({ length: tapes }, (_, i) => {
      const all = children(element, tag);
      const own = all.find((e) => e.getAttribute('tape') === (i + 1).toString());
      return textOf(own ?? (tapes === 1 ? all[0] : undefined));
    });
  const read = perTape('read');
  const [parts, text] = ((): [string[], string] => {
    switch (kind) {
      case 'fa':
      case 'moore':
        return [read, read[0]];
      case 'mealy':
        return [[read[0], one('transout')], `${read[0]}/${one('transout')}`];
      case 'pda':
        return [[read[0], one('pop'), one('push')], `${read[0]}, ${one('pop')}; ${one('push')}`];
      case 'tm': {
        const right = [...perTape('write'), ...perTape('move')];
        return [[...read, ...right], `${read.join(', ')}; ${right.join(', ')}`];
      }
    }
  })();
  const result = parts.some((part) => SEPARATOR.test(part)) ? null : parseLabels(kind, text, tapes);
  return { label: result?.ok ? result.labels[0] : undefined, text };
}

// ── Writing ──────────────────────────────────────────────────────────────────

const escapeXml = (text: string): string =>
  text
    // Control characters are not allowed in XML, not even escaped.
    .replace(/[^\P{Cc}\t\n\r]/gu, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const tag = (name: string, content: string, attributes = ''): string =>
  content === ''
    ? `<${name}${attributes}/>`
    : `<${name}${attributes}>${escapeXml(content)}</${name}>`;

/** `lost` names what the format cannot hold, for a message to the user. */
export function serializeJff(doc: TcDocument): { xml: string; lost: string[] } {
  const lost: string[] = [];
  const lines =
    doc.kind === 'grammar'
      ? writeGrammar(doc, lost)
      : doc.kind === 'regex'
        ? writeExpression(doc, lost)
        : writeAutomaton(doc, lost);
  const xml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="no"?>',
    '<structure>',
    ...lines.map((line) => `\t${line}`),
    '</structure>',
    '',
  ].join('\n');
  return { xml, lost };
}

function writeGrammar(doc: TcDocument & { kind: 'grammar' }, lost: string[]): string[] {
  const rules = doc.rules.filter((rule) => rule.left.trim() !== '');
  const text = rules.map((rule) => `${rule.left} -> ${rule.right}`).join('\n');
  const { productions } = parseGrammar(text).grammar.getData();
  // JFLAP knows only symbols of one letter.
  if (productions.some((p) => [p.lhs, ...p.rhs].some((s) => Array.from(s).length > 1))) {
    lost.push('grammar symbols with several letters');
  }
  return [
    tag('type', 'grammar'),
    ...productions.map(({ lhs, rhs }) => {
      const separator = rhs.some((symbol) => Array.from(symbol).length > 1) ? ' ' : '';
      const right = rhs[0] === 'ε' ? '' : rhs.join(separator);
      return `<production>${tag('left', lhs)}${tag('right', right)}</production>`;
    }),
  ];
}

function writeExpression(doc: TcDocument & { kind: 'regex' }, lost: string[]): string[] {
  if (doc.tests.length > 0) lost.push('tests');
  const expression = doc.expression.replace(/\\(.)|[\s.|ελ]/gsu, (part, escaped?: string) => {
    if (escaped !== undefined) {
      if (/[+*()!\s]/.test(escaped)) lost.push('escaped operators');
      return escaped;
    }
    if (part === '|') return '+';
    return part === 'ε' || part === 'λ' ? '!' : '';
  });
  return [tag('type', 're'), tag('expression', expression)];
}

function writeAutomaton(doc: GraphDocument, lost: string[]): string[] {
  if (doc.notes.length > 0) lost.push('notes');
  if (doc.tests.length > 0) lost.push('tests');
  if (doc.kind === 'pda') {
    if (doc.acceptance !== 'finalState') lost.push('acceptance by empty stack');
    const symbols = doc.transitions.flatMap((t) => t.labels.flatMap((l) => [...l.pop, ...l.push]));
    if (symbols.some((s) => Array.from(s).length > 1)) {
      lost.push('stack symbols with several letters');
    }
  }

  // JFLAP wants whole numbers as ids.
  const ids = new Map(doc.states.map((state, i) => [state.id, i.toString()]));
  const states = doc.states.flatMap((state, i) => [
    `\t<state id="${i.toString()}" name="${escapeXml(state.name)}">`,
    `\t\t${tag('x', state.x.toString())}`,
    `\t\t${tag('y', state.y.toString())}`,
    ...(state.initial ? ['\t\t<initial/>'] : []),
    ...(state.accepting ? ['\t\t<final/>'] : []),
    ...(state.output === undefined ? [] : [`\t\t${tag('output', state.output)}`]),
    '\t</state>',
  ]);
  const transitions = doc.transitions.flatMap((t) =>
    (t.labels as AnyLabel[]).flatMap((label) => [
      '\t<transition>',
      `\t\t${tag('from', ids.get(t.from) ?? '')}`,
      `\t\t${tag('to', ids.get(t.to) ?? '')}`,
      ...writeLabel(label).map((line) => `\t\t${line}`),
      '\t</transition>',
    ]),
  );
  const type = doc.kind === 'tm' ? 'turing' : doc.kind;
  return [
    tag('type', type),
    ...(doc.kind === 'tm' && doc.tapes > 1 ? [tag('tapes', doc.tapes.toString())] : []),
    '<automaton>',
    ...states,
    ...transitions,
    '</automaton>',
  ];
}

function writeLabel(label: AnyLabel): string[] {
  if ('move' in label) {
    return label.read.flatMap((read, i) => {
      const tape = label.read.length > 1 ? ` tape="${(i + 1).toString()}"` : '';
      const cell = (symbol: string): string => (symbol === BLANK ? '' : symbol);
      return [
        tag('read', cell(read), tape),
        tag('write', cell(label.write[i]), tape),
        tag('move', label.move[i], tape),
      ];
    });
  }
  if ('pop' in label) {
    const stack = (symbols: string[]): string => (symbols.length > 0 ? formatStack(symbols) : '');
    return [tag('read', label.read), tag('pop', stack(label.pop)), tag('push', stack(label.push))];
  }
  return 'write' in label
    ? [tag('read', label.read), tag('transout', label.write)]
    : [tag('read', label.read)];
}
