import type { ReactElement } from 'react';

/** q12 as an italic q with the subscript 12; any other name as it is. */
export function StateName({ name }: { name: string }): ReactElement {
  const parts = /^([a-z]+)(\d+)$/i.exec(name);
  return (
    <span className="font-math">
      {parts ? (
        <>
          <i>{parts[1]}</i>
          <sub className="text-[.72em] leading-none">{parts[2]}</sub>
        </>
      ) : (
        name
      )}
    </span>
  );
}

/** A sentence or a set in which every word that names a state is set like one. */
export function WithNames({
  text,
  names,
}: {
  text: string;
  names: ReadonlySet<string>;
}): ReactElement {
  return (
    <>
      {text
        .split(/([^\s(){},]+)/)
        .map((word, i) => (names.has(word) ? <StateName key={i} name={word} /> : word))}
    </>
  );
}
