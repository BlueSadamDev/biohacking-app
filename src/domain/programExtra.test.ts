// Données fictives.
import { addDaysChoices, addedWarning, claimAdded, type AddedSession } from './programExtra';

const at = (day: string) => new Date(`${day}T18:00:00`).getTime();
const added = (day: string, type = 8, id = day): AddedSession => ({ id, day, type, minutes: 45, intense: false });

describe('séance ajoutée', () => {
  it('passe à « Faite » avec une activité du même type le même jour, une seule fois', () => {
    const ride = { id: 'a', start: at('2027-03-11'), exerciseType: 8 };
    const r = claimAdded([added('2027-03-11', 8, 'x'), added('2027-03-11', 8, 'y'), added('2027-03-12'), added('2027-03-11', 74)], [ride]);
    expect(r.filter((x) => x.activity).map((x) => x.id)).toEqual(['x']);
  });

  it('propose les jours restants de la semaine', () => {
    expect(addDaysChoices('2027-03-08', '2027-03-12')).toEqual(['2027-03-12', '2027-03-13', '2027-03-14']);
  });

  it('prévient sans interdire quand une séance intense en colle une exigeante, ou déborde', () => {
    const draft = { day: '2027-03-11', type: 8, minutes: 120, intense: true };
    const climb = { day: '2027-03-12', kind: 'climb' as const, minutes: 60 };
    const easy = { day: '2027-03-12', kind: 'endurance' as const, minutes: 60 };
    expect(addedWarning([climb], [], draft)).toBe('hard-in-a-row');
    expect(addedWarning([easy], [], draft)).toBe('too-intense');
    expect(addedWarning([climb], [], { ...draft, intense: false })).toBeNull();
    expect(addedWarning([{ ...easy, minutes: 600 }], [], { ...draft, minutes: 30 })).toBeNull();
  });
});
