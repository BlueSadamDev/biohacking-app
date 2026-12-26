import { coachInputs } from './__fixtures__/coach';
import { buildCoachContext } from './coachContext';
import type { CoachModel } from './coachRun';
import { SETTINGS } from './settings';
import type { SportWeek } from './sportWeek';
import {
  fallbackWeekly,
  isReviewDue,
  itemsNotInSynthesis,
  parseWeeklyAnswer,
  runWeeklyReview,
  weeklyFacts,
  weekStatus,
  weekToReview,
} from './weeklyReview';

// Semaine fictive : sommeil court, HRV basse, récupération en baisse, charge en hausse,
// zone 2 et protéines sous la cible, squat en hausse, développé couché qui stagne.
const ctx = buildCoachContext(coachInputs());

function fakeModel(answers: string[]): CoachModel & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    async generate(_s, user, _m, onText) {
      calls.push(user);
      const text = answers[calls.length - 1] ?? '';
      onText(text);
      return { text, stopped: false };
    },
  };
}

describe('bilan de la semaine', () => {
  it('fait le bilan de la semaine en cours le dimanche, sinon de la semaine passée', () => {
    // 2026-11-08 est un dimanche ; 2026-11-11 un mercredi.
    expect(weekToReview('2026-11-08')).toEqual({ weekStart: '2026-11-02', weekEnd: '2026-11-08' });
    expect(weekToReview('2026-11-11')).toEqual({ weekStart: '2026-11-02', weekEnd: '2026-11-08' });
    expect(weekToReview('2026-11-07')).toEqual({ weekStart: '2026-10-26', weekEnd: '2026-11-01' });
  });

  it('est dû le dimanche, ou au premier lancement suivant, une seule fois par semaine', () => {
    expect(isReviewDue('2026-11-08', null)).toBe(true);
    expect(isReviewDue('2026-11-08', '2026-10-26')).toBe(true);
    expect(isReviewDue('2026-11-08', '2026-11-02')).toBe(false);
    expect(isReviewDue('2026-11-10', '2026-11-02')).toBe(false);
    expect(isReviewDue('2026-11-15', '2026-11-02')).toBe(true); // dimanche suivant
    expect(isReviewDue('2026-11-16', '2026-11-02')).toBe(true); // rattrapage le lundi
    expect(isReviewDue('2026-11-16', '2026-11-09')).toBe(false);
  });

  it("décide ce qui a marché et ce qui coince d'après les verdicts", () => {
    const { worked, stuck } = weekStatus(ctx);
    // Au plus 3 points, dans l'ordre de priorité : charge, sommeil, protéines (puis zone 2, HRV…).
    expect(stuck.map((s) => s.text)).toEqual([
      'ta charge d’entraînement augmente',
      'ton sommeil reste sous la durée visée',
      'tes protéines restent souvent sous ta cible',
    ]);
    expect(worked.map((w) => w.text)).toEqual(['ton squat progresse']);
  });

  it('suit les verdicts quand la semaine va bien', () => {
    const good = buildCoachContext(
      coachInputs({
        load: { state: 'ok', acute: 50, chronic: 50, ratio: 1, status: 'balanced', sessions7d: 4, sessionsWithoutHr: 0, estimated7d: 0 },
        week: { weekStart: '2026-11-02', sessions: 4, sessionsTarget: 4, zone2Minutes: 130, zone2Target: 120, zone2Reached: true },
        nutrition: { ...coachInputs().nutrition!, proteinDaysBelow: 1 },
      }),
    );
    const { worked, stuck } = weekStatus(good);
    expect(worked.map((w) => w.text)).toContain('ta charge d’entraînement suit ton rythme habituel');
    expect(worked.map((w) => w.text)).toContain('ta cible d’endurance douce (zone 2) est atteinte');
    expect(stuck.map((s) => s.text)).not.toContain('ta charge d’entraînement augmente');
  });

  it('écrit les chiffres utilisés à partir du résumé', () => {
    const { worked, stuck } = weekStatus(ctx);
    expect(weeklyFacts(ctx, [...stuck, ...worked])).toEqual([
      'charge de la semaine : 42 % de plus que d’habitude',
      'sommeil 6,4 h par nuit',
      'protéines dans la cible 3 jours sur 7 avec repas',
      'squat 112 kg, développé couché 84 kg, soulevé de terre 138 kg',
    ]);
  });

  it('sépare la synthèse et les actions du conseil', () => {
    expect(parseWeeklyAnswer('Semaine fatigante.\n1. Couche-toi plus tôt.\n2) Allège une séance.')).toEqual({
      synthesis: 'Semaine fatigante.',
      actions: ['Couche-toi plus tôt.', 'Allège une séance.'],
    });
    expect(parseWeeklyAnswer('Voici ton bilan :\nSemaine dense.\nAction n°1 : dors.\nAction n°2 : marche.').actions).toEqual(['dors.', 'marche.']);
  });

  it('garde au plus N phrases de synthèse (réglage), sans phrase d’annonce', () => {
    const answer =
      'Ta semaine montre des progrès. Pour la semaine prochaine, fais ceci :\nLe sommeil reste à améliorer. Une troisième phrase. Une quatrième. Une cinquième.\n1. Couche-toi plus tôt.\n2. Marche après le dîner.';
    expect(SETTINGS.coach.generation.weeklySynthesisSentences).toBe(4);
    expect(parseWeeklyAnswer(answer).synthesis).toBe('Ta semaine montre des progrès. Le sommeil reste à améliorer. Une troisième phrase. Une quatrième.');
  });

  it("ne donne pas de verdict protéines sans assez de jours de repas", () => {
    const few = buildCoachContext(coachInputs({ nutrition: { ...coachInputs().nutrition!, proteinDaysBelow: 0, proteinDaysKnown: 2 } }));
    const { worked, stuck } = weekStatus(few);
    expect([...worked, ...stuck].map((i) => i.section)).not.toContain('nutrition');
  });

  it("propose un repli rédigé par l'app, avec 2 actions", () => {
    const { worked, stuck } = weekStatus(ctx);
    const f = fallbackWeekly(worked, stuck);
    expect(f.synthesis).toBe(
      'Ton squat progresse. En revanche, ta charge d’entraînement augmente, ton sommeil reste sous la durée visée et tes protéines restent souvent sous ta cible.',
    );
    expect(f.actions).toHaveLength(2);
  });

  it('complète avec une action pour garder ce qui a marché, et garde les sigles', () => {
    const worked = [
      { section: 'hrv', text: 'HRV dans ta norme toute la semaine', action: 'Garde l’alternance.', why: '' },
      { section: 'load', text: 'ta charge d’entraînement suit ton rythme habituel', action: 'Garde le même volume.', why: '' },
    ];
    const stuck = [{ section: 'sleep', text: 'ton sommeil reste sous la durée visée', action: 'Couche-toi plus tôt.', why: '' }];
    expect(fallbackWeekly(worked, stuck)).toEqual({
      synthesis:
        'HRV dans ta norme toute la semaine et ta charge d’entraînement suit ton rythme habituel. En revanche, ton sommeil reste sous la durée visée.',
      actions: ['Couche-toi plus tôt.', 'Garde l’alternance.'],
    });
    expect(fallbackWeekly(worked, []).synthesis).toContain('Rien ne coince');
  });

  it('garde la synthèse et les actions du modèle si elles passent le contrôle', async () => {
    const model = fakeModel(['Semaine fatigante, ta récupération baisse.\n1. Couche-toi plus tôt.\n2. Allège une séance.']);
    const { review, outcome } = await runWeeklyReview(model, ctx, weekToReview('2026-11-08'), undefined, 1000);
    expect(outcome.kind).toBe('answer');
    expect(review).toMatchObject({
      weekStart: '2026-11-02',
      weekEnd: '2026-11-08',
      synthesis: 'Semaine fatigante, ta récupération baisse.',
      actions: ['Couche-toi plus tôt.', 'Allège une séance.'],
      source: 'model',
      createdMs: 1000,
    });
    expect(model.calls[0]).toContain("Ce qui coince (décidé par l'app) : ta charge d’entraînement augmente ; ton sommeil reste sous la durée visée");
    expect(model.calls[0]).toContain('Elles visent ce qui coince.');
    expect(model.calls[0]).not.toContain('Ta semaine…');
    expect(model.calls[0]).toContain('une phrase par point, qui dit le point et, dans la même phrase, pourquoi il compte');
    expect(model.calls[0]).toContain(
      "Pourquoi c'est important (écrit par l'app) : ton programme actuel porte ses fruits ; une hausse rapide de la charge",
    );
    expect(model.calls[0]).toContain('Commence par ce qui a marché');
    expect(model.calls[0]).toContain("ce qui coince n'est jamais présenté comme positif");
  });

  it('garde le bilan du modèle réparé : phrase chiffrée retirée, deux premières actions', async () => {
    const model = fakeModel([
      'Semaine fatigante, ta récupération baisse. Tu as dormi 6 h par nuit.\n1. Couche-toi plus tôt.\n2. Allège une séance.\n3. Marche le soir.',
    ]);
    const { review, outcome } = await runWeeklyReview(model, ctx, weekToReview('2026-11-08'));
    expect(model.calls).toHaveLength(1);
    expect(outcome.kind).toBe('answer');
    expect(review).toMatchObject({
      synthesis: 'Semaine fatigante, ta récupération baisse.',
      actions: ['Couche-toi plus tôt.', 'Allège une séance.'],
      source: 'model',
    });
  });

  it("passe au repli de l'app après trois conseils refusés", async () => {
    const model = fakeModel(['Dors 8 h.\n1. a\n2. b', 'Ton sommeil est bon.\n1. a\n2. b', 'Je ne sais pas.\n1. a\n2. b']);
    const { review, outcome } = await runWeeklyReview(model, ctx, weekToReview('2026-11-08'));
    expect(model.calls).toHaveLength(3);
    expect(outcome.rejections).toHaveLength(3);
    expect(review.source).toBe('app');
    expect(review.synthesis).toContain('En revanche');
    expect(review.actions).toHaveLength(2);
  });

  it('garde la synthèse du modèle avec les actions de l’app quand seules ses actions manquent', async () => {
    // Conseils écrits en phrases libres, sans action numérotée (vidéo de décembre 2026).
    const prose =
      'Ta semaine… a été marquée par une charge d’entraînement en hausse et un sommeil sous la durée visée. Ton squat progresse bien.\n' +
      'Pour la suite, tu te coucheras un peu plus tôt.';
    const model = fakeModel([prose, prose, prose]);
    const { review, outcome } = await runWeeklyReview(model, ctx, weekToReview('2026-11-08'));
    expect(model.calls).toHaveLength(3);
    expect(outcome.kind).toBe('fallback');
    expect(review.source).toBe('model');
    // Points de suspension retirés : la phrase n'est plus coupée.
    expect(review.synthesis).toBe(
      'Ta semaine a été marquée par une charge d’entraînement en hausse et un sommeil sous la durée visée. Ton squat progresse bien. Pour la suite, tu te coucheras un peu plus tôt.',
    );
    expect(review.actions).toEqual(fallbackWeekly(weekStatus(ctx).worked, weekStatus(ctx).stuck).actions);
  });

  it('ne garde pas une synthèse refusée pour une autre raison que les actions', async () => {
    const model = fakeModel(['Ton sommeil est bon.', 'Ton sommeil est bon.', 'Ton sommeil est bon.']);
    const { review } = await runWeeklyReview(model, ctx, weekToReview('2026-11-08'));
    expect(review.source).toBe('app');
  });

  it('sans rien qui ait marché, demande de n’inventer aucune réussite (capture de décembre 2026)', async () => {
    const base = coachInputs();
    const ctx2 = buildCoachContext(
      coachInputs({
        load: { ...base.load!, ratio: 0.6, status: 'under', sessions7d: 1 } as typeof base.load,
        nutrition: { ...base.nutrition!, proteinDaysBelow: 1, proteinDaysKnown: 2 },
        week: { ...base.week!, sessions: 1, zone2Minutes: 0, zone2Reached: false },
        strength: base.strength!.map((s) => ({ ...s, trend: 'steady' as const })),
      }),
    );
    expect(weekStatus(ctx2).worked).toEqual([]);
    const model = fakeModel(['']);
    await runWeeklyReview(model, ctx2, weekToReview('2026-11-08'));
    expect(model.calls[0]).toContain("Rien n'a été jugé réussi cette semaine : n'invente aucune réussite");
    expect(model.calls[0]).not.toContain('Commence par ce qui a marché');
  });

  it('accepte des actions écrites avec un tiret ou « Action : »', async () => {
    const model = fakeModel(['Ta charge d’entraînement augmente et ton sommeil reste court.\n- Allège ta prochaine séance.\nAction : couche-toi plus tôt.']);
    const { review } = await runWeeklyReview(model, ctx, weekToReview('2026-11-08'));
    expect(model.calls).toHaveLength(1);
    expect(review.actions).toEqual(['Allège ta prochaine séance.', 'couche-toi plus tôt.']);
  });
});

