import type { ReactElement } from 'react';

/** a^nb^(2n) with raised exponents: ^ raises one character, or what stands in brackets. */
export function Powers({ text }: { text: string }): ReactElement {
  return (
    <>
      {text.split(/(\^\([^)]*\)|\^.)/u).map((part, i) =>
        part.startsWith('^') ? (
          <sup key={i} className="text-[max(.7em,14px)] leading-none">
            {part.replace(/^\^\(?|\)$/g, '')}
          </sup>
        ) : (
          part
        ),
      )}
    </>
  );
}
