// Notification de cible atteinte : quand elle part, et quand elle ne part pas. Données fictives.

import { COACH_EFFORT_TARGET } from './__fixtures__/coach';
import { shouldNotifyEffortReached } from './effortReached';
import type { EffortTarget } from './effortTarget';

type Ok = Extract<EffortTarget, { state: 'ok' }>;
const target = (over: Partial<Ok>): EffortTarget => ({ ...(COACH_EFFORT_TARGET as Ok), low: 60, progress: 'within', ...over });
const send = (t: EffortTarget, last: string | null = null, quiet = false) => shouldNotifyEffortReached(t, last, '2026-03-02', quiet);

describe('cible d’effort atteinte', () => {
  it('part dans la cible ou au-dessus, si rien n’a été envoyé aujourd’hui', () => {
    expect(send(target({}))).toBe(true);
    expect(send(target({ progress: 'above' }), '2026-03-01')).toBe(true);
  });

  it('ne part pas sous la cible, deux fois le même jour, en silence, sans cible ou quand le bas est à 0', () => {
    expect(send(target({ progress: 'below' }))).toBe(false);
    expect(send(target({}), '2026-03-02')).toBe(false);
    expect(send(target({}), null, true)).toBe(false);
    expect(send({ state: 'period', type: 'sick' })).toBe(false);
    expect(send(target({ low: 0 }))).toBe(false);
  });
});
