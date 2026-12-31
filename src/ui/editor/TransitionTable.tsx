import { useState, type ReactElement } from 'react';
import { select, useSessionStore } from '../../store/sessionStore';
import type { GraphDocument } from '../../types/document';
import { nameOfState } from '../canvas/names';
import { Button } from '../components/Button';
import { StateName, WithNames } from '../components/MathText';
import { transitionList, transitionTable } from './definition';

const ROWS = 8;
const MARKED = 'bg-paper font-bold text-spot outline-2 -outline-offset-1 outline-spot';

/** δ as a table, or as a list of moves. Every entry selects its transition in the drawing. */
export function TransitionTable({
  doc,
  names,
}: {
  doc: GraphDocument;
  names: ReadonlySet<string>;
}): ReactElement | null {
  const selection = useSessionStore((s) => s.selection);
  const [showsAll, setShowsAll] = useState(false);
  if (doc.transitions.length === 0 && doc.kind !== 'moore') return null;
  const isMarked = (ids: string[]): boolean => ids.some((id) => selection.has(id));
  const table = transitionTable(doc);
  const moves = doc.kind === 'pda' || doc.kind === 'tm' ? transitionList(doc) : [];
  const count = table ? table.rows.length : moves.length;
  const shown = showsAll ? count : ROWS;
  return (
    <div className="mt-3.5 font-math text-xl">
      {table ? (
        <div className="-mx-1 overflow-x-auto px-1 pb-1">
          <table className="border-collapse" aria-label="Transition function δ">
            <thead>
              <tr>
                <th scope="col" className="border-b-[1.5px] border-ink px-3 py-1 font-normal">
                  <i>δ</i>
                </th>
                {table.columns.map((column) => (
                  <th
                    key={column}
                    scope="col"
                    className="border-b-[1.5px] border-ink px-2 py-1 font-normal"
                  >
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.slice(0, shown).map((row) => (
                <tr key={row.stateId}>
                  <th
                    scope="row"
                    title={nameOfState(doc, row.stateId)}
                    className="max-w-40 truncate border-r-[1.5px] border-ink py-1 pr-3 text-right font-normal"
                  >
                    {row.initial && <span title="initial">→ </span>}
                    {row.accepting && <span title="accepting">* </span>}
                    <StateName name={nameOfState(doc, row.stateId)} />
                  </th>
                  {row.cells.map(({ text, transitionIds }, i) => (
                    <td key={table.columns[i]} className="p-0 text-center whitespace-nowrap">
                      {transitionIds.length > 0 ? (
                        <button
                          type="button"
                          aria-pressed={isMarked(transitionIds)}
                          onClick={() => {
                            select(transitionIds);
                          }}
                          className={`min-h-9.5 w-full min-w-14 cursor-pointer px-3 hover:bg-wash pointer-coarse:min-h-11 ${isMarked(transitionIds) ? MARKED : ''}`}
                        >
                          <WithNames text={text} names={names} />
                        </button>
                      ) : (
                        text
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <ul aria-label="Transition function δ">
          {moves.slice(0, shown).map(({ text, transitionId }, i) => (
            <li key={i}>
              <button
                type="button"
                aria-pressed={isMarked([transitionId])}
                onClick={() => {
                  select([transitionId]);
                }}
                className={`-mx-2 min-h-9.5 max-w-[calc(100%+16px)] cursor-pointer px-2 text-left wrap-anywhere hover:bg-wash pointer-coarse:min-h-11 ${isMarked([transitionId]) ? MARKED : ''}`}
              >
                <WithNames text={text} names={names} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {count > ROWS && (
        <Button
          variant="outline"
          className="mt-3"
          onClick={() => {
            setShowsAll(!showsAll);
          }}
        >
          {showsAll ? `Show ${ROWS.toString()} rows` : `Show all ${count.toString()} rows`}
        </Button>
      )}
    </div>
  );
}
