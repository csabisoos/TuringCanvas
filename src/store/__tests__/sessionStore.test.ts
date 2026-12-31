import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { machine } from '../../__tests__/helpers/machine';
import { addNote, moveItems, setAccepting } from '../../core/model/edit';
import type { GraphDocument } from '../../types/document';
import { closeDocument, edit, editGraph, openDocument } from '../documentStore';
import {
  continueRun,
  nextStep,
  playOn,
  previousStep,
  showResult,
  selectConfiguration,
  setPlaying,
  showStep,
  startEditing,
  startRun,
  stopRun,
  useSessionStore,
  type RunState,
} from '../sessionStore';

const run = (): RunState => {
  const { run: current } = useSessionStore.getState();
  if (!current) throw new Error('nothing runs');
  return current;
};
const open = (doc: GraphDocument): void => {
  openDocument(doc, null);
};
const endsInA = machine('fa', '>q0 *q1', ['q0 q0 a, b', 'q0 q1 a']);
const endless = machine('tm', '>q0 *q1', ['q0 q0 □; 1, R']);

describe('a run', () => {
  beforeEach(() => {
    localStorage.clear();
    open(endsInA);
  });
  afterEach(() => {
    stopRun();
    closeDocument();
  });

  it('starts at step 0 and computes only what is shown', () => {
    expect(startRun('ba')).toBeNull();
    expect(run()).toMatchObject({ shown: 0, selectedId: null });
    expect(run().simulation.steps()).toHaveLength(1);
    const { version } = run();
    nextStep();
    expect(run().shown).toBe(1);
    expect(run().simulation.steps()).toHaveLength(2);
    expect(run().version).not.toBe(version);
  });

  it('goes back and forth between the start and the result', () => {
    startRun('ba');
    previousStep();
    expect(run().shown).toBe(0);
    for (let i = 0; i < 5; i++) nextStep();
    expect(run().shown).toBe(2);
    expect(run().simulation.outcome()).toBe('accepted');
    previousStep();
    expect(run().shown).toBe(1);
    showStep(99);
    expect(run().shown).toBe(2);
    showStep(-1);
    expect(run().shown).toBe(0);
    showResult();
    expect(run().shown).toBe(2);
  });

  it('follows one branch back and forth', () => {
    const doc = machine('fa', '>q0 q1 *q2', ['q0 q0 a, b', 'q0 q1 a', 'q1 q2 b']);
    open(doc);
    const state = (): string => {
      const { simulation, shown, selectedId } = run();
      const { configurations } = simulation.steps()[shown];
      const chosen = configurations.find((c) => c.id === selectedId) ?? configurations[0];
      return doc.states.find((s) => s.id === chosen.stateId)?.name ?? '';
    };
    startRun('ab');
    showResult();
    expect(state()).toBe('q2');
    previousStep();
    expect(state()).toBe('q1');
    nextStep();
    expect(state()).toBe('q2');
    // Another branch, chosen by hand: q0 all the way.
    previousStep();
    selectConfiguration(run().simulation.steps()[1].configurations[0].id);
    expect(state()).toBe('q0');
    previousStep();
    nextStep();
    expect(state()).toBe('q1'); // From the start on, the accepting branch comes first again.
  });

  it('says why it cannot start and leaves nothing running', () => {
    startRun('a');
    open(machine('fa', 'q0', []));
    expect(startRun('a')).toBe('Mark one state as initial.');
    expect(useSessionStore.getState().run).toBeNull();
    closeDocument();
    expect(startRun('a')).toBe('Draw a state first.');
  });

  it('begins again with a new input', () => {
    startRun('ba');
    showResult();
    startRun('b');
    expect(run()).toMatchObject({ shown: 0 });
    expect(run().simulation.input).toBe('b');
  });

  it('ends when the machine changes, not when a note or a test does', () => {
    startRun('a');
    editGraph((doc) => addNote(doc, { x: 0, y: 0 }, 'note').doc);
    edit((doc) => ({ ...doc, name: 'renamed' }));
    expect(run().shown).toBe(0);
    const { id } = endsInA.states[0];
    editGraph((doc) => setAccepting(doc, id, true));
    expect(useSessionStore.getState().run).toBeNull();
    startRun('a');
    editGraph((doc) => moveItems(doc, new Map([[id, { x: 5, y: 5 }]])));
    expect(run().shown).toBe(0);
    const pda = machine('pda', '>q0', ['q0 q0 a, Z; ε']);
    open(pda);
    startRun('a');
    edit((doc) => (doc.kind === 'pda' ? { ...doc, acceptance: 'emptyStack' } : doc));
    expect(useSessionStore.getState().run).toBeNull();
  });

  it('goes on after the limit when asked', () => {
    open(endless);
    startRun('');
    showResult();
    expect(run()).toMatchObject({ shown: 1000 });
    expect(run().simulation.outcome()).toBe('limit');
    continueRun(10_000);
    expect(run().simulation.outcome()).toBe('limit');
    expect(run().shown).toBe(11_000);
  });

  it('plays step by step and pauses at the result', () => {
    startRun('a');
    setPlaying(true);
    playOn();
    expect(run()).toMatchObject({ shown: 1 });
    expect(useSessionStore.getState().playing).toBe(false);
    showStep(0);
    setPlaying(true);
    expect(useSessionStore.getState().playing).toBe(true);
    nextStep();
    expect(useSessionStore.getState().playing).toBe(false);
  });

  it('pauses at the step limit too', () => {
    open(endless);
    startRun('');
    showStep(999);
    setPlaying(true);
    playOn();
    expect(run().simulation.steps()[run().shown].outcome).toBe('limit');
    expect(useSessionStore.getState().playing).toBe(false);
  });

  it('closes open fields and keeps the input and the selection', () => {
    const [{ id }] = endsInA.states;
    useSessionStore.setState({ input: 'a', selection: new Set([id]) });
    startEditing(id, 'name');
    startRun('a');
    expect(useSessionStore.getState().editing).toBeNull();
    useSessionStore.setState({ presenting: true });
    stopRun();
    const { input, selection, presenting } = useSessionStore.getState();
    expect({ input, selection, presenting }).toEqual({
      input: 'a',
      selection: new Set([id]),
      presenting: false,
    });
  });

  it('does nothing without a run', () => {
    nextStep();
    previousStep();
    showResult();
    continueRun(5);
    expect(useSessionStore.getState().run).toBeNull();
  });
});
