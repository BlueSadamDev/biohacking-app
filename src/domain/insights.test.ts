// Affichage des analyses (lot 5c, étape 2) : données fictives.

import type { AnalysisEstimate, AnalysisResult } from './analyses';
import type { Discovery } from './discoveries';
import type { Link } from './correlations';
import { discoveryJourneys, highlightOf, insightsOf } from './insights';
import { textProblems } from './texts/guard';
import { INSIGHTS, insightAction, insightRange, insightSentence } from './texts/insights';
import { plainText } from './texts/markup';

const est = (key: string, estimate: number, low: number, high: number, certainty: AnalysisEstimate['certainty'], unexpected = false): AnalysisEstimate => ({
  key,
  estimate,
  low,
  high,
  certainty,
  unexpected,
});

const base = { sheet: 'L', required: 30, unexpected: false } as const;
const computed = (id: AnalysisResult['id'], estimates: AnalysisEstimate[], extra: Partial<AnalysisResult> = {}): AnalysisResult => ({
  ...base,
  id,
  status: 'computed',
  days: 41,
  estimates,
  ...extra,
});
const waiting = (id: AnalysisResult['id'], extra: Partial<AnalysisResult> = {}): AnalysisResult => ({
  ...base,
  id,
  status: 'waiting',
  days: 18,
  estimates: [],
  ...extra,
});

describe('cartes de « Ce que tes données montrent »', () => {
  it('une carte par analyse calculée avec une certitude au moins moyenne, la plus sûre d’abord', () => {
    const { cards, pending } = insightsOf([
      computed('alcohol-caffeine', [est('alcoholSleep', -20, -35, -5, 'moyenne'), est('alcoholHrv', -5, -8, -2, 'forte'), est('caffeineHrv', 1, -2, 4, 'faible')], { yes: 9 }),
    ]);
    expect(pending).toEqual([]);
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ id: 'alcohol-caffeine', days: 41, yes: 9, unexpected: false });
    expect(cards[0].items.map((e) => e.key)).toEqual(['alcoholHrv', 'alcoholSleep']);
  });

  it('une analyse calculée mais seulement faible va en préparation, « encore incertain »', () => {
    const { cards, pending } = insightsOf([computed('late-meal', [est('lateMealHrv', -2, -6, 2, 'faible')])]);
    expect(cards).toEqual([]);
    expect(pending).toEqual([{ id: 'late-meal', kind: 'uncertain' }]);
  });

  it('en préparation : jours manquants, pesées, aucun soir concerné, profil incomplet', () => {
    const { pending } = insightsOf([
      waiting('alcohol-caffeine', { yes: 3 }),
      waiting('maintenance', { days: 20, required: 14, missing: { kind: 'weighings', have: 4, need: 8 } }),
      waiting('late-intense-session', { yes: 0, days: 35 }),
      waiting('fitness-fatigue', { days: 0, blocked: 'profile' }),
    ]);
    expect(pending).toEqual([
      { id: 'alcohol-caffeine', kind: 'days', have: 18, need: 30 },
      { id: 'maintenance', kind: 'weighings', have: 4, need: 8 },
      { id: 'late-intense-session', kind: 'none-concerned' },
      { id: 'fitness-fatigue', kind: 'profile' },
    ]);
    expect(INSIGHTS.pendingLines(pending)).toEqual([
      'Alcool et caféine, 18 jours sur 30',
      'Calories de maintien, 4 pesées sur 8',
      'Séance intense tardive : aucun soir concerné',
      'Forme et fatigue : indique ta fréquence cardiaque max et ton sexe dans Réglages',
    ]);
  });

  it('un résultat inattendu est signalé sur la carte', () => {
    const { cards } = insightsOf([computed('alcohol-caffeine', [est('alcoholHrv', 4, 1, 7, 'moyenne', true)])]);
    expect(cards[0].unexpected).toBe(true);
  });

  it('un calcul ancien, sans le nombre de jours « oui », garde seulement le nombre de jours', () => {
    const { cards } = insightsOf([computed('late-meal', [est('lateMealHrv', -4, -7, -1, 'moyenne')])]);
    expect(cards[0].yes).toBeNull();
    expect(INSIGHTS.days(41, cards[0].yes)).toBe('41 jours');
    expect(INSIGHTS.days(41, 9)).toBe('41 jours, dont 9 « oui »');
  });
});

