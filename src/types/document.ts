import type { AcceptanceCriteria } from './pda';

export interface Point {
  x: number;
  y: number;
}

export type GraphKind = 'fa' | 'pda' | 'tm' | 'mealy' | 'moore';
export type DocumentKind = GraphKind | 'grammar' | 'regex';
export type Move = 'L' | 'R' | 'S';

export interface DocState {
  id: string;
  name: string;
  x: number;
  y: number;
  initial: boolean;
  accepting: boolean;
  /** Moore only. Missing: not set yet. '': ε. */
  output?: string;
}

/** '' is ε. */
export interface FaLabel {
  read: string;
}

/** An empty array is ε; index 0 is the top of the stack. */
export interface PdaLabel {
  read: string;
  pop: string[];
  push: string[];
}

/** One entry per tape; a blank is '□'. */
export interface TmLabel {
  read: string[];
  write: string[];
  move: Move[];
}

/** An empty write is ε. */
export interface MealyLabel {
  read: string;
  write: string;
}

/** One letter, never ε. */
export interface MooreLabel {
  read: string;
}

export interface LabelByKind {
  fa: FaLabel;
  pda: PdaLabel;
  tm: TmLabel;
  mealy: MealyLabel;
  moore: MooreLabel;
}
export type AnyLabel = LabelByKind[GraphKind];

export interface DocTransition<L = AnyLabel> {
  id: string;
  from: string;
  to: string;
  labels: L[];
}

export interface DocNote {
  id: string;
  x: number;
  y: number;
  text: string;
}

export interface DocTest {
  id: string;
  input: string;
  expected: 'accept' | 'reject' | null;
}

interface DocBase {
  id: string;
  name: string;
}

interface GraphBase<K extends GraphKind> extends DocBase {
  kind: K;
  states: DocState[];
  transitions: DocTransition<LabelByKind[K]>[];
  notes: DocNote[];
  tests: DocTest[];
}

export type FaDocument = GraphBase<'fa'>;
export interface PdaDocument extends GraphBase<'pda'> {
  acceptance: AcceptanceCriteria;
}
export interface TmDocument extends GraphBase<'tm'> {
  /** 1 to 5. */
  tapes: number;
}
export type MealyDocument = GraphBase<'mealy'>;
export type MooreDocument = GraphBase<'moore'>;
export type GraphDocument = FaDocument | PdaDocument | TmDocument | MealyDocument | MooreDocument;

export interface GrammarRule {
  id: string;
  left: string;
  /** Text; alternatives are separated by |. */
  right: string;
}

/** The start symbol is the left side of the first rule. */
export interface GrammarDocument extends DocBase {
  kind: 'grammar';
  rules: GrammarRule[];
}

export interface RegexDocument extends DocBase {
  kind: 'regex';
  expression: string;
  tests: DocTest[];
}

export type TcDocument = GraphDocument | GrammarDocument | RegexDocument;
