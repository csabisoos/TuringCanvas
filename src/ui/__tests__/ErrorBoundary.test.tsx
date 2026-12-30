import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ErrorBoundary } from '../ErrorBoundary';

function Broken(): ReactElement {
  throw new Error('no provider');
}

describe('ErrorBoundary', () => {
  beforeEach(() => {
    // React logs caught render errors; the log is expected here.
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows what happened when a view throws', () => {
    render(
      <ErrorBoundary resetKey="a">
        <Broken />
      </ErrorBoundary>,
    );
    expect(
      screen.getByText('This view stopped working. Your other views still work.'),
    ).toBeInTheDocument();
    expect(screen.getByText('no provider')).toBeInTheDocument();
  });

  it('renders the new view when resetKey changes', () => {
    const { rerender } = render(
      <ErrorBoundary resetKey="a">
        <Broken />
      </ErrorBoundary>,
    );
    rerender(
      <ErrorBoundary resetKey="b">
        <p>Settings</p>
      </ErrorBoundary>,
    );
    expect(screen.getByText('Settings')).toBeInTheDocument();
  });

  it('tries the same view again on request', async () => {
    let broken = true;
    function Flaky(): ReactElement {
      if (broken) throw new Error('first time');
      return <p>Works now</p>;
    }
    render(
      <ErrorBoundary resetKey="a">
        <Flaky />
      </ErrorBoundary>,
    );
    broken = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('Works now')).toBeInTheDocument();
  });
});
