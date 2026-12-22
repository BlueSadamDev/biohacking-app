// Coach et analyses affichées (lot 5c, étape 3) : « Pourquoi ? » d'une carte et rubrique « Découvertes »
// du résumé. Modèle simulé, données fictives.

import { coachInputs } from './__fixtures__/coach';
import { buildCoachContext } from './coachContext';
import { buildUserMessage, factLines, factsFor, type CoachTask } from './coachPrompt';
import { COACH_RESEARCH, researchFor } from './coachResearch';
import { runCoach, type CoachModel } from './coachRun';
import type { Journey } from './insights';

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

const discovery = (estimateKey: string, status: Journey['status'], estimate: number): Pick<Journey, 'estimateKey' | 'status' | 'last'> => ({
  estimateKey,
  status,
  last: { estimate, low: estimate - 3, high: estimate + 3 > 0 && estimate < 0 ? -1 : estimate + 3 },
});

describe('résumés de recherche du coach', () => {
  it('n’ont aucun chiffre (le modèle n’en écrit pas)', () => {
    for (const r of Object.values(COACH_RESEARCH)) {
      expect(r.summary).not.toMatch(/\d/);
      expect(r.unexpected ?? '').not.toMatch(/\d/);
    }
  });
  it('ajoutent l’explication d’un résultat inattendu seulement quand il l’est', () => {
    expect(researchFor('alcohol-caffeine', false)).toBe(COACH_RESEARCH['alcohol-caffeine'].summary);
    expect(researchFor('alcohol-caffeine', true)).toContain('jours de repos');
  });
});

describe('« Pourquoi ? » d’une carte d’analyse', () => {
  const ctx = buildCoachContext(coachInputs());
  const task: CoachTask = {
    kind: 'why-insight',
    facts: ['À conditions égales, les soirs avec alcool, ta HRV de la nuit est 5,2 ms plus basse. Entre 2,3 et 8,1 ms. C’est probable.'],
    research: researchFor('alcohol-caffeine', false),
  };

  it('le constat de l’app et la recherche sont donnés au modèle, sans autre rubrique', () => {
    expect(factsFor(ctx, task)).toEqual([]);
    expect(factLines(ctx, task)).toEqual(task.facts);
    const msg = buildUserMessage(ctx, task);
    expect(msg).toContain(`- ${task.facts[0]}`);
    expect(msg).toContain(`Ce que dit la recherche : ${task.kind === 'why-insight' ? task.research : ''}`);
    expect(msg).toContain('sans inventer d');
    expect(msg).not.toContain('- Sommeil :');
  });

  it('une réponse sans chiffre est gardée ; le constat affiché est celui de l’app', async () => {
    const out = await runCoach(
      fakeModel(['L’alcool pèse sur la récupération de la nuit, comme le montre la recherche, sans que ce soit une preuve de cause.\nAction : essaie quelques soirs sans alcool.']),
      ctx,
      task,
    );
    expect(out.kind).toBe('answer');
    expect(out.facts).toEqual(task.facts);
  });
});

describe('rubrique « Découvertes » du résumé du coach', () => {
  it('ne garde que les liens probables ou confirmés, chiffres écrits par l’app', () => {
    const ctx = buildCoachContext(
      coachInputs({
        discoveries: [discovery('alcoholHrv', 'confirmed', -5), discovery('lateMealHrv', 'observed', -2), discovery('fatigueDays', 'probable', 3)],
      }),
    );
    const s = ctx.sections.find((x) => x.key === 'discoveries')!;
    expect(s.available).toBe(true);
    expect(s.values).toMatchObject({ count: 2 });
    expect(s.line).toContain('alcool et hrv de la nuit (confirmé) : À conditions égales, les soirs avec alcool, ta HRV de la nuit est 5 ms plus basse');
    expect(s.line).toContain('durée de la fatigue (probable)');
    expect(s.line).not.toContain('repas tardif');
    expect(ctx.numbers).toContain(5);
  });

  // Lot 6, étape 5 : les deux nouvelles analyses (L9, L13) rejoignent les découvertes, texte écrit par l'app.
  it('les liens écran → coucher et durée du jour → sommeil arrivent en faits écrits par l’app', () => {
    const ctx = buildCoachContext(
      coachInputs({ discoveries: [discovery('screenBedtime', 'probable', 15), discovery('daylengthSleep', 'confirmed', -6)] }),
    );
    const s = ctx.sections.find((x) => x.key === 'discoveries')!;
    expect(s.values).toEqual({ count: 2, screenBedtime: 15, daylengthSleep: -6 });
    expect(s.line).toContain('écran du soir et heure du coucher (probable) : Chaque heure d’écran après 21 h décale ton coucher de 15 min');
    expect(s.line).toContain('durée du jour et durée du sommeil (confirmé) : Chaque heure de jour en plus raccourcit ta nuit de 6 min');
    expect(ctx.numbers).toEqual(expect.arrayContaining([15, 6]));
  });

  it('sans découverte assez sûre : non disponible', () => {
    const s = buildCoachContext(coachInputs({ discoveries: [discovery('lateMealHrv', 'observed', -2)] })).sections.find((x) => x.key === 'discoveries')!;
    expect(s.available).toBe(false);
    expect(s.line).toContain('non disponible');
  });

  it('une question sur l’alcool s’appuie sur les découvertes', () => {
    const ctx = buildCoachContext(coachInputs({ discoveries: [discovery('alcoholHrv', 'probable', -5)] }));
    expect(factsFor(ctx, { kind: 'question', text: 'Est-ce que l’alcool me fait du tort ?' }).map((s) => s.key)).toContain('discoveries');
  });
});
