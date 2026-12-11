// Coach et lot 5e (étape 4) : expériences et cible d'effort dans le résumé, « Pourquoi ? » d'un résultat
// d'expérience, questions sur ces sujets, contrôle « preuve / blessure ». Modèle simulé, données fictives.

import { coachInputs } from './__fixtures__/coach';
import { experiment } from './__fixtures__/experiments';
import { buildCoachContext, type SectionKey } from './coachContext';
import {
  coachExperiments,
  experimentFacts,
  experimentResearch,
  experimentsLine,
  hasExperimentWhy,
  type CoachExperiments,
} from './coachExperiments';
import { checkAnswer } from './coachGuard';
import { appAnswer, buildUserMessage, factLines, focusSections, type CoachTask } from './coachPrompt';
import { runCoach, type CoachModel } from './coachRun';
import type { EffortTarget } from './effortTarget';
import type { Experiment, ExperimentResult, Progress, RemovedCounts } from './experiments';
import { SETTINGS } from './settings';
import { EXPERIMENTS } from './texts/experiments';

type Computed = Extract<ExperimentResult, { status: 'computed' }>;
const NONE: RemovedCounts = { 'not-followed': 0, unknown: 0, period: 0, 'no-session': 0, 'no-measure': 0 };

function computed(patch: Partial<Computed> = {}): Computed {
  return {
    status: 'computed',
    metric: 'sleep',
    effect: -25,
    withMean: -15,
    withoutMean: 10,
    low: -40,
    high: -10,
    p: 0.01,
    minEffect: 15,
    certainty: 'strong',
    unexpected: false,
    fragile: false,
    withDays: 10,
    withoutDays: 9,
    removed: { ...NONE, 'not-followed': 1 },
    info: [],
    ...patch,
  };
}

const finished = (id: string, end: string, result: ExperimentResult | null, status: Experiment['status'] = 'finished'): Experiment =>
  experiment('caffeine', { id, end, status, result });

function progress(patch: Partial<Progress['schedule']> = {}): Progress {
  return {
    schedule: {
      days: [],
      todayArm: 'with',
      assigned: 8,
      total: 20,
      allAssigned: false,
      lastAssigned: null,
      paused: false,
      pauseDays: 0,
      longPause: false,
      ...patch,
    },
    evaluations: [],
    withDays: 4,
    withoutDays: 3,
    removed: { ...NONE, unknown: 1 },
    complete: false,
  };
}

function fakeModel(answers: string[]): CoachModel & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    async generate(_system, user, _max, onText) {
      calls.push(user);
      const text = answers[calls.length - 1] ?? '';
      onText(text);
      return { text, stopped: false };
    },
  };
}

const sectionOf = (key: SectionKey, inputs = coachInputs()) => buildCoachContext(inputs).sections.find((s) => s.key === key)!;

