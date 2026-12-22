import { COACH_EFFORT_TARGET, COACH_EXPERIMENTS, coachInputs } from './__fixtures__/coach';
import { buildCoachContext } from './coachContext';
import { appAnswer, buildUserMessage, focusSections, isOpenQuestion } from './coachPrompt';
import { asksForValue, exchangesByDay, normalizeQuestion, questionTask, suggestedQuestions, visibleExchanges, type CoachExchange } from './coachQuestions';
import { SETTINGS } from './settings';

describe('questions libres du coach', () => {
  it('suggère d’abord des questions sur ce qui coince', () => {
    // Semaine fictive : charge en hausse, sommeil court, protéines sous la cible.
    expect(suggestedQuestions(buildCoachContext(coachInputs()))).toEqual([
      'Ma charge d’entraînement est-elle trop élevée ?',
      'Comment améliorer mon sommeil ?',
      'Est-ce que je mange assez de protéines ?',
    ]);
  });

  it('complète avec des questions générales quand rien ne coince', () => {
    const good = buildCoachContext(
      coachInputs({
        nights: coachInputs().nights.map((n) => ({ ...n, asleepMinutes: 480 })),
        load: { state: 'ok', acute: 50, chronic: 50, ratio: 1, status: 'balanced', sessions7d: 4, sessionsWithoutHr: 0, estimated7d: 0 },
        week: { weekStart: '2026-11-02', sessions: 4, sessionsTarget: 4, zone2Minutes: 130, zone2Target: 120, zone2Reached: true },
        nutrition: { ...coachInputs().nutrition!, proteinDaysBelow: 1 },
        strength: [],
      }),
    );
    const s = suggestedQuestions(good);
    expect(s).toHaveLength(SETTINGS.coach.questions.maxSuggestions);
    expect(s).toContain('Est-ce que je récupère bien ?');
  });

  it('propose des relances sur le sujet de la dernière question, sans reproposer une question posée', () => {
    const ctx = buildCoachContext(coachInputs());
    const exchange = (question: string, createdMs: number): CoachExchange => ({
      id: `${createdMs}`,
      createdMs,
      question,
      answer: 'R',
      facts: [],
      kind: 'answer',
    });
    const afterSleep = suggestedQuestions(ctx, [exchange('Comment améliorer mon sommeil ?', 1)]);
    expect(afterSleep[0]).toBe('Comment mieux dormir les jours d’entraînement ?');
    expect(afterSleep).not.toContain('Comment améliorer mon sommeil ?');
    // La relance suit la question la plus récente.
    const afterFood = suggestedQuestions(ctx, [exchange('Comment améliorer mon sommeil ?', 1), exchange('Est-ce que je mange bien ?', 2)]);
    expect(afterFood[0]).toBe('Comment répartir mes protéines dans la journée ?');
    expect(afterFood).toHaveLength(SETTINGS.coach.questions.maxSuggestions);
  });

  it('oriente chaque question suggérée vers la bonne rubrique', () => {
    for (const [section, question] of Object.entries(SETTINGS.coach.questions.bySection)) {
      expect(focusSections({ kind: 'question', text: question })).toContain(section);
    }
  });

  it('reconnaît le sujet des questions écrites au clavier', () => {
    expect(focusSections({ kind: 'question', text: 'Est ce que je dors bien?' })).toContain('sleep');
    expect(focusSections({ kind: 'question', text: 'Je me réveille souvent, pourquoi ?' })).toContain('sleep');
    expect(focusSections({ kind: 'question', text: 'Est-ce que je mange bien ?' })).toContain('nutrition');
  });

  it('répond sans le modèle aux questions hors des sujets suivis', () => {
    // Lot 5e : une expérience en cours et une cible d'effort, pour les questions proposées sur ces sujets.
    const ctx = buildCoachContext(coachInputs({ experiments: COACH_EXPERIMENTS, effortTarget: COACH_EFFORT_TARGET }));
    const ask = (text: string) => appAnswer(ctx, { kind: 'question', text });
    expect(ask('Quel est mon tour de cou ?')).toEqual({ text: SETTINGS.coach.questions.outOfScope, facts: [] });
    expect(ask('Que faire demain ?')).toBeNull(); // question générale : le modèle répond
    expect(ask('Comment je vais en ce moment ?')).toBeNull();
    // Aucune question proposée par l'app n'est refusée.
    const proposed = [
      ...Object.values(SETTINGS.coach.questions.bySection),
      ...SETTINGS.coach.questions.general,
      ...Object.values(SETTINGS.coach.questions.followUps).flat(),
    ];
    // Seule la question sur la dette de sommeil reçoit une réponse de l'app, sans le modèle.
    expect(proposed.filter((q) => ask(q) !== null)).toEqual(['Comment rattraper ma dette de sommeil ?']);
  });

  it('dit ce qui manque quand la rubrique de la question n’a pas de verdict', () => {
    const noWeight = buildCoachContext(
      coachInputs({ nutrition: { ...coachInputs().nutrition!, protein: { value: 110, target: null, fraction: null, reached: null } } }),
    );
    const out = appAnswer(noWeight, { kind: 'question', text: 'Est-ce que je mange bien ?' });
    expect(out?.text).toBe('Je ne peux pas encore te répondre : il faut une pesée récente pour calculer ta cible de protéines.');
    expect(out?.facts[0]).toContain('cible de protéines non calculable');
    const noStrength = buildCoachContext(coachInputs({ strength: [] }));
    expect(appAnswer(noStrength, { kind: 'question', text: 'Comment progresser en force ?' })?.text).toContain('onglet Sport');
    expect(appAnswer(noStrength, { kind: 'weekly' })).toBeNull();
  });

  it('répond elle-même aux questions sur la dette de sommeil', () => {
    const withPrep = (debtMinutes: number | null, bedMinutes: number | null, limited = false) => {
      const ctx = buildCoachContext(coachInputs());
      const sections = ctx.sections.map((s) =>
        s.key === 'sleepPrep'
          ? { ...s, available: true, line: 'préparation', missing: undefined, values: { debtMinutes, debtNights: 7, bedMinutes, bedtimeLimited: limited } }
          : s,
      );
      return (text: string) => appAnswer({ ...ctx, sections }, { kind: 'question', text });
    };

    const limited = withPrep(201, 22 * 60 + 50, true);
    expect(limited('Comment rattraper ma dette de sommeil ?')).toEqual({
      text: 'Il te manque 3 h 21 de sommeil sur les 7 dernières nuits. Couche-toi vers 22 h 50 ce soir. Plus tôt, ton coucher deviendrait irrégulier : le reste se rattrape les soirs suivants.',
      facts: ['préparation'],
    });
    expect(limited('Combien de sommeil en retard ?')?.text).toContain('3 h 21');
    // Restent au modèle : la cause, un autre sujet, l'heure de coucher seule.
    expect(limited('Pourquoi ai-je une dette de sommeil ?')).toBeNull();
    expect(limited('Ma dette de sommeil joue-t-elle sur ma HRV ?')).toBeNull();
    expect(limited('Pourquoi cette heure de coucher ?')).toBeNull();

    expect(withPrep(0, 22 * 60)('Ai-je une dette de sommeil ?')?.text).toBe(
      'Tu n’as pas de dette de sommeil sur les 7 dernières nuits. Pour que ça dure, couche-toi vers 22 h ce soir.',
    );
    expect(withPrep(60, null)('Ai-je une dette de sommeil ?')?.text).toContain('pas encore d’heure');
    expect(withPrep(null, 22 * 60)('Ai-je une dette de sommeil ?')?.text).toContain('il manque des nuits mesurées');
  });

  it('nettoie la question et limite sa longueur', () => {
    expect(normalizeQuestion('   ')).toBeNull();
    expect(normalizeQuestion('  Est-ce   que je dors\nassez ? ')).toBe('Est-ce que je dors assez ?');
    expect(normalizeQuestion('a'.repeat(500))).toHaveLength(SETTINGS.coach.questions.maxLength);
  });

  const at = (day: number, hour: number) => new Date(2026, 11, day, hour).getTime();
  const ex = (id: string, createdMs: number): CoachExchange => ({ id, createdMs, question: id, answer: 'R', facts: [], kind: 'answer' });

  it('affiche les échanges du jour, du plus ancien au plus récent (lot 5b)', () => {
    const all = [ex('aujourdhui-2', at(2, 18)), ex('hier', at(1, 9)), ex('aujourdhui-1', at(2, 8))];
    expect(visibleExchanges(all, '2026-12-02').map((e) => e.id)).toEqual(['aujourdhui-1', 'aujourdhui-2']);
  });

  it('sans échange aujourd’hui, les 5 derniers', () => {
    const all = Array.from({ length: 8 }, (_, i) => ex(`q${i}`, at(1, i + 8)));
    const shown = visibleExchanges(all, '2026-12-02');
    expect(shown).toHaveLength(SETTINGS.coach.questions.fallbackShown);
    expect(shown.map((e) => e.id)).toEqual(['q3', 'q4', 'q5', 'q6', 'q7']);
  });

  it('conversations précédentes : groupées par jour, le plus récent d’abord', () => {
    const groups = exchangesByDay([ex('a', at(1, 9)), ex('b', at(2, 9)), ex('c', at(1, 20))]);
    expect(groups.map((g) => [g.day, g.exchanges.map((e) => e.id)])).toEqual([
      ['2026-12-02', ['b']],
      ['2026-12-01', ['a', 'c']],
    ]);
  });

  it('reconnaît une question qui demande une valeur (chiffres affichés ouverts)', () => {
    expect(asksForValue('À combien est ma dette de sommeil ?')).toBe(true);
    expect(asksForValue('Quelle est ma FC au repos ?')).toBe(true);
    expect(asksForValue('Est-ce que je dors assez ?')).toBe(false);
    expect(asksForValue('Comment améliorer mon sommeil ?')).toBe(false);
  });
});

