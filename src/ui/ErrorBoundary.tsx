import { Component, type ReactNode } from 'react';
import { Button } from './components/Button';

interface Props {
  children: ReactNode;
  /** Around the message, for example a window. */
  frame?: (message: ReactNode) => ReactNode;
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
    // The browsers word it differently. Only a new page asks for the file again.
    const isLost = /module script failed|dynamically imported module|preload CSS/i.test(
      error.message,
    );
    const message = (
      <div role="alert" className="m-auto flex max-w-md flex-col items-start gap-4 p-6">
        <p>
          {isLost
            ? 'This screen could not be loaded. Check your connection.'
            : 'This view stopped working. Your other views still work.'}
        </p>
        <p className="font-mono text-sm">{error.message}</p>
        <Button
          variant="outline"
          onClick={() => {
            if (isLost) window.location.reload();
            else this.setState({ error: null });
          }}
        >
          {isLost ? 'Load again' : 'Try again'}
        </Button>
      </div>
    );
    return this.props.frame ? this.props.frame(message) : message;
  }
}
