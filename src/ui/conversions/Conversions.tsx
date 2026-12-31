import { useMemo, type ReactElement } from 'react';
import { completeDfa } from '../../core/conversions/complete';
import { grammarToPda } from '../../core/conversions/grammarToPda';
import { minimise } from '../../core/conversions/minimise';
import { pdaToGrammar } from '../../core/conversions/pdaToGrammar';
import { faToRegularGrammar, regularGrammarToFa } from '../../core/conversions/regularGrammar';
import type { Conversion } from '../../core/conversions/steps';
import { nfaToDfa } from '../../core/conversions/toDfa';
import { automatonToRegex } from '../../core/conversions/toRegex';
import { mealyToMoore, mooreToMealy } from '../../core/conversions/transducers';
import { regexToNfa } from '../../core/regex/toNfa';
import { useDocumentStore } from '../../store/documentStore';
import { useSessionStore, type ConversionName } from '../../store/sessionStore';
import type { TcDocument } from '../../types/document';
import { CompareDialog } from './CompareDialog';
import { ConversionDialog } from './ConversionDialog';

const TITLES: Record<ConversionName, string> = {
  toNfa: 'Convert to an ε-NFA',
  toDfa: 'Convert NFA to DFA',
  minimise: 'Minimise the DFA',
  complete: 'Complete with a trap state',
  toRegex: 'Convert to a regular expression',
  toMoore: 'Convert to a Moore machine',
  toMealy: 'Convert to a Mealy machine',
  toGrammar: 'Convert to a grammar',
  toFa: 'Convert to a finite automaton',
  toPda: 'Convert to a pushdown automaton',
};

function convert(name: ConversionName, doc: TcDocument): Conversion | null {
  switch (doc.kind) {
    case 'fa':
      if (name === 'toDfa') return nfaToDfa(doc);
      if (name === 'minimise') return minimise(doc);
      if (name === 'complete') return completeDfa(doc);
      if (name === 'toGrammar') return faToRegularGrammar(doc);
      return name === 'toRegex' ? automatonToRegex(doc) : null;
    case 'regex':
      return name === 'toNfa' ? regexToNfa(doc) : null;
    case 'pda':
      return name === 'toGrammar' ? pdaToGrammar(doc) : null;
    case 'mealy':
      return name === 'toMoore' ? mealyToMoore(doc) : null;
    case 'moore':
      return name === 'toMealy' ? mooreToMealy(doc) : null;
    case 'grammar':
      if (name === 'toFa') return regularGrammarToFa(doc);
      return name === 'toPda' ? grammarToPda(doc) : null;
    default:
      return null;
  }
}

const close = (): void => {
  useSessionStore.setState({ dialog: null });
};

/** The window that the Convert and Check menus open for the file on screen. */
export function Conversions(): ReactElement | null {
  const doc = useDocumentStore((s) => s.doc);
  const dialog = useSessionStore((s) => s.dialog);
  const name = dialog === null || !(dialog in TITLES) ? null : (dialog as ConversionName);
  const conversion = useMemo(() => (name && doc ? convert(name, doc) : null), [name, doc]);
  if (dialog === 'compare' && (doc?.kind === 'fa' || doc?.kind === 'regex')) {
    return <CompareDialog doc={doc} onClose={close} />;
  }
  if (!name || !conversion) return null;
  return (
    <ConversionDialog key={name} title={TITLES[name]} conversion={conversion} onClose={close} />
  );
}