describe('expériences données au coach', () => {
  it('résultats terminés : seulement ceux qui concluent, les plus récents d’abord, au plus 3', () => {
    const list = [
      finished('a', '2026-09-01', computed()),
      finished('b', '2026-10-01', computed({ certainty: 'no-effect' })),
      finished('c', '2026-10-15', computed({ certainty: 'inconclusive' })),
      finished('d', '2026-11-01', { status: 'not-enough', withDays: 3, withoutDays: 4, removed: NONE }),
      finished('e', '2026-11-05', null, 'stopped'),
      finished('f', '2026-11-10', computed({ certainty: 'probable' })),
      finished('g', '2026-08-01', computed()),
    ];
    const x = coachExperiments(list, null);
    expect(x.finished.map((f) => f.end)).toEqual(['2026-11-10', '2026-10-01', '2026-09-01']);
    expect(x.running).toBeNull();
  });

  it('expérience en cours : comptages seulement, jamais l’effet', () => {
    const running = experiment('caffeine');
    const x = coachExperiments([running], { experiment: running, progress: progress() });
    expect(x.running).toEqual({ kind: 'caffeine', hour: 14, day: 8, total: 20, withDays: 4, withoutDays: 3, removed: 1, paused: false });
    const line = experimentsLine(x)!;
    expect(line).toBe(
      'en cours : « Heure limite de la caféine · 14 h », jour 8 sur 20, jours valables : 4 avec et 3 sans, 1 jour retiré ; l’effet n’est calculé qu’à la fin',
    );
    expect(line).not.toMatch(/effet de|min de (plus|moins)|net|probable/);
  });

  it('pause pendant une période', () => {
    const running = experiment('alcohol');
    const x = coachExperiments([running], { experiment: running, progress: progress({ paused: true }) });
    expect(experimentsLine(x)).toContain('en pause pendant une période');
  });

  it('résultat terminé : constat, fourchette et certitude écrits par l’app', () => {
    const x: CoachExperiments = { running: null, finished: [{ kind: 'caffeine', hour: 14, end: '2026-11-10', result: computed() }] };
    const line = experimentsLine(x)!;
    expect(line).toMatch(/^terminée le 2026-11-10, « Heure limite de la caféine · 14 h » : /);
    expect(line).toContain('25 min de moins');
    expect(line).toContain('C’est net sur tes données');
    expect(line).not.toContain('*');
  });

  it('rien à dire : rubrique non disponible, l’app répond elle-même aux questions', () => {
    const s = sectionOf('experiments', coachInputs({ experiments: coachExperiments([], null) }));
    expect(s.available).toBe(false);
    const ctx = buildCoachContext(coachInputs());
    expect(appAnswer(ctx, { kind: 'question', text: 'Que dit mon expérience ?' })?.text).toBe(
      `Je ne peux pas encore te répondre : ${SETTINGS.coach.questions.missing.experiments}.`,
    );
  });

  it('le bilan de la semaine reçoit la rubrique, sans la classer en réussite ni en échec', () => {
    expect(SETTINGS.coach.generation.weeklySections).toContain('experiments');
    expect(SETTINGS.coach.generation.weeklySections).not.toContain('effortTarget');
    expect(SETTINGS.coach.weekly.rules.some((r) => r.section === 'experiments')).toBe(false);
  });
});

describe('« Pourquoi ? » d’un résultat d’expérience', () => {
  it('seulement pour une expérience terminée avec un résultat calculé', () => {
    expect(hasExperimentWhy({ status: 'finished', result: computed({ certainty: 'inconclusive' }) })).toBe(true);
    expect(hasExperimentWhy({ status: 'finished', result: { status: 'not-enough', withDays: 3, withoutDays: 4, removed: NONE } })).toBe(false);
    expect(hasExperimentWhy({ status: 'stopped', result: null })).toBe(false);
  });

  it('faits en texte nu, avec les mentions « inattendu » et « fragile »', () => {
    const facts = experimentFacts('caffeine', 14, computed({ unexpected: true, fragile: true }));
    expect(facts.some((f) => f.includes('*'))).toBe(false);
    expect(facts.join(' ')).toContain('Contraire à ce que dit la recherche');
    expect(facts.join(' ')).toContain('Résultat fragile');
  });

  it('recherche sans chiffre ; explication du hasard seulement pour un résultat inattendu', () => {
    for (const kind of SETTINGS.experiments.kinds) {
      expect(experimentResearch(kind, true)).not.toMatch(/\d/);
      expect(experimentResearch(kind, false)).toBe(EXPERIMENTS.research(kind));
    }
    expect(experimentResearch('alcohol', true)).toContain('hasard du calendrier');
  });

  it('demande adaptée : un résultat d’expérience vaut pour moi et n’est pas une preuve', async () => {
    const ctx = buildCoachContext(coachInputs());
    const task: CoachTask = {
      kind: 'why-insight',
      experiment: true,
      facts: experimentFacts('caffeine', 14, computed()),
      research: experimentResearch('caffeine', false),
    };
    const message = buildUserMessage(ctx, task);
    expect(message).toContain('résultat de mon expérience');
    expect(message).toContain('n’est pas une preuve'.replace('’', "'"));
    expect(message).not.toContain('un lien n’est pas une preuve de cause'.replace('’', "'"));
    expect(factLines(ctx, task)).toEqual(task.facts);

    const model = fakeModel([
      'Le café de l’après-midi reste actif longtemps et raccourcit ta nuit. C’est prouvé chez toi.\nAction : garde le café avant l’heure testée.',
    ]);
    const outcome = await runCoach(model, ctx, task, () => undefined);
    expect(outcome.text).not.toContain('prouvé');
    expect(outcome.text).toContain('Action');
  });
});

