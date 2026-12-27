// Réponses du coach écrites par l'app : chaque bouton a une réponse, dans tous les états des données
// (fictives), et les questions tapées de même sens reçoivent la même.

import { COACH_EFFORT_TARGET, COACH_EXPERIMENTS, COACH_TODAY, coachInputs, coachProgram } from './__fixtures__/coach';
import { series } from './__fixtures__/nights';
import { answerFor, answerIdFor } from './coachAnswers';
import { buildCoachContext, type CoachContext, type CoachInputs } from './coachContext';
import { checkAnswer } from './coachGuard';
import { appAnswer, buildUserMessage } from './coachPrompt';
import { buildRecap } from './recap';
import { SETTINGS } from './settings';
import { textProblems } from './texts/guard';

const q = SETTINGS.coach.questions;
const PROPOSED = [
  ...new Set([
    ...Object.values(q.bySection),
    ...q.general,
    ...Object.values(q.followUps).flat(),
    ...SETTINGS.coach.weekly.rules.flatMap((r) => [r.question, r.followUp]).filter((x): x is string => !!x),
  ]),
];

const full = (o: Partial<CoachInputs> = {}) =>
  buildCoachContext(coachInputs({ hrMax: 190, experiments: COACH_EXPERIMENTS, effortTarget: COACH_EFFORT_TARGET, ...o }));
const few = series(COACH_TODAY, 10);
const EMPTY: CoachInputs = {
  today: COACH_TODAY,
  nights: [],
  recap: buildRecap([], COACH_TODAY),
  load: null,
  nutrition: null,
  week: null,
  strength: [],
  body: null,
  alerts: [],
  links: [],
};
const okLoad = (ratio: number, status: 'under' | 'balanced' | 'rising' | 'high') =>
  ({ state: 'ok', acute: 50 * ratio, chronic: 50, ratio, status, sessions7d: 3, sessionsWithoutHr: 0, estimated7d: 0 }) as const;

const STATES: Record<string, CoachContext> = {
  'semaine difficile': full(),
  'charge en baisse': full({ load: okLoad(0.7, 'under') }),
  'charge équilibrée': full({ load: okLoad(1, 'balanced') }),
  'charge trop élevée': full({ load: okLoad(1.6, 'high') }),
  calibration: full({ nights: few, recap: buildRecap(few, COACH_TODAY) }),
  'profil incomplet': full({ load: { state: 'profile-missing', missing: ['hrMax'] }, hrMax: null, effortTarget: { state: 'profile-missing', missing: ['hrMax'] } }),
  'programme en cours': full({ program: coachProgram() }),
  'programme pas commencé': full({ program: coachProgram(-2) }),
  'programme en pause': full({ program: coachProgram(5, [{ id: 'p', type: 'travel', start: COACH_TODAY, end: null }]) }),
  'base vide': buildCoachContext(EMPTY),
};

const ask = (ctx: CoachContext, text: string) => appAnswer(ctx, { kind: 'question', text });
const idOf = (text: string) => answerIdFor(text);