describe('textes des cartes', () => {
  it('constat, fourchette et action, chiffre clé en relief', () => {
    const hrv = est('alcoholHrv', -5.2, -8.1, -2.3, 'forte');
    expect(insightSentence(hrv)).toBe('À conditions égales, les soirs avec alcool, ta HRV de la nuit est *5,2 ms plus basse*.');
    expect(insightRange(hrv)).toBe('Entre 2,3 et 8,1 ms.');
    expect(insightAction(hrv, null)).toBe('*Essaie quelques soirs sans alcool avant tes journées importantes.*');

    const fatigue = est('fatigueDays', 3, 2, 5, 'moyenne');
    expect(insightSentence(fatigue)).toBe('La fatigue d’une grosse séance met environ *3 jours* à s’effacer chez toi.');
    expect(insightRange(fatigue)).toBe('Entre 2 et 5 jours.');
    expect(insightAction(fatigue, null)).toBe('Espace tes séances dures d’au moins *3 jours*.');
  });

  // Lot 6, étape 4 : écran du soir → coucher (L9) et durée du jour → sommeil (L13).
  it('écran du soir et durée du jour : constat, fourchette, action, aucun diagnostic', () => {
    const screen = est('screenBedtime', 15, 6, 24, 'moyenne');
    expect(insightSentence(screen)).toBe('Chaque heure d’écran après 21 h décale ton coucher de *15 min*.');
    expect(insightRange(screen)).toBe('Entre 6 et 24 min.');
    expect(insightAction(screen, null)).toBe('*Pose ton téléphone plus tôt* les soirs où tu veux te coucher tôt.');
    expect(insightAction(est('screenBedtime', -4, -9, 1, 'moyenne'), null)).toBe('*Continue à le noter dans le journal pour confirmer.*');

    const day = est('daylengthSleep', -6, -11, -1, 'moyenne');
    expect(insightSentence(day)).toBe('Chaque heure de jour en plus raccourcit ta nuit de *6 min*.');
    expect(insightAction(day, null)).toBe('*Rien à changer : c’est l’effet de la saison.*');
    for (const e of [screen, day]) {
      expect(textProblems(plainText(insightSentence(e)))).toEqual([]);
      expect(textProblems(plainText(insightAction(e, null)))).toEqual([]);
    }
  });

  it('calories de maintien comparées au plafond des Réglages, sans le modifier', () => {
    const m = est('maintenanceKcal', 2403, 2251, 2549, 'moyenne');
    expect(plainText(insightSentence(m))).toBe('Tu maintiens ton poids autour de 2 400 kcal par jour.');
    expect(insightRange(m)).toBe('Entre 2 250 et 2 550 kcal.');
    expect(insightAction(m, 2000)).toContain('en dessous');
    expect(insightAction(m, 2400)).toContain('à ce niveau');
    expect(insightAction(m, 2800)).toContain('au-dessus');
    expect(insightAction(m, null)).toContain('Réglages');
  });

  it('validation du score : « bien » à partir de 0,3, sinon « peu »', () => {
    expect(insightSentence(est('scoreEnergy', 0.42, 0.2, 0.6, 'forte'))).toContain('*bien*');
    expect(insightSentence(est('scoreEnergy', 0.22, 0.05, 0.4, 'moyenne'))).toContain('*peu*');
  });

  it('un effet qui ne dessert pas invite à continuer à noter', () => {
    expect(insightAction(est('lateMealHrv', 3, 1, 5, 'moyenne'), null)).toBe('*Continue à le noter dans le journal pour confirmer.*');
    expect(insightSentence(est('caffeineSleep', -25, -40, -10, 'moyenne'))).toBe(
      'À conditions égales, les jours avec caféine après 14 h, tu dors *25 min de moins*.',
    );
  });

  it('tous les textes respectent la charte', () => {
    const keys = ['fatigueDays', 'maintenanceKcal', 'scoreEnergy', 'scoreStrength', 'alcoholHrv', 'alcoholNightHr', 'alcoholSleep', 'alcoholHrvDay2', 'caffeineSleep', 'caffeineHrv', 'lateMealNightHr', 'lateMealHrv', 'lateSessionSleep', 'lateSessionHrv'];
    for (const key of keys) {
      for (const v of [-3, 3]) {
        const e = est(key, v, v - 1, v + 1, 'moyenne');
        for (const t of [insightSentence(e), insightRange(e), insightAction(e, 2000)]) {
          expect(t).not.toBe('');
          expect(textProblems(t)).toEqual([]);
        }
      }
    }
  });
});

