// Textes des ajustements : charte respectée, seulement ce qui change, données fictives.

import { coachProgram } from '../__fixtures__/coach';
import { rebuildPlan } from '../program';
import type { Adjustment, AdjustmentKind } from '../programAdjust';
import { textProblems } from './guard';
import { adjustChanges, adjustReason, HOURS, hardText, moveLabel, stepChanges } from './programAdjust';

const { plan, answers } = coachProgram();
const from = plan.weeks[6].monday;
const next = rebuildPlan(plan, answers, from, { share: 0.7, walks: [] });
const make = (kind: AdjustmentKind, extra: Partial<Adjustment> = {}): Adjustment => ({
  kind, rule: null, days: null, from, answers, plan: next, before: plan.weeks[6], after: next.weeks[6], ...extra,
});

describe('textes des ajustements', () => {
  it('chaque raison respecte la charte', () => {
    const texts = [
      ...(['overload', 'illness-or-stress', 'load-high', 'hrv-low', 'resting-hr-high'] as const).map((rule) => adjustReason(make('lighten', { rule }), 5)),
      adjustReason(make('resume', { days: 14 }), 5),
      adjustReason(make('late'), 5),
      adjustReason(make('more-hours', { answers: { ...answers, hours: 7 } }), 5),
      HOURS.text(7, 5),
      HOURS.keep(5),
      ...stepChanges(plan, next),
    ];
    for (const t of texts) expect([t, textProblems(t)]).toEqual([t, []]);
  });

  it('n’affiche que les lignes qui changent', () => {
    const labels = (a: Adjustment) => adjustChanges(a, { plan, answers }).map((c) => c.label);
    expect(labels(make('resume'))).toContain('Volume de la semaine');
    expect(labels(make('resume'))).not.toContain('Limite par semaine');
    expect(labels(make('late', { plan, after: plan.weeks[6] }))).toEqual([]);
    expect(stepChanges(plan, plan)).toEqual([]);
  });

  it('jour d’une séance : libre, ou échange nommé', () => {
    const s = coachProgram().view.current.sessions[0];
    expect(moveLabel('2027-04-04', null)).toBe('Dimanche · libre');
    expect(moveLabel('2027-04-04', { ...s, kind: 'long' })).toBe('Dimanche · échange avec sortie longue');
    expect(hardText([])).toBeNull();
  });
});
