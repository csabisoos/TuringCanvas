import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { machine } from '../../__tests__/helpers/machine';
import { addNote, moveItems, setAccepting } from '../../core/model/edit';
import type { GraphDocument } from '../../types/document';
import { closeDocument, edit, editGraph, openDocument } from '../documentStore';
import {
  continueRun,
  nextStep,
  previousStep,
  showResult,
  showStep,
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
    expect(useSessionStore.getState().run).toBeNull();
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

  it('does nothing without a run', () => {
    nextStep();
    previousStep();
    showResult();
    continueRun(5);
    expect(useSessionStore.getState().run).toBeNull();
  });
});
