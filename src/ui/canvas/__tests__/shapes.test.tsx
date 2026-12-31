import { render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { machine } from '../../../__tests__/helpers/machine';
import { EXAMPLES } from '../../../examples';
import type { GraphDocument } from '../../../types/document';
import { StateShape } from '../StateShape';
import { StaticGraph } from '../StaticGraph';

const graphs = EXAMPLES.map((e) => e.create()).filter(
  (doc): doc is GraphDocument => 'transitions' in doc,
);
const svg = (shape: ReactElement): SVGSVGElement | null =>
  render(<svg>{shape}</svg>).container.querySelector('svg');

describe('StateShape', () => {
  const doc = machine('moore', '>*q12/x', []);
  const [state] = doc.states;

  it('keeps the double circle while it is active', () => {
    expect(
      svg(<StateShape state={state} kind="fa" mark="active" />)?.querySelectorAll('circle'),
    ).toHaveLength(2);
  });

  it('has a dashed ring only when it is selected', () => {
    expect(
      svg(<StateShape state={state} kind="fa" selected />)?.querySelector('[stroke-dasharray]'),
    ).not.toBeNull();
    expect(
      svg(<StateShape state={state} kind="fa" mark="active" />)?.querySelector(
        '[stroke-dasharray]',
      ),
    ).toBeNull();
  });

  it('shows the output of a Moore state, and that one is missing', () => {
    expect(svg(<StateShape state={state} kind="moore" />)).toHaveTextContent('q12x');
    expect(svg(<StateShape state={{ ...state, output: '' }} kind="moore" />)).toHaveTextContent(
      'q12ε',
    );
    expect(
      svg(<StateShape state={{ ...state, output: undefined }} kind="moore" />),
    ).toHaveTextContent('q12?');
  });
});

describe('StaticGraph', () => {
  it.each(graphs.map((doc) => [doc.name, doc] as const))('draws %s', (_name, doc) => {
    render(<StaticGraph doc={doc} label="The machine" />);
    const image = screen.getByRole('img', { name: 'The machine' });
    expect(image.querySelectorAll('[data-transition]')).toHaveLength(doc.transitions.length);
    expect(image.querySelectorAll('[data-state]')).toHaveLength(doc.states.length);
    expect(image.innerHTML).not.toContain('NaN');
  });
});
