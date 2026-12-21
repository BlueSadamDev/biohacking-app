// Essais du coach : issue de chaque rédaction et bilan par modèle (données fictives).

import { coachRunResult, summarizeCoachRuns, type CoachRun } from './coachRuns';

describe('essais du coach', () => {
  it('classe chaque rédaction selon son issue', () => {
    expect(coachRunResult({ kind: 'answer', attempts: 1 })).toBe('first-try');
    expect(coachRunResult({ kind: 'answer', attempts: 2 })).toBe('retried');
    expect(coachRunResult({ kind: 'fallback', attempts: 3, salvaged: '1. a' })).toBe('salvaged');
    expect(coachRunResult({ kind: 'fallback', attempts: 3 })).toBe('fallback');
    expect(coachRunResult({ kind: 'stopped', attempts: 1 })).toBe('stopped');
  });

  it('fait le bilan par modèle, le plus récent d’abord, sans compter les arrêts dans la durée', () => {
    const run = (model: string, startedMs: number, result: CoachRun['result'], totalMs: number): CoachRun => ({
      startedMs,
      model,
      task: 'question',
      result,
      attempts: 1,
      totalMs,
    });
    const s = summarizeCoachRuns([
      run('A', 1, 'first-try', 10_000),
      run('A', 2, 'fallback', 30_000),
      run('B', 5, 'retried', 20_000),
      run('B', 6, 'stopped', 1_000),
    ]);
    expect(s.map((x) => x.model)).toEqual(['B', 'A']);
    expect(s[0]).toMatchObject({ count: 2, retried: 1, stopped: 1, meanMs: 20_000 });
    expect(s[1]).toMatchObject({ count: 2, firstTry: 1, fallback: 1, meanMs: 20_000 });
  });
});