describe('cible d’effort dans le résumé', () => {
  const ok: Extract<EffortTarget, { state: 'ok' }> = {
    state: 'ok',
    low: 60,
    high: 90,
    done: 35,
    minutesLow: 50,
    minutesHigh: 75,
    progress: 'below',
    band: 'high',
    score: 80,
    capped: false,
    gaugeMax: 120,
    detail: { base: 60.4, acuteYesterday: 60, factors: [1, 1.5], cap: 170, rawLow: 60.4, rawHigh: 90.6, rawDone: 35, perModerateMinute: 1.2 },
  };

  it('fourchette, minutes, déjà fait, tranche du score, base ; repère de prudence', () => {
    const s = sectionOf('effortTarget', coachInputs({ effortTarget: ok }));
    expect(s.line).toBe(
      'Cible d’effort du jour : entre 60 et 90 de charge aujourd’hui, environ 50 à 75 min d’effort modéré, déjà fait aujourd’hui : 35, récupération bonne ce matin (score 80 sur 100), calculée d’après ta charge habituelle de 60 par jour, c’est un repère de prudence, pas une promesse de résultat.',
    );
    expect(s.line).not.toMatch(/bless|objectif|(^|[^a-zà-ÿ])ratios?\b/i);
  });

  it('plafond, fourchette atteinte, semaine déjà chargée', () => {
    expect(sectionOf('effortTarget', coachInputs({ effortTarget: { ...ok, capped: true } })).line).toContain('pour éviter une hausse brutale');
    expect(sectionOf('effortTarget', coachInputs({ effortTarget: { ...ok, progress: 'within' } })).line).toContain('tu es dans ta fourchette');
    expect(sectionOf('effortTarget', coachInputs({ effortTarget: { ...ok, low: 0, high: 0, capped: true } })).line).toContain(
      'repos ou effort très léger aujourd’hui',
    );
  });

  it('pas de cible : la raison, et l’app répond elle-même aux questions sur la cible', () => {
    const inputs = coachInputs({ effortTarget: { state: 'calibrating', days: 12, required: 28 } });
    const s = sectionOf('effortTarget', inputs);
    expect(s.missing).toBe('pas de cible avant 28 jours de données (12 sur 28 pour l’instant)');
    expect(appAnswer(buildCoachContext(inputs), { kind: 'question', text: 'D’où vient ma cible d’effort ?' })?.text).toBe(
      'Je ne peux pas encore te répondre : pas de cible avant 28 jours de données (12 sur 28 pour l’instant).',
    );
  });

  it('questions : la cible et les expériences passent avant la charge et la caféine', () => {
    expect(focusSections({ kind: 'question', text: 'Puis-je m’entraîner plus que ma cible d’effort ?' })[0]).toBe('effortTarget');
    expect(focusSections({ kind: 'question', text: 'Que dit mon expérience sur la caféine ?' })[0]).toBe('experiments');
  });
});

describe('contrôle « preuve / blessure » (F11, fiche L17)', () => {
  const ctx = buildCoachContext(coachInputs());
  const kinds = (answer: string, context = ctx) => checkAnswer(answer, context, null).problems.map((p) => p.kind);

  it('retire un résultat présenté comme prouvé, garde la négation', () => {
    expect(kinds('Ton expérience a prouvé que le café gêne ta nuit.')).toContain('overclaim');
    expect(kinds('C’est démontré chez toi.')).toContain('overclaim');
    expect(kinds('Ce n’est pas prouvé, mais ça vaut pour toi sur cette période.')).not.toContain('overclaim');
  });

  it('retire toute mention de blessure, sauf si le résumé en parle (période « Blessure »)', () => {
    expect(kinds('Rester sous ta cible évite les blessures.')).toContain('overclaim');
    const injured = buildCoachContext(coachInputs({ periods: [{ id: 'p', type: 'injury', start: '2026-11-01', end: null }] }));
    expect(kinds('Ménage ta zone blessée.', injured)).not.toContain('overclaim');
  });

  it('une phrase retirée laisse le reste de la réponse', () => {
    const r = checkAnswer('Ta récupération baisse.\nRester sous ta cible évite les blessures.\nAction : allège ta séance.', ctx, null);
    expect(r.text).not.toContain('blessure');
    expect(r.removed.map((x) => x.problem.kind)).toEqual(['overclaim']);
  });
});
