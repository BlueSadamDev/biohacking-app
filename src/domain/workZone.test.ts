import { judge, legsBeforeLong, type SessionFacts } from './programWeek';
import { sportRecovery } from './sportRecovery';
import { hasWorkZone, proposeZone, zoneMap, type ZoneAnswer } from './workZone';

// Données fictives. Le 3 mars 2027 est un mercredi.
const session = { id: 'now', day: '2027-03-03' };
const answers: ZoneAnswer[] = [
  { sessionId: 'a', day: '2027-02-24', zone: 'full' },
  { sessionId: 'b', day: '2027-02-17', zone: 'upper' },
  { sessionId: 'c', day: '2027-03-01', zone: 'lower' },
  { sessionId: 'd', day: '2027-02-10', zone: null },
];

describe('zone travaillée', () => {
  it('concerne la musculation et le cross training, pas la course', () => {
    expect([70, 81, 13, 1001].every((t) => hasWorkZone(t))).toBe(true);
    expect(hasWorkZone(56)).toBe(false);
  });

  it('propose d’après les séries', () => {
    expect(proposeZone(session, ['squat'], answers)).toEqual({ zone: 'lower', from: 'sets' });
    expect(proposeZone(session, ['bench'], answers)).toEqual({ zone: 'upper', from: 'sets' });
    expect(proposeZone(session, ['deadlift', 'bench'], answers)).toEqual({ zone: 'full', from: 'sets' });
  });

  it('sinon d’après ma dernière réponse du même jour de la semaine, sinon rien', () => {
    expect(proposeZone(session, null, answers)).toEqual({ zone: 'full', from: 'weekday' });
    expect(proposeZone(session, [], answers)).toEqual({ zone: 'full', from: 'weekday' });
    expect(proposeZone({ id: 'now', day: '2027-03-04' }, null, answers)).toBeNull();
  });

  it('ne garde pas les séances restées sans réponse', () => {
    expect([...zoneMap(answers).keys()]).toEqual(['a', 'b', 'c']);
  });
});

describe('force des jambes du programme', () => {
  const activity = (exerciseType: number) => {
    const start = new Date(2027, 2, 3, 18).getTime();
    return { id: 's', exerciseType, start, end: start + 45 * 60_000, origin: 'test' };
  };
  const planned = { kind: 'legs' as const, minutes: 45, climbM: null, fixed: null };
  const facts = (legs: boolean | null, zone?: SessionFacts['zone']): SessionFacts => ({ zones: null, rpe: null, legs, zone });
  const verdict = (type: number, f: SessionFacts) => judge(activity(type), planned, f).verdict;

  it('suit les séries, puis la zone répondue', () => {
    expect(verdict(70, facts(true, 'upper'))).toBe('equivalent');
    expect(verdict(70, facts(null, 'lower'))).toBe('partial');
    expect(verdict(70, facts(false, 'full'))).toBe('partial');
    expect(verdict(70, facts(null, 'upper'))).toBe('other');
    expect(verdict(70, facts(null))).toBe('incomplete');
  });

  it('une séance du haut ne compte plus, en cross training et en haltérophilie aussi', () => {
    expect(verdict(1001, facts(null))).toBe('partial');
    expect(verdict(1001, facts(null, 'upper'))).toBe('other');
    expect(verdict(81, facts(null, 'upper'))).toBe('other');
  });

  it('signale les jambes la veille d’une sortie longue', () => {
    const plan = (kind: 'legs' | 'long', day: string) => ({ id: kind, kind, day, minutes: 45, climbM: null, packKg: null, fixed: null });
    expect(legsBeforeLong([plan('legs', '2027-03-05'), plan('long', '2027-03-06')])).toBe(true);
    expect(legsBeforeLong([plan('long', '2027-03-05'), plan('legs', '2027-03-06')])).toBe(false);
  });
});

describe('récupération par zone', () => {
  const sessions = (days: number[], exerciseType = 70) =>
    days.map((d) => {
      const start = new Date(2027, 0, d, 18).getTime();
      return { id: `s${d}`, exerciseType, start, end: start + 45 * 60_000, origin: 'test' };
    });
  const list = sessions([1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23]);
  const groups = (zones: Map<string, 'upper' | 'lower'>) =>
    sportRecovery([], list, [], '2027-03-01', undefined, zones).map((s) => s.sport).sort();

  it('sépare seulement quand chaque zone notée a au moins 6 séances', () => {
    const half = new Map(list.map((s, i) => [s.id, i < 6 ? ('upper' as const) : ('lower' as const)]));
    expect(groups(half)).toEqual(['strength-lower', 'strength-upper']);
    const uneven = new Map(list.map((s, i) => [s.id, i < 7 ? ('upper' as const) : ('lower' as const)]));
    expect(groups(uneven)).toEqual(['strength']);
  });
});
