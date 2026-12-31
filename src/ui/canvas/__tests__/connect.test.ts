import { describe, expect, it } from 'vitest';
import { connectStep, type ConnectEvent } from '../connect';

const at = { x: 1, y: 2 };
const down = (stateId: string | null): ConnectEvent => ({ type: 'down', stateId, at });
const move = (stateId: string | null): ConnectEvent => ({ type: 'move', stateId, at });
const up = (stateId: string | null): ConnectEvent => ({ type: 'up', stateId, at });

/** Every connection made, and whether a line still hangs on the pointer. */
function play(...events: ConnectEvent[]): { made: string[]; isOpen: boolean } {
  let state: Parameters<typeof connectStep>[0] = null;
  const made: string[] = [];
  for (const event of events) {
    const { next, connect } = connectStep(state, event);
    state = next;
    if (connect) made.push(`${connect.from}-${connect.to}`);
  }
  return { made, isOpen: state !== null };
}

describe('connecting two states', () => {
  it('by dragging from one to the other', () => {
    expect(play(down('a'), move('a'), move(null), move('b'), up('b'))).toEqual({
      made: ['a-b'],
      isOpen: false,
    });
  });

  it('by clicking one and then the other', () => {
    expect(play(down('a'), up('a'))).toEqual({ made: [], isOpen: true });
    const events = [down('a'), up('a'), move(null), move('b'), down('b'), up('b')];
    expect(play(...events)).toEqual({ made: ['a-b'], isOpen: false });
  });

  it('without a pointer that moves, as with a finger', () => {
    expect(play(down('a'), up('b')).made).toEqual(['a-b']);
    expect(play(down('a'), up('a'), down('b'), up('b')).made).toEqual(['a-b']);
  });
});

describe('a loop', () => {
  it('needs two clicks', () => {
    expect(play(down('a'), move('a'), up('a'), down('a'), up('a')).made).toEqual(['a-a']);
  });
  it('or a drag out and back', () => {
    expect(play(down('a'), move(null), move('a'), up('a')).made).toEqual(['a-a']);
  });
});

describe('nothing is connected', () => {
  it('when the line ends on empty canvas', () => {
    expect(play(down('a'), move(null), up(null))).toEqual({ made: [], isOpen: false });
    expect(play(down('a'), up('a'), down(null), up(null))).toEqual({ made: [], isOpen: false });
  });
  it('after cancelling', () => {
    expect(play(down('a'), up('a'), { type: 'cancel' }, down('b'), up('b'))).toEqual({
      made: [],
      isOpen: true,
    });
  });
  it('when nothing was pressed', () => {
    expect(play(down(null), move('a'), up('a'))).toEqual({ made: [], isOpen: false });
  });
});