describe('questions : verdicts, questions ouvertes et relances (décembre 2026)', () => {
  // Semaine fictive : charge en baisse, sommeil court, zone 2 manquante, rien qui ait marché.
  const base = coachInputs();
  const under = buildCoachContext(
    coachInputs({
      load: { ...base.load!, ratio: 0.6, status: 'under', sessions7d: 1 } as typeof base.load,
      nutrition: { ...base.nutrition!, proteinDaysBelow: 1, proteinDaysKnown: 2 },
      week: { ...base.week!, sessions: 1, zone2Minutes: 0, zone2Reached: false },
      strength: base.strength!.map((x) => ({ ...x, trend: 'steady' as const })),
    }),
  );
  const loadQuestion = 'Ma charge d’entraînement est-elle trop élevée ?';

  it('reconnaît les questions ouvertes, même tapées avec une apostrophe droite', () => {
    expect(isOpenQuestion('Comment alléger ma semaine ?')).toBe(true);
    expect(isOpenQuestion("Qu'est-ce qui fait baisser ma HRV ?")).toBe(true);
    expect(isOpenQuestion('D’où vient ma cible d’effort ?')).toBe(true);
    expect(isOpenQuestion(loadQuestion)).toBe(false);
    expect(isOpenQuestion('Est-ce que je récupère bien ?')).toBe(false);
  });

  it('donne au modèle les verdicts et les raisons des rubriques de la question', () => {
    const task = questionTask(under, loadQuestion);
    expect(task.stuck).toContain('ta charge d’entraînement baisse');
    expect(task.worked).toEqual([]);
    const msg = buildUserMessage(under, task);
    expect(msg).toContain("Ce qui coince (décidé par l'app) : ta charge d’entraînement baisse");
    expect(msg).toContain("Pourquoi c'est important (écrit par l'app) : une charge plus basse que d’habitude");
    expect(msg).toContain('réponse directe (oui, non ou en partie)');
    expect(msg).toContain('Ce qui coince n’est jamais présenté comme positif.');
  });

  it('question ouverte : pas de oui ni de non demandé', () => {
    const msg = buildUserMessage(under, questionTask(under, 'Comment améliorer mon sommeil ?'));
    expect(msg).toContain('sans commencer par oui ni non');
    expect(msg).not.toContain('(oui, non ou en partie)');
  });

  it('propose les questions et relances qui suivent le verdict de la charge', () => {
    expect(suggestedQuestions(under)[0]).toBe('Comment reprendre l’entraînement progressivement ?');
    const asked: CoachExchange[] = [{ id: '1', createdMs: 1, question: loadQuestion, answer: 'x', facts: [], kind: 'answer' }];
    expect(suggestedQuestions(under, asked)[0]).toBe('Comment garder ma forme quand je m’entraîne moins ?');
    expect(suggestedQuestions(under, asked)).not.toContain('Comment alléger ma semaine sans perdre en forme ?');
    // Charge en hausse : la relance « alléger » reste proposée.
    expect(suggestedQuestions(buildCoachContext(coachInputs()), asked)[0]).toBe('Comment alléger ma semaine sans perdre en forme ?');
  });
});
