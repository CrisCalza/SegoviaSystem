import { describe, expect, it } from 'vitest';
import { subordinateIds, supervisorCandidates, wouldCreateCycle } from './employees';

const team = [
  { id: 'a', supervisorId: null },
  { id: 'b', supervisorId: 'a' },
  { id: 'c', supervisorId: 'b' },
  { id: 'd', supervisorId: 'a' },
];

describe('employee hierarchy', () => {
  it('finds direct and indirect subordinates', () => {
    expect([...subordinateIds(team, 'a')].sort()).toEqual(['b', 'c', 'd']);
    expect([...subordinateIds(team, 'b')]).toEqual(['c']);
    expect(subordinateIds(team, 'c').size).toBe(0);
  });

  it('detects self, direct and indirect cycles', () => {
    expect(wouldCreateCycle(team, 'a', 'a')).toBe(true);
    expect(wouldCreateCycle(team, 'a', 'b')).toBe(true);
    expect(wouldCreateCycle(team, 'a', 'c')).toBe(true);
    expect(wouldCreateCycle(team, 'c', 'd')).toBe(false);
    expect(wouldCreateCycle(team, 'b', null)).toBe(false);
  });

  it('offers as supervisor everyone outside the employee and its team', () => {
    expect(supervisorCandidates(team, 'b').map((e) => e.id)).toEqual(['a', 'd']);
    expect(supervisorCandidates(team, null)).toHaveLength(4);
  });

  it('always ends, even on a cyclic list', () => {
    const broken = [
      { id: 'x', supervisorId: 'y' },
      { id: 'y', supervisorId: 'x' },
    ];
    expect([...subordinateIds(broken, 'x')]).toEqual(['y']);
  });
});