describe('réponses écrites du coach', () => {
  it.each(Object.keys(STATES))('répond à chaque question proposée, sans trou dans la phrase (%s)', (state) => {
    for (const question of PROPOSED) {
      const out = ask(STATES[state], question);
      expect([question, out?.text]).toEqual([question, expect.any(String)]);
      expect(out!.text).not.toMatch(/null|undefined|NaN| {2}|\.\.|: \./);
      expect(textProblems(out!.text)).toEqual([]);
      // Une action en dernière ligne, sauf quand l'app dit seulement ce qui manque.
      if (!/^Je ne peux pas|^Il te manque.*lever\.$/.test(out!.text)) expect(out!.text).toMatch(/\nAction : [^\n]+\.$/);
    }
  });

  it('reconnaît les questions tapées de même sens', () => {
    const typed: [string, string][] = [
      ['Est ce un problème d’avoir une FC basse ?', 'resting-hr-low'],
      ['Est-ce grave une fréquence cardiaque au repos basse ?', 'resting-hr-low'],
      ['Ma HRV est basse, pourquoi ?', 'hrv-low'],
      ['pourquoi ma variabilité baisse', 'hrv-low'],
      ["Qu'est-ce qui fait baisser ma HRV", 'hrv-causes'],
      ['Comment augmenter ma HRV ?', 'hrv-raise'],
      ['est ce que je dors suffisamment ?', 'sleep-enough'],
      ['Comment mieux dormir ?', 'sleep-improve'],
      ["À quelle heure dois-je me coucher ?", 'bedtime-why'],
      ['Est-ce que je me couche à la même heure ?', 'bedtime-regular'],
      ['Mes horaires de sommeil sont-ils réguliers ?', 'bedtime-regular'],
      ['Combien de sommeil en retard ?', 'sleep-debt'],
      ["C'est quoi la zone 2 ?", 'zone2-what'],
      ['Pourquoi faire de la zone 2 ?', 'zone2-why'],
      ["Est-ce que je m'entraîne trop ?", 'load-high'],
      ['Ma FC au repos est-elle normale ?', 'resting-hr'],
      ['Est-ce que mes protéines suffisent ?', 'protein-enough'],
      ['Mon développé couché stagne', 'strength-stuck'],
      ['Comment mieux récupérer ?', 'recovery-better'],
      ['Comment alléger mon entraînement sans perdre ma forme ?', 'load-ease'],
      ['Mon poids évolue-t-il bien ?', 'weight-direction'],
      ['Suis-je en retard sur mon programme ?', 'program-status'],
      ['C’est quoi ma prochaine séance ?', 'program-next'],
    ];
    expect(typed.map(([t]) => [t, idOf(t)])).toEqual(typed);
  });

  it('coucher régulier : écart, heure habituelle et soir le plus éloigné ; rien avec trop peu de nuits', () => {
    const at = (date: string, minutes: number) => {
      const [y, m, d] = date.split('-').map(Number);
      return new Date(y, m - 1, d - 1, 23, minutes).getTime();
    };
    const nights = series(COACH_TODAY, 7).map((n, k) => ({ ...n, sleep: { ...n.sleep, start: at(n.date, k === 3 ? 150 : 0) } }));
    const text = (list: typeof nights) => ask(full({ nights: list, recap: buildRecap(list, COACH_TODAY) }), 'Mon coucher est-il régulier ?')!.text;
    expect(text(nights)).toMatch(/^Pas vraiment\. Sur les 7 nuits.*2 h 30 d’écart.*vers 23 h\b.*soir, à 1 h 30\./);
    expect(text(nights.map((n) => ({ ...n, sleep: { ...n.sleep, start: at(n.date, 0) } })))).toMatch(/^Oui\. Sur les 7 nuits/);
    expect(text(nights.slice(-3))).toMatch(/^Je ne peux pas encore te répondre/);
  });

  it('laisse au modèle ce qu’une réponse écrite ne couvre pas', () => {
    for (const text of [
      'Pourquoi ai-je une dette de sommeil ?',
      'Ma dette de sommeil joue-t-elle sur ma HRV ?',
      'Pourquoi ma HRV est-elle basse depuis lundi ?',
      'Est-ce que je mange bien ?',
      'Je me réveille souvent, pourquoi ?',
      'Comment progresser en force avec une douleur au genou ?',
      'Que faire demain ?',
    ]) {
      expect([text, idOf(text)]).toEqual([text, null]);
    }
  });

  it('suit les verdicts de l’app', () => {
    const hard = STATES['semaine difficile'];
    expect(ask(hard, 'Ma charge d’entraînement est-elle trop élevée ?')?.text).toBe(
      'Pas encore, mais elle monte : tu t’entraînes 42 % de plus que d’habitude.\nAction : remplace une séance intense par une séance légère.',
    );
    expect(ask(hard, 'Quelles activités comptent en zone 2 ?')?.text).toContain('entre 114 et 133 battements par minute');
    expect(ask(hard, 'Comment ajouter de la zone 2 dans ma semaine ?')?.text).toBe(
      'Il te manque 75 minutes : tu en as fait 45 depuis lundi, pour 120 visées.\nAction : coupe-les en deux sorties de 40 minutes d’ici dimanche soir.',
    );
    expect(ask(hard, 'Comment relancer un exercice qui stagne ?')?.text).toContain('Ton développé couché n’a pas battu son record depuis 6 semaines');
    expect(ask(hard, 'Pourquoi ma HRV est-elle basse ?')?.text).toContain('sous ta norme');
    expect(ask(hard, 'Comment rattraper ma dette de sommeil ?')?.text).toBe(
      'Il te manque 7 h 35 de sommeil sur les 7 dernières nuits. Cela se rattrape sur plusieurs soirs, sans trop avancer ton coucher d’un coup.\nAction : couche-toi vers 22 h 45 ce soir.',
    );
  });

  it('ne dit pas basse une HRV dans la norme, et ne propose rien à corriger', () => {
    const nights = series(COACH_TODAY, 60);
    const ok = full({ nights, recap: buildRecap(nights, COACH_TODAY), load: okLoad(1, 'balanced') });
    expect(ask(ok, 'Pourquoi ma HRV est-elle basse ?')?.text).toMatch(/^Elle n’est pas basse/);
    expect(ask(ok, 'Comment faire remonter ma HRV ?')?.text).toMatch(/^Tu n’as rien à faire remonter/);
  });

  it('ne pousse jamais à s’entraîner davantage pendant une période malade ou blessure', () => {
    const sick = full({ load: okLoad(0.7, 'under'), periods: [{ id: 'p', type: 'sick', start: '2026-11-06', end: null } as never] });
    for (const id of ['load-high', 'load-resume', 'zone2-add', 'zone2-what', 'zone2-why', 'load-keep', 'load-ease'] as const) {
      expect(answerFor(id, sick).text).toContain('Action : attends la fin de ta période');
    }
  });

  it('dit ce qui manque au lieu d’inventer', () => {
    expect(ask(STATES['base vide'], 'Est-ce que je dors assez ?')?.text).toBe(
      'Je ne peux pas encore te répondre : aucune nuit récente enregistrée par le bracelet.',
    );
    expect(ask(STATES['profil incomplet'], 'Ma charge d’entraînement est-elle trop élevée ?')?.text).toContain('indique ton sexe et ta FC max');
  });

  it('refuse les mauvaises réponses du modèle vues sur le téléphone', () => {
    const nights = series(COACH_TODAY, 60);
    const ok = full({ nights, recap: buildRecap(nights, COACH_TODAY) });
    const kinds = (question: string, answer: string) => checkAnswer(answer, ok, { kind: 'question', text: question }).problems.map((p) => p.kind);
    expect(
      kinds('Parle-moi de la zone 2', 'D’accord, d’accord.\nEn zone 2, ce sont les activités de récupération et de préparation mentale qui comptent.\nAction : Prends le temps de te détendre et de méditer chaque soir.'),
    ).toContain('false');
    expect(kinds('Ma HRV va-t-elle bien ?', 'HRV est en baisse, il faut ajuster l’intensité.\nAction : allège une séance.')).toContain('contradiction');
    expect(kinds('Ma HRV va-t-elle bien ?', 'Ta HRV est dans ta norme.\nAction : augmente progressivement la variété et l’intensité de ton entraînement.')).toContain('false');
    expect(kinds('Et mon sommeil ?', 'Le sommeil aide à récupérer.\nAction : repose-toi en suivant les recommandations de l’app.')).toContain('hollow');
    // Une bonne réponse passe.
    expect(kinds('Ma HRV va-t-elle bien ?', 'Oui, ta HRV est dans ta norme et n’est pas basse.\nAction : garde des journées légères entre tes séances intenses.')).toEqual([]);
  });

  it('donne au modèle une fiche par sujet pour une question tapée, sans chiffre', () => {
    const msg = buildUserMessage(STATES['semaine difficile'], { kind: 'question', text: 'Parle-moi de la zone 2' });
    expect(msg).toContain('À savoir (écrit par l\'app');
    expect(msg).toContain('vélo tranquille');
  });

  it('programme : objectif, phase et prochaine séance écrits par l’app ; rien sans programme', () => {
    const line = (ctx: CoachContext) => ctx.sections.find((x) => x.key === 'program')?.line;
    expect(line(STATES['programme en cours'])).toMatch(/objectif « Sommet fictif ».*phase \S+.*semaine 5 sur.*prochaine séance/);
    expect(line(STATES['programme en pause'])).toContain('rien n’est compté en retard');
    expect(line(STATES['semaine difficile'])).toBeUndefined();
    expect(ask(STATES['semaine difficile'], 'Où en est mon programme ?')?.text).toContain('aucun programme en cours');
  });
});
