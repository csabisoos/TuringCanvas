import { Component, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** A new value shows the children again, for example the name of the open view. */
  resetKey: string;
}

interface State {
  error: Error | null;
  resetKey: string;
}

/** Keeps the rest of the app usable when one view throws while rendering. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, resetKey: this.props.resetKey };

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey === state.resetKey ? null : { error: null, resetKey: props.resetKey };
  }

  render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div role="alert" className="m-auto flex max-w-md flex-col items-start gap-4 p-6">
        <p>This view stopped working. Your other views still work.</p>
        <p className="font-mono text-sm">{error.message}</p>
        <button
          type="button"
          className="rounded border px-4 py-2"
          onClick={() => {
            this.setState({ error: null });
          }}
        >
          Try again
        </button>
      </div>
    );
  }
}
