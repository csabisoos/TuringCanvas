import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { parserFor, type Method, type Parse } from '../../core/grammar/parseSteps';
import type { GrammarData } from '../../types/grammar';
import { usePlayback } from '../run/usePlayback';

export const METHODS: Record<Method, string> = { ll1: 'LL(1)', slr1: 'SLR(1)', cyk: 'CYK' };

export interface ParseSession {
  method: Method;
  setMethod: (method: Method) => void;
  input: string;
  setInput: (input: string) => void;
  parse: Parse | null;
  /** The parse still belongs to what was typed before. */
  isLate: boolean;
  /** Index of the step on screen. */
  shown: number;
  show: (index: number) => void;
  isPlaying: boolean;
  setPlaying: (isPlaying: boolean) => void;
}

/** Method and input stay while another tab is open. `grammar` is null there. */
export function useParse(grammar: GrammarData | null): ParseSession {
  const [method, setMethod] = useState<Method>('ll1');
  const [input, setInput] = useState('');
  // Typing goes first; a large table can wait.
  const settled = useDeferredValue(input);
  const parser = useMemo(() => grammar && parserFor(grammar, method), [grammar, method]);
  const parse = useMemo(() => parser?.(settled) ?? null, [parser, settled]);
  const [place, setPlace] = useState<{ parse: Parse | null; shown: number; isPlaying: boolean }>({
    parse: null,
    shown: 0,
    isPlaying: false,
  });
  // Another parse begins at its start.
  const isSame = place.parse === parse;
  const last = Math.max(0, (parse?.steps.length ?? 0) - 1);
  const shown = isSame ? place.shown : 0;
  const isPlaying = isSame && place.isPlaying;

  const show = useCallback(
    (index: number) => {
      setPlace({ parse, shown: Math.max(0, Math.min(index, last)), isPlaying: false });
    },
    [parse, last],
  );
  const setPlaying = useCallback(
    (next: boolean) => {
      setPlace({ parse, shown, isPlaying: next });
    },
    [parse, shown],
  );
  const playOn = useCallback(() => {
    setPlace({ parse, shown: Math.min(shown + 1, last), isPlaying: shown + 1 < last });
  }, [parse, shown, last]);
  const pause = useCallback(() => {
    setPlaying(false);
  }, [setPlaying]);
  usePlayback(isPlaying, shown, playOn, pause);

  const isLate = settled !== input;
  return { method, setMethod, input, setInput, parse, isLate, shown, show, isPlaying, setPlaying };
}
