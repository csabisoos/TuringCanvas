import type { ReactElement } from 'react';
import type { Configuration } from '../../core/sim/types';
import type { GraphDocument } from '../../types/document';
import { StateName } from '../components/MathText';
import { configurationLines, shorten } from './configurationText';

/** Long inputs, stacks and tapes are cut in the middle; the whole text belongs into a label. */
export function ConfigurationView({
  doc,
  configuration,
  input,
}: {
  doc: GraphDocument;
  configuration: Configuration;
  input: string;
}): ReactElement {
  return (
    <span className="min-w-0 whitespace-nowrap">
      {configurationLines(doc, configuration, input).map(({ before, state, after }, i) => (
        <span key={i} className="block truncate leading-7">
          {shorten(before, 12)}
          <StateName name={shorten(state, 14)} />
          {shorten(after, before.length > 1 ? 12 : 24)}
        </span>
      ))}
    </span>
  );
}
