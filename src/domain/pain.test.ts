// Données fictives.
import { activePains, type PainEntry } from './pain';

const e = (day: string, level: PainEntry['level'] = 'light', zone: PainEntry['zone'] = 'knee'): PainEntry => ({ day: `2027-03-${day}`, zone, level });
const on = (entries: PainEntry[], day: string) => activePains(entries, `2027-03-${day}`);

describe('activePains', () => {
  it('compte les jours depuis le début et garde la dernière intensité', () => {
    expect(on([e('01'), e('02'), e('04', 'strong')], '04')).toEqual([
      { zone: 'knee', level: 'strong', since: '2027-03-01', days: 4 },
    ]);
  });
  it('s’arrête avec « Partie » ou après 3 jours sans confirmation', () => {
    expect(on([e('01'), e('02', 'gone')], '02')).toEqual([]);
    expect(on([e('01')], '03')).toHaveLength(1);
    expect(on([e('01')], '04')).toEqual([]);
  });
  it('repart de zéro après une fin', () => {
    expect(on([e('01'), e('02', 'gone'), e('03')], '03')[0].since).toBe('2027-03-03');
    expect(on([e('01'), e('09')], '09')[0].days).toBe(1);
  });
  it('suit chaque zone à part et ignore les réponses futures', () => {
    const list = [e('01'), e('02', 'light', 'back'), e('05', 'strong', 'hip')];
    expect(on(list, '02').map((p) => p.zone)).toEqual(['knee', 'back']);
  });
});
