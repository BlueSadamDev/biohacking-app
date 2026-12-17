import { coachInputs } from './__fixtures__/coach';
import { buildCoachContext } from './coachContext';
import { checkAnswer, describeProblem, dropMetaSentences, sanitize } from './coachGuard';
import { SETTINGS } from './settings';

// Résumé fictif : protéines sous la cible, sommeil sous la durée visée, HRV sous la plage,
// charge en hausse, zone 2 sous la cible, récupération en baisse, aucune alerte qui persiste.
const ctx = buildCoachContext(coachInputs());
const kinds = (answer: string, task: Parameters<typeof checkAnswer>[2] = null) =>
  checkAnswer(answer, ctx, task).problems.map((p) => p.kind);

describe('contrôle du conseil du coach', () => {
  it('accepte un conseil fidèle au constat, sans chiffre', () => {
    const r = checkAnswer('Tes protéines restent sous la cible.\nAction : ajoute une portion de protéines au déjeuner.', ctx);
    expect(r.ok).toBe(true);
  });

  it('refuse tout chiffre : le constat chiffré est écrit par l’app', () => {
    const r = checkAnswer('Vise 7 à 8 h de sommeil.', ctx);
    expect(r.ok).toBe(false);
    expect(r.problems[0]).toEqual({ kind: 'number', numbers: [7, 8] });
  });

  it('accepte les noms qui contiennent un chiffre et les numéros de liste', () => {
    expect(checkAnswer('Ajoute une sortie en zone 2 et vérifie ton 1RM.', ctx).ok).toBe(true);
    expect(checkAnswer('1. Couche-toi plus tôt.\n2. Allège la charge.', ctx, { kind: 'weekly' }).ok).toBe(true);
  });

  it('retire une phrase qui redit presque la précédente, pas une action qui reprend l’explication', () => {
    const repeated =
      'Pour la suite, tu te coucheras un peu plus tôt et tu coucheras plus longtemps pour ta récupération. ' +
      'Tu te coucheras également plus tôt pour favoriser une meilleure récupération.';
    const r = checkAnswer(repeated, ctx);
    expect(r.removed.map((x) => x.problem.kind)).toEqual(['repeat']);
    expect(r.text).not.toContain('également');
    // Deux phrases sur des sujets différents : gardées.
    expect(checkAnswer('Ton sommeil reste court. Ta charge d’entraînement augmente vite.', ctx).removed).toEqual([]);
    // L'action peut reprendre les mots de l'explication.
    const withAction = checkAnswer('Ton sommeil reste sous la durée visée.\nAction : couche-toi plus tôt pour allonger ton sommeil.', ctx);
    expect(withAction.removed).toEqual([]);
  });

  it('refuse une charge en hausse présentée comme positive (banc d’essai Gemma 4 E2B, décembre 2026)', () => {
    expect(kinds('Ta charge d’entraînement augmente, ce qui est positif, mais ton sommeil reste insuffisant.')).toContain('contradiction');
  });

  it('banc d’essai de décembre 2026 : objectif accepté, charge en baisse dite équilibrée refusée, consigne recopiée retirée', () => {
    // « Priorise un sommeil suffisant » est un objectif, pas un verdict contredit.
    expect(checkAnswer('Ton sommeil reste court.\nAction : priorise un sommeil suffisant chaque nuit.', ctx).ok).toBe(true);
    const base = coachInputs();
    const under = buildCoachContext(coachInputs({ load: { ...base.load!, ratio: 0.6, status: 'under' } as typeof base.load }));
    expect(checkAnswer('Tu as réussi à maintenir une charge d’entraînement équilibrée.', under).problems.map((p) => p.kind)).toContain('contradiction');
    expect(checkAnswer('Ta charge d’entraînement a baissé, c’est normal.', under).problems.map((p) => p.kind)).toContain('contradiction');
    const leak = checkAnswer('Ton sommeil reste court. Elles visent ce qui coince.\nAction : couche-toi plus tôt.', ctx);
    expect(leak.removed.map((r) => r.problem.kind)).toEqual(['meta']);
  });

  it('questions (décembre 2026) : « Oui. » retiré d’une question ouverte, action obligatoire, action sur la même ligne gardée', () => {
    const open = { kind: 'question' as const, text: 'Comment alléger ma semaine ?' };
    const r = checkAnswer('Oui. Allège ta séance la plus intense.\nAction : remplace une séance intense par de la mobilité.', ctx, open);
    expect(r.ok).toBe(true);
    expect(r.text.startsWith('Allège')).toBe(true);
    expect(kinds('Ta charge d’entraînement augmente vite.', open)).toContain('no-action');
    const closed = { kind: 'question' as const, text: 'Ma charge d’entraînement est-elle trop élevée ?' };
    const inline = checkAnswer('Oui, ta charge d’entraînement augmente vite. Action : allège ta charge d’entraînement demain.', ctx, closed);
    expect(inline.ok).toBe(true);
    expect(inline.text).toContain('Action : allège');
  });

  it('refuse un verdict contredit', () => {
    expect(kinds('Tu as une bonne base nutritionnelle, continue.')).toContain('contradiction');
    expect(kinds('Tu es proche de ta cible en protéines.')).toContain('contradiction');
    expect(kinds('Tu manges assez de protéines.')).toContain('contradiction');
    expect(kinds('Ton sommeil est bon cette semaine.')).toContain('contradiction');
    expect(kinds('Ta HRV est stable.')).toContain('contradiction');
    expect(kinds('Ta charge est normale.')).toContain('contradiction');
    expect(kinds("Ta charge d'entraînement est en hausse, ce qui est positif.")).toContain('contradiction');
    expect(kinds('Ta récupération est bonne.')).toContain('contradiction');
  });

  it('ne confond pas une négation avec une contradiction', () => {
    expect(checkAnswer('Tu ne manges pas assez de protéines.', ctx).ok).toBe(true);
    expect(checkAnswer("Tu n'as pas assez dormi cette semaine.", ctx).ok).toBe(true);
    expect(checkAnswer("Tu n'es pas encore dans la cible de protéines.", ctx).ok).toBe(true);
  });

  it("n'applique un verdict que s'il est vrai dans le résumé", () => {
    const reached = buildCoachContext(
      coachInputs({
        nutrition: { ...coachInputs().nutrition!, protein: { value: 140, target: 140, fraction: 1, reached: true } },
      }),
    );
    expect(checkAnswer('Tu manges assez de protéines.', reached).ok).toBe(true);
  });

  it('refuse le vocabulaire de diagnostic, sauf s’il vient déjà du résumé', () => {
    expect(kinds('Tu as peut-être une infection.')).toContain('diagnosis');
    const withIllnessAlert = buildCoachContext(
      coachInputs({ alerts: [{ ...coachInputs().alerts[0], title: 'Possible début de maladie ou stress' }] }),
    );
    expect(checkAnswer("L'alerte signale un possible début de maladie ou stress : lève le pied.", withIllnessAlert).ok).toBe(true);
  });

  it("refuse « consulte un professionnel » sans alerte qui persiste, l'accepte sinon", () => {
    expect(kinds('Consulte un professionnel si besoin.')).toContain('referral');
    const persistent = buildCoachContext(coachInputs({ alerts: [{ ...coachInputs().alerts[0], persistent: true }] }));
    expect(checkAnswer('Cette alerte revient souvent : consulte un médecin.', persistent).ok).toBe(true);
  });

  it('garde les 2 premières actions du bilan, refuse s’il en manque', () => {
    const three = 'Semaine chargée.\nAction n°1 : dors plus.\nAction n°2 : allège la charge.\nAction n°3 : surveille ta charge.';
    const r = checkAnswer(three, ctx, { kind: 'weekly' });
    expect(r.ok).toBe(true);
    expect(r.text).toBe('Semaine chargée.\nAction n°1 : dors plus.\nAction n°2 : allège la charge.');
    expect(r.removed.map((x) => x.problem.kind)).toEqual(['action-count']);
    expect(kinds('Semaine chargée.\n1. Dors plus.', { kind: 'weekly' })).toEqual(['action-count']);
    expect(kinds(three)).toEqual([]);
  });

  it('refuse « je ne sais pas » dans le bilan, pas dans une question', () => {
    const answer = 'Je ne sais pas si une autre intervention est nécessaire.\n1. Dors plus.\n2. Allège la charge.';
    expect(kinds(answer, { kind: 'weekly' })).toEqual(['unsure']);
    expect(kinds('Je ne sais pas : l’app ne suit pas ce point.')).toEqual([]);
  });

  it('retire les phrases qui commentent le résumé, et ne refuse que s’il ne reste rien', () => {
    const r = checkAnswer('Ce constat montre que tu as bien suivi. Tes protéines restent sous la cible.\nAction : ajoute des œufs au petit-déjeuner.', ctx);
    expect(r.ok).toBe(true);
    expect(r.text).toBe('Tes protéines restent sous la cible.\nAction : ajoute des œufs au petit-déjeuner.');
    expect(dropMetaSentences('Les données sont floues.').removed).toBe('données');
    expect(kinds('Le tableau semble un peu désordonné.')).toEqual(['meta']);
    // La raison donnée au modèle ne répète pas le mot fautif.
    expect(describeProblem({ kind: 'meta', text: 'constat' })).not.toContain('constat');
  });

  it('refuse les notions non mesurées', () => {
    expect(kinds('Tu dors un peu moins, mais la qualité reste bonne.')).toContain('unmeasured');
  });

  it('refuse une réponse à la première personne, accepte « je ne peux pas encore le dire »', () => {
    expect(kinds('Non, je dors moins que prévu.\nAction : couche-toi plus tôt.')).toContain('first-person');
    expect(kinds('C’est important pour ma récupération.')).toContain('first-person');
    expect(kinds('Je ne peux pas encore le dire : il faut une pesée récente.\nAction : pèse-toi demain matin.')).toEqual([]);
  });

  it('accepte un sujet voisin de la question (contrôle désactivé dans les réglages)', () => {
    const food = { kind: 'question' as const, text: 'Est-ce que je mange bien ?' };
    expect(kinds('Non, tu dors moins que la durée visée.\nAction : couche-toi plus tôt.', food)).toEqual([]);
  });

  it('refuse une réponse hors du sujet de la question quand le contrôle est actif', () => {
    const strict = { ...SETTINGS, coach: { ...SETTINGS.coach, guard: { ...SETTINGS.coach.guard, policy: { ...SETTINGS.coach.guard.policy, 'off-topic': 'reject' as const } } } };
    const kinds = (answer: string, task: Parameters<typeof checkAnswer>[2]) =>
      checkAnswer(answer, ctx, task, strict).problems.map((p) => p.kind);
    const food = { kind: 'question' as const, text: 'Est-ce que je mange bien ?' };
    expect(kinds('Non, tu dors moins que la durée visée.\nAction : couche-toi plus tôt.', food)).toEqual(['off-topic']);
    expect(kinds('Tes protéines restent sous la cible.\nAction : ajoute une portion de protéines au déjeuner.', food)).toEqual([]);
    // Sujet lié : les protéines comptent pour la force.
    const strength = { kind: 'question' as const, text: 'Comment progresser en force ?' };
    expect(kinds('Tes protéines restent sous la cible.\nAction : ajoute une portion de protéines au dîner.', strength)).toEqual([]);
    expect(kinds('Tu dors moins que la durée visée.\nAction : couche-toi plus tôt.', strength)).toEqual(['off-topic']);
    // Question sans sujet reconnu : pas de contrôle du sujet.
    expect(kinds('Tu récupères moins bien.\nAction : allège ta séance.', { kind: 'question', text: 'Que faire demain ?' })).toEqual([]);
  });

  it('accepte le vouvoiement (question de style)', () => {
    expect(checkAnswer('Action : augmentez votre apport en protéines.', ctx).ok).toBe(true);
    expect(describeProblem({ kind: 'formal', text: 'votre' })).toContain('tutoie');
  });

  it('retire seulement la phrase fautive quand le reste de la réponse est bon', () => {
    const r = checkAnswer(
      'Non, tu dors moins que la durée visée. Vise 8 h par nuit. C’est peut-être une insomnie. Ça freine ta récupération.\nAction : couche-toi plus tôt.',
      ctx,
    );
    expect(r.ok).toBe(true);
    expect(r.text).toBe('Non, tu dors moins que la durée visée. Ça freine ta récupération.\nAction : couche-toi plus tôt.');
    expect(r.removed.map((x) => x.problem.kind)).toEqual(['number', 'diagnosis']);
    // Aucun chiffre ni mot de diagnostic ne reste affiché.
    expect(r.text).not.toMatch(/\d|insomnie/);
  });

  it('refuse une réponse qui a perdu son action ou son explication', () => {
    expect(kinds('Tu dors moins que la durée visée.\nAction : dors 8 h.')).toEqual(['number']);
    expect(kinds('Je dors mal.\nAction : couche-toi plus tôt.')).toEqual(['first-person']);
    // Une réponse sans ligne « Action » au départ reste acceptée.
    expect(checkAnswer('Tu dors moins que la durée visée.', ctx).ok).toBe(true);
  });

  it('refuse toute la réponse quand un verdict est contredit, même avec d’autres phrases justes', () => {
    const r = checkAnswer('Tu dors moins que la durée visée. Ton sommeil est bon.\nAction : couche-toi plus tôt.', ctx);
    expect(r.ok).toBe(false);
    expect(r.problems.map((p) => p.kind)).toEqual(['contradiction']);
  });

  it('retire les questions de fin de réponse', () => {
    expect(sanitize('1. Dors plus.\n2. Allège la charge.\n\nQue dis-tu ?')).toBe('1. Dors plus.\n2. Allège la charge.');
    expect(sanitize('Est-ce suffisant ?')).toBe('Est-ce suffisant ?');
  });

  it('retire les étiquettes recopiées de la consigne', () => {
    expect(sanitize('Réponse :\n1re phrase : Non, tu dors peu.\n2e phrase : Ça freine ta récupération.\nAction : couche-toi plus tôt.')).toBe(
      'Non, tu dors peu.\nÇa freine ta récupération.\nAction : couche-toi plus tôt.',
    );
    expect(checkAnswer('1re phrase : Non, tu ne dors pas assez.\nAction : couche-toi plus tôt.', ctx).ok).toBe(true);
  });

  it('retire les emoji et refuse une réponse vide', () => {
    expect(sanitize('Prends soin de toi ! 🌟')).toBe('Prends soin de toi !');
    expect(kinds('  🌟 ')).toEqual(['empty']);
  });

  it('explique chaque refus', () => {
    expect(describeProblem({ kind: 'number', numbers: [7, 8] })).toContain('7, 8');
    expect(describeProblem({ kind: 'contradiction', section: 'Nutrition', text: 'bonne base' })).toContain('Nutrition');
    expect(describeProblem({ kind: 'action-count', count: 3, max: 2 })).toBe('3 actions au lieu de 2');
  });
});