describe('avec la partie « Sport » (lot 8)', () => {
  const sport = { totals: '*3 séances, 3 h*.', progress: [], unchanged: null, finding: null, action: 'Retire *une séance* cette semaine.', covers: null };
  const run = (model: CoachModel, s: SportWeek, c = ctx) => runWeeklyReview(model, c, weekToReview('2026-11-08'), undefined, 1000, SETTINGS, s);

  it('action sport de l’app d’abord, puis une seule action du modèle, sur le reste', async () => {
    const model = fakeModel(['Semaine fatigante, ta récupération baisse.\n1. Couche-toi un peu plus tôt en semaine.\n2. Bois plus d’eau.']);
    const { review } = await run(model, sport);
    expect(model.calls).toHaveLength(1);
    expect(model.calls[0]).toContain('écris une seule action');
    expect(model.calls[0]).toContain('Elle porte seulement sur ce point : « ton sommeil reste sous la durée visée »');
    expect(model.calls[0]).not.toContain('exactement 2 actions');
    expect(review).toMatchObject({ actions: ['Retire *une séance* cette semaine.', 'Couche-toi un peu plus tôt en semaine.'], source: 'model', sport });
  });

  it('action du modèle qui parle de sport : remplacée par celle de l’app, sa synthèse est gardée', async () => {
    const model = fakeModel(['Semaine fatigante, ta récupération baisse.\n1. Ajoute une sortie longue ce week-end.']);
    const { review } = await run(model, sport);
    expect(review.synthesis).toBe('Semaine fatigante, ta récupération baisse.');
    expect(review.actions).toEqual(['Retire *une séance* cette semaine.', 'Couche-toi 30 minutes plus tôt les soirs de semaine.']);
  });

  it('action sport déjà sur le sommeil : l’autre porte sur les protéines', async () => {
    const model = fakeModel(['', '', '']);
    const { review } = await run(model, { ...sport, covers: 'sleep' });
    expect(model.calls[0]).toContain('« tes protéines restent souvent sous ta cible »');
    expect(review.source).toBe('app');
    expect(review.actions[1]).toBe('Ajoute une portion de protéines à un repas chaque jour.');
  });

  it('rien à dire hors du sport : une seule action, et le modèle n’en écrit pas', async () => {
    const none = { ...ctx, sections: ctx.sections.filter((s) => s.key !== 'sleep' && s.key !== 'nutrition') };
    const model = fakeModel(['Semaine fatigante, ta récupération baisse.\n1. Marche davantage.']);
    const { review } = await run(model, sport, none);
    expect(model.calls[0]).toContain('N\'écris aucune action');
    expect(review).toMatchObject({ synthesis: 'Semaine fatigante, ta récupération baisse.', actions: [sport.action] });
  });

  it('sans action sport : deux actions du modèle, comme avant', async () => {
    const model = fakeModel(['Semaine fatigante, ta récupération baisse.\n1. Couche-toi plus tôt.\n2. Allège une séance.']);
    const { review } = await run(model, { ...sport, action: null });
    expect(model.calls[0]).toContain('exactement 2 actions');
    expect(review.actions).toEqual(['Couche-toi plus tôt.', 'Allège une séance.']);
  });
});

describe('itemsNotInSynthesis', () => {
  it('bilan écrit par l’app : les points déjà dits par la synthèse ne sont pas répétés', () => {
    const worked = [{ section: 'nutrition', text: 'tes protéines atteignent le plus souvent ta cible', action: '', why: '' }];
    const stuck = [{ section: 'sleep', text: 'ton sommeil reste sous la durée visée', action: 'Couche-toi plus tôt.', why: '' }];
    const { synthesis } = fallbackWeekly(worked, stuck);
    expect(itemsNotInSynthesis(['tes protéines atteignent le plus souvent ta cible'], synthesis)).toEqual([]);
    expect(itemsNotInSynthesis(['ton sommeil reste sous la durée visée'], synthesis)).toEqual([]);
  });

  it('garde un point que la synthèse ne dit pas (période, ou bilan du modèle)', () => {
    const synthesis = 'Belle régularité cette semaine. En revanche, le sommeil manque.';
    expect(itemsNotInSynthesis(['tu étais en voyage 3 jours', 'le sommeil manque'], synthesis)).toEqual(['tu étais en voyage 3 jours']);
  });
});
