import { useMemo, useState, type ReactElement } from 'react';
import { grammarOf, notContextFree } from '../../core/grammar/fromDocument';
import { useDocumentStore } from '../../store/documentStore';
import type { GrammarDocument } from '../../types/document';
import { Tabs } from '../components/Tabs';
import { Margin, MarginButton } from '../editor/Margin';
import { ConvertTab } from './ConvertTab';
import { GrammarMargin } from './GrammarMargin';
import { METHODS, ParseControls, ParseMargin, ParseTab } from './ParseTab';
import { RulesTab } from './RulesTab';
import { SimplifyTab } from './SimplifyTab';
import { useParse } from './useParse';

const TABS = [
  { id: 'rules', label: 'Rules' },
  { id: 'simplify', label: 'Simplify' },
  { id: 'parse', label: 'Parse' },
  { id: 'convert', label: 'Convert' },
];

export function GrammarScreen(): ReactElement | null {
  const doc = useDocumentStore((s) => (s.doc?.kind === 'grammar' ? s.doc : null));
  return doc && <Screen key={doc.id} doc={doc} />;
}

function Screen({ doc }: { doc: GrammarDocument }): ReactElement {
  const [tab, setTab] = useState('rules');
  const { grammar, errors } = useMemo(() => grammarOf(doc), [doc]);
  /** Why there is nothing to simplify or parse. */
  const problem = grammar
    ? notContextFree(grammar)
    : errors.length > 0
      ? 'Correct the marked rule first. It is in the tab Rules.'
      : 'Write a rule first.';
  const isParsing = tab === 'parse' && problem === null;
  const session = useParse(isParsing ? grammar : null);
  const { parse } = session;

  return (
    <div className="relative flex min-h-0 flex-1">
      <Margin label={parse ? `${METHODS[session.method]} parse` : 'Grammar'}>
        {parse ? (
          <ParseMargin session={session} parse={parse} />
        ) : (
          <GrammarMargin grammar={grammar} hasErrors={errors.length > 0} />
        )}
      </Margin>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex-none">
          <Tabs label="Grammar" tabs={TABS} selected={tab} onSelect={setTab} />
        </div>
        <div
          role="tabpanel"
          aria-label={TABS.find((t) => t.id === tab)?.label}
          className="min-h-0 flex-1 overflow-y-auto px-10 pt-7 pb-6 max-[700px]:px-4"
        >
          {tab === 'rules' ? (
            <RulesTab doc={doc} errors={errors} />
          ) : tab === 'convert' ? (
            <ConvertTab />
          ) : problem !== null || !grammar ? (
            <p className="max-w-[65ch]">{problem}</p>
          ) : tab === 'simplify' ? (
            <SimplifyTab grammar={grammar} name={doc.name} />
          ) : (
            <ParseTab session={session} />
          )}
          {!parse && (
            <div className="mt-7 min-[1100px]:hidden">
              <MarginButton>Definition</MarginButton>
            </div>
          )}
        </div>
        {parse && <ParseControls session={session} parse={parse} />}
      </div>
    </div>
  );
}
