import type { ReactElement } from 'react';
import { setTool, useSessionStore } from '../../store/sessionStore';
import { Button } from '../components/Button';

export function EmptyCanvas({ addState }: { addState: () => void }): ReactElement {
  return (
    <div className="pointer-events-none absolute inset-0 z-4 grid place-items-center p-6 text-center">
      <div className="max-w-[520px]">
        <h2 className="font-math text-2xl font-semibold">Draw your first state</h2>
        <p className="mt-2.5 text-[17px]">
          Double-click anywhere, or choose State and click. The first state becomes the initial one.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2.5 [&>*]:pointer-events-auto">
          <Button
            variant="primary"
            icon="state"
            onClick={() => {
              setTool('select');
              addState();
            }}
          >
            Add a state
          </Button>
          <Button
            variant="outline"
            className="bg-paper"
            onClick={() => {
              useSessionStore.setState({ dialog: 'examples' });
            }}
          >
            Open an example
          </Button>
        </div>
      </div>
    </div>
  );
}
