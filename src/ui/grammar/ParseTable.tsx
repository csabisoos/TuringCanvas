import { useEffect, useRef, type ReactElement } from 'react';
import type { ParseTable as Table } from '../../core/grammar/parseSteps';

/** More rows than these are not drawn at once. */
const MAX_ROWS = 100;
const HEAD_HEIGHT = 42;

export function ParseTable({
  table: { corner, columns, rows },
  cell,
  filled,
}: {
  table: Table;
  /** Names of the row and the column that are used now. */
  cell: [row: string, column: string] | null;
  /** The rows after these are still empty. */
  filled: number;
}): ReactElement {
  const used = useRef<HTMLTableCellElement>(null);
  const [rowName, columnName] = cell ?? [];
  useEffect(() => {
    const cell = used.current;
    if (!cell) return;
    // The names of rows and columns stay in place and would cover it.
    const [name] = cell.parentElement?.children ?? [];
    cell.style.scrollMargin = `${HEAD_HEIGHT.toString()}px 0 0 ${name.clientWidth.toString()}px`;
    cell.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [rowName, columnName]);
  const at = rows.findIndex((r) => r.name === rowName);
  const start = Math.max(0, Math.min(at - MAX_ROWS / 2, rows.length - MAX_ROWS));
  return (
    <>
      <div
        tabIndex={0}
        role="group"
        aria-label="Parse table, scrolls"
        className="max-h-[52vh] w-fit max-w-full overflow-auto"
      >
        <table
          aria-label="Parse table"
          className="border-separate border-spacing-0 font-math text-xl"
        >
          <thead>
            <tr>
              <th
                scope="col"
                className="sticky top-0 left-0 z-20 border-b-[1.5px] border-ink bg-paper px-3 text-right font-ui text-sm font-normal text-soft"
              >
                {corner}
              </th>
              {columns.map((column, i) => (
                <th
                  key={i}
                  scope="col"
                  className="sticky top-0 z-10 h-10 border-b-[1.5px] border-ink bg-paper px-3 font-normal"
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(start, start + MAX_ROWS).map(({ name, cells, conflicts }, r) => (
              <tr key={name}>
                <th
                  scope="row"
                  className="sticky left-0 z-10 border-r-[1.5px] border-ink bg-paper px-3 text-right font-normal"
                >
                  {name}
                </th>
                {cells.map((text, i) => {
                  const isUsed = name === rowName && columns[i] === columnName;
                  const isConflict = conflicts.includes(i);
                  return (
                    <td
                      key={i}
                      ref={isUsed ? used : undefined}
                      aria-current={isUsed || undefined}
                      title={isConflict ? 'Conflict' : undefined}
                      className={`h-10 px-3 text-center whitespace-nowrap ${isConflict ? 'bg-warn-wash font-semibold text-warn' : ''} ${isUsed ? 'font-semibold outline-2 -outline-offset-2 outline-spot' : ''} ${isUsed && !isConflict ? 'text-spot' : ''}`}
                    >
                      {start + r < filled ? text : ''}
                      {isConflict && <span className="sr-only"> (conflict)</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > MAX_ROWS && (
        <p className="mt-1 text-sm text-soft">
          Showing {MAX_ROWS} of {rows.length.toLocaleString('en-US')} rows
        </p>
      )}
    </>
  );
}