describe('parcours des découvertes', () => {
  const row = (key: string, day: string, status: Discovery['status'], estimate: number | null = -5): Discovery => ({
    key,
    day,
    estimate,
    low: estimate === null ? null : estimate - 3,
    high: estimate === null ? null : estimate + 3,
    certainty: estimate === null ? null : 'moyenne',
    status,
    strongStreak: 0,
  });

  it('garde seulement les changements d’état, datés ; deux groupes, l’état le plus solide d’abord', () => {
    const A = 'alcohol-caffeine:alcoholHrv';
    const B = 'late-meal:lateMealHrv';
    const C = 'fitness-fatigue:fatigueDays';
    const { followed, disappeared } = discoveryJourneys([
      row(A, '2026-11-09', 'observed'),
      row(A, '2026-11-08', 'observed'),
      row(A, '2026-11-22', 'probable'),
      row(A, '2026-12-06', 'confirmed'),
      row(B, '2026-11-10', 'observed', -1),
      row(C, '2026-11-01', 'probable', 3),
      row(C, '2026-11-15', 'disappeared', null),
    ]);
    expect(followed.map((j) => j.key)).toEqual([A, B]);
    expect(followed[0].steps).toEqual([
      { day: '2026-11-08', status: 'observed' },
      { day: '2026-11-22', status: 'probable' },
      { day: '2026-12-06', status: 'confirmed' },
    ]);
    expect(followed[0]).toMatchObject({ analysis: 'alcohol-caffeine', estimateKey: 'alcoholHrv', status: 'confirmed' });
    // Un lien disparu garde sa dernière estimation connue.
    expect(disappeared).toHaveLength(1);
    expect(disappeared[0].last).toEqual({ estimate: 3, low: 0, high: 6 });
  });

  it('un lien de sens inattendu d’après le dernier calcul est signalé', () => {
    const K = 'alcohol-caffeine:alcoholHrv';
    const latest = [computed('alcohol-caffeine', [est('alcoholHrv', 4, 1, 7, 'moyenne', true)])];
    expect(discoveryJourneys([row(K, '2026-12-01', 'probable', 4)], latest).followed[0].unexpected).toBe(true);
    expect(discoveryJourneys([row(K, '2026-12-01', 'probable', 4)]).followed[0].unexpected).toBe(false);
  });
});

describe('résultat mis en avant dans Tendances', () => {
  const links = [{ id: 'fort' }, { id: 'faible' }] as Link[];
  const probable = computed('late-meal', [est('lateMealHrv', -3, -6, -1, 'moyenne')]);
  const net = computed('alcohol-caffeine', [est('alcoholHrv', -5, -8, -2, 'forte')]);
  const surprise = computed('fitness-fatigue', [est('fatigueDays', 5, 4, 6, 'forte', true)]);
  const shown = (results: AnalysisResult[], l = links) => {
    const h = highlightOf(insightsOf(results).cards, l);
    return h === null ? null : h.kind === 'insight' ? h.card.id : h.link.id;
  };
  it('analyse nette, sinon probable, sinon le lien le plus fort', () => {
    expect(shown([probable, net])).toBe('alcohol-caffeine');
    expect(shown([probable])).toBe('late-meal');
    expect(shown([])).toBe('fort');
    expect(shown([], [])).toBeNull();
  });
  it('jamais un résultat contraire à la recherche', () => {
    expect(shown([surprise, probable])).toBe('late-meal');
    expect(shown([surprise], [])).toBeNull();
  });
});
