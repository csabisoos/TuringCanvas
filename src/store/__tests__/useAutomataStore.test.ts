import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { machine } from '../../__tests__/helpers/machine';
import { openGraph } from '../../__tests__/helpers/openGraph';
import { addNote, connect, createDocument, setOutput } from '../../core/model/edit';
import type { GraphDocument, MooreDocument } from '../../types/document';
import type { AutomataNode } from '../../types/ui';
import { discardEdits, editGraph, openDocument, undo, useDocumentStore } from '../documentStore';
import { useAutomataStore } from '../useAutomataStore';

const app = (): ReturnType<typeof useAutomataStore.getState> => useAutomataStore.getState();
const doc = (): GraphDocument => useDocumentStore.getState().doc as GraphDocument;
const node = (id: string, label = id): AutomataNode => ({
  id,
  label,
  position: { x: 0, y: 0 },
  isInitial: id === 'q0',
  isAccepting: false,
});

describe('the store of the interface', () => {
  beforeEach(() => {
    localStorage.clear();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    discardEdits();
  });

  it('does not replace a drawing that cannot be saved with a converted one', () => {
    openGraph('mealy', [node('q0')]);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    editGraph((d) => addNote(d, { x: 0, y: 0 }, 'mine').doc);
    const mine = doc();
    expect(app().openConverted('moore', [node('q0')], [])).toMatch(/not saved/);
    app().openEditor('fa');
    expect(doc()).toBe(mine);
    discardEdits();
    expect(app().openConverted('moore', [node('q0')], [])).toBeNull();
    expect(doc().kind).toBe('moore');
  });

  it('refuses a converted machine whose symbols do not fit into labels', () => {
    openGraph('fa', [node('q0')]);
    const before = doc();
    const edge = { id: 'e', source: 'q0', target: 'q0', symbols: ['a', ','] };
    expect(app().openConverted('fa', [node('q0')], [edge])).toMatch(/cannot be symbols/);
    expect(doc()).toBe(before);
  });

  it('completes and converts finite automata only', () => {
    let tm = createDocument('tm', { tapes: 2 }) as GraphDocument;
    tm = { ...tm, states: [{ id: 'q0', name: 'q0', x: 0, y: 0, initial: true, accepting: false }] };
    const label = { read: ['a', '□'], write: ['a', 'a'], move: ['R', 'R'] };
    tm = connect(tm, 'q0', 'q0', [label as never]).doc;
    openDocument(tm, null);
    app().completeDFAWithTrap();
    app().applyConvertedDFA([node('q0')], []);
    expect(doc()).toEqual(tm);
  });

  it('keeps a Moore state whose name has a slash when its text is confirmed', () => {
    openGraph('moore', [{ ...node('q0', 'a/b'), mooreOutput: '1' }, node('q1', 'c/d')]);
    const before = doc();
    expect(app().setStateText('q0', 'a/b / 1')).toBeNull();
    expect(app().setStateText('q1', 'c/d')).toBeNull();
    expect(doc()).toBe(before);
    editGraph((d) => setOutput(d as MooreDocument, 'q0', '') as typeof d);
    expect(app().setStateText('q0', 'a/b / ε')).toBeNull();
    expect(app().setStateText('q0', 'a/b / 2')).toBeNull();
    expect(doc().states[0]).toMatchObject({ name: 'a/b', output: '2' });
  });

  it('forgets the results of the tests when the machine changes', () => {
    openGraph('fa', [node('q0')]);
    app().addTestCase('', 'reject');
    app().runAllTestCases();
    expect(app().testCases[0]).toMatchObject({ actual: 'reject', passed: true });
    app().addAnnotation({ x: 0, y: 0 }, 'a note changes nothing');
    expect(app().testCases[0].passed).toBe(true);
    app().markAccepting('q0');
    expect(app().testCases[0]).toMatchObject({ input: '', expected: 'reject' });
    expect(app().testCases[0].actual).toBeUndefined();
    expect(app().testCases[0].passed).toBeUndefined();
  });

  it('joins the typing in a note to one step for undo', () => {
    openGraph('fa', [node('q0')]);
    app().addAnnotation({ x: 0, y: 0 });
    const { id } = doc().notes[0];
    app().updateAnnotation(id, 'l', 'typing 1');
    app().updateAnnotation(id, 'lo', 'typing 1');
    app().updateAnnotation(id, 'lon', 'typing 2');
    undo();
    expect(doc().notes[0].text).toBe('lo');
    undo();
    expect(doc().notes[0].text).toBe('');
  });

  describe('shows the verdict of the engine', () => {
    const open = (...args: Parameters<typeof machine>): void => {
      openDocument(machine(...args), null);
    };
    const verdicts = (input: string): unknown[] => {
      app().startSimulation(input);
      app().jumpToStep(app().simulationSteps.length - 1);
      app().runFastSimulation(input);
      app().clearTestCases();
      app().addTestCase(input);
      app().runAllTestCases();
      return [
        app().simulationOutcome,
        app().fastRunResult?.outcome,
        app().testCases[0].actual?.replace(/^(accept|reject)$/, '$1ed'),
      ];
    };

    it('in single, fast and batch runs of every kind', () => {
      open('pda', '>q0 *q1', ['q0 q1 a, Z; Z']);
      expect(verdicts('aab')).toEqual(['rejected', 'rejected', 'rejected']);
      expect(app().simulationAccepted).toBe(false);
      expect(verdicts('a')).toEqual(['accepted', 'accepted', 'accepted']);
      expect(app().simulationAccepted).toBe(true);
      app().jumpToStep(0);
      expect(app().simulationAccepted).toBeNull();

      open('tm', '>q0', ['q0 q0 □; 1, R']);
      expect(verdicts('')).toEqual(['limit', 'limit', 'limit']);
      expect(app().simulationAccepted).toBeNull();
      app().continueSimulation();
      expect(app().simulationSteps).toHaveLength(11_001);
      expect(app().currentStepIndex).toBe(11_000);

      open('tm', '>q0 *q1', ['q0 q0 a, □; a, a, R, R', 'q0 q1 □, □; □, □, S, S'], 2);
      expect(verdicts('aa')).toEqual(['accepted', 'accepted', 'accepted']);
      open('mealy', '>q0 q1', ['q0 q1 a/x', 'q1 q0 a/y']);
      expect(verdicts('aaa')).toEqual(['accepted', 'accepted', 'accepted']);
      expect(app().fastRunResult?.output).toBe('xyx');
      expect(verdicts('ab')).toEqual(['rejected', 'rejected', 'rejected']);
      expect(app().fastRunResult?.reason).toMatch(/^q1 has no transition for b\./);
    });

    it('and the active states of each step', () => {
      open('fa', '>q0 *q1', ['q0 q0 a, b', 'q0 q1 a']);
      app().startSimulation('aa');
      expect(app().currentStepIndex).toBe(0);
      expect(app().simulationSteps).toHaveLength(3);
      expect(app().activeNodeIds.size).toBe(1);
      app().stepForward();
      expect(app().activeNodeIds.size).toBe(2);
      app().stepBack();
      expect(app().activeNodeIds.size).toBe(1);
      app().resetSimulation();
      expect(app().activeNodeIds.size).toBe(0);
      expect(app().currentStepIndex).toBe(-1);
    });

    it('with one branch of names and letters in the fast run', () => {
      open('tm', '>q0 *q1', ['q0 q0 a; b, R', 'q0 q1 □; □, S']);
      app().runFastSimulation('a');
      expect(app().fastRunResult).toMatchObject({ tape: 'b', totalSteps: 2 });
      expect(app().fastRunResult?.trace).toEqual([
        { stepIndex: 0, symbolConsumed: null, state: 'q0' },
        { stepIndex: 1, symbolConsumed: 'a', state: 'q0' },
        { stepIndex: 2, symbolConsumed: '□', state: 'q1' },
      ]);
      open('fa', '>q0 q1 *q2', ['q0 q1 ε', 'q1 q2 ab']);
      app().runFastSimulation('ab');
      expect(app().fastRunResult?.trace.map((t) => t.symbolConsumed)).toEqual([null, 'ε', 'ab']);
    });

    it('or why a machine cannot run', () => {
      open('fa', 'q0', []);
      app().startSimulation('a');
      expect(app()).toMatchObject({
        simulationError: 'Mark one state as initial.',
        currentStepIndex: -1,
      });
      app().runFastSimulation('a');
      expect(app().fastRunResult).toBeNull();
      app().addTestCase('a');
      app().runAllTestCases();
      expect(app().testCases[0]).toMatchObject({
        actual: 'error',
        passed: false,
        errorMessage: 'Mark one state as initial.',
      });
    });

    it('and compares it with what was expected', () => {
      open('fa', '>q0 *q1', ['q0 q1 a']);
      app().clearTestCases();
      app().addTestCase('a', 'accept');
      app().addTestCase('b', 'accept');
      app().runAllTestCases();
      expect(app().testCases.map((t) => t.passed)).toEqual([true, false]);
      // Another input needs another run.
      app().updateTestCase(app().testCases[0].id, { input: 'aa' });
      expect(app().testCases[0].actual).toBeUndefined();
    });
  });
});
