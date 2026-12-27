// Questions tapées (lot 8 ; docs/BILAN_SEMAINE_TEXTES.md, partie 9) : données fictives.

import { coachInputs } from './__fixtures__/coach';
import { buildCoachContext } from './coachContext';
import { proposedQuestions } from './coachAnswers';
import { addDays } from './dates';
import { answerFromChoice, classifierChoices, classifierPrompt, freeAnswer, normalized, type FreeData, type FreeInput } from './freeQuestions';
import { textProblems } from './texts/guard';
import { FREE } from './texts/freeQuestions';

/** Jeudi 17 juin 2027, midi. */
const TODAY = '2027-06-17';
const NOW = new Date(`${TODAY}T12:00:00`);
const stamp = (date: string, hour: number) => new Date(`${date}T00:00:00`).getTime() + hour * 3600_000;

/** 80 nuits : 7 h 10 en juin, 6 h 30 avant ; HRV 50, FC au repos 55. */
function data(asleep: (date: string) => number = (d) => (d >= '2027-06-01' ? 430 : 390)): FreeData {
  const days = Array.from({ length: 80 }, (_, i) => addDays(TODAY, i - 79));
  return {
    nights: days.map((date) => ({
      date,
      asleepMinutes: asleep(date),
      hrvMs: 50,
      lnRmssd: Math.log(50),
      hrvSampleCount: 100,
      restingHr: 55,
      restingHrSource: 'resting',
      sleep: { start: stamp(addDays(date, -1), 23), end: stamp(date, 7), origin: 'fictif' },
    })) as unknown as FreeData['nights'],
    sessions: [{ date: '2027-06-15', minutes: 60 }] as unknown as FreeData['sessions'],
    periods: [],
  };
}

const input = (over: Partial<FreeInput> = {}): FreeInput => ({ context: buildCoachContext(coachInputs()), data: data(), previous: null, now: NOW, ...over });
const ask = (question: string, over: Partial<FreeInput> = {}) => freeAnswer(question, input(over));

describe('questions tapées', () => {
  it('redresse les abréviations et les fautes courantes', () => {
    expect(normalized('Ma récup et mon someil, et mes prots ?')).toBe('ma recuperation et mon sommeil et mes proteines');
  });

  it('une question de santé renvoie vers un médecin ; « mal dormi » n’en est pas une', () => {
    expect(ask('J’ai une douleur à la poitrine')!.text).toBe(FREE.health);
    expect(ask('J’ai mal au genou, je cours ?')!.text).toBe(FREE.health);
    expect(ask('J’ai mal dormi, je vais courir quand même ?')!.text).not.toBe(FREE.health);
  });

  it('un sujet non suivi est dit, avec deux questions proches, et gardé comme sans réponse', () => {
    const answer = ask('Je bois assez d’eau ?')!;
    expect(answer.text).toContain('Je ne suis pas l’hydratation.');
    expect(answer.unknown).toBe(true);
  });

  it('« je peux courir ? » : réponse d’après la récupération du matin', () => {
    const answer = ask('Je peux courir ce soir ?')!;
    expect(answer.text).toMatch(/^(Oui\.|Oui, mais doucement\.|Pas aujourd’hui\.) Ta récupération est à \d+ ce matin\./);
    expect(answer.text).toContain('\nAction : ');
  });

  it('« je fais quoi demain ? » ne répond pas oui ou non', () => {
    const answer = ask('Je fais quoi demain ?')!.text;
    expect(answer).toMatch(/^Pour demain, je ne sais pas encore/);
    expect(textProblems(answer)).toEqual([]);
  });

  it('un jour précis : la nuit de mardi est celle de mardi soir', () => {
    const answer = ask('J’ai dormi combien mardi ?', { data: data((d) => (d === '2027-06-16' ? 365 : 430)) })!;
    expect(answer.text).toBe('6 h 05, dans la nuit de mardi à mercredi. C’est 1 h 05 de moins que ta moyenne sur 30 jours.');
  });

  it('compare deux mois', () => {
    expect(ask('Je dors mieux qu’en mai ?')!.text).toBe('Oui, un peu. En juin : 7 h 10 par nuit. En mai : 6 h 30 par nuit.');
    expect(ask('Je dors mieux qu’en janvier ?')!.text).toBe(FREE.compare.missing(0));
  });

  it('fatigue : les signes visibles, ou leur absence', () => {
    const short = data((d) => (d >= '2027-06-15' ? 300 : 430));
    expect(ask('Pourquoi je suis crevé ?', { data: short })!.text).toContain('Tu dors 2 h 10 de moins que d’habitude depuis 3 nuits.');
  });

  it('une relance garde le sujet de la question d’avant', () => {
    expect(ask('Et c’est grave ?', { previous: 'Pourquoi ma HRV est-elle basse ?' })!.text).toContain('un jour isolé ne veut pas dire grand-chose');
    expect(ask('Et c’est grave ?')).toBeNull();
  });

  it('les questions proposées et les formulations connues gardent leur réponse écrite', () => {
    for (const question of proposedQuestions().keys()) expect([question, ask(question)?.text]).toEqual([question, expect.any(String)]);
    expect(ask('Est ce un problème d’avoir une FC basse ?')!.text).toContain('Non, pas en soi.');
  });

  it('question inconnue : le modèle choisit un numéro, l’app écrit', () => {
    const question = 'Tu penses quoi de mes dernières soirées ?';
    expect(ask(question)).toBeNull();
    const choices = classifierChoices();
    expect(classifierPrompt(question).system).toContain(`${choices.length}. `);
    const sleep = choices.findIndex((c) => c.id === 'sleep-enough') + 1;
    expect(answerFromChoice(`${sleep}.`, question, input()).text).toBe(ask('Est-ce que je dors assez ?')!.text);
    for (const output of ['0', 'aucune idée', '999']) expect(answerFromChoice(output, question, input()).unknown).toBe(true);
  });

  it('les textes suivent la charte', () => {
    const texts = [
      FREE.health,
      FREE.today.mid('', 50),
      FREE.tired.none,
      FREE.day.noNight(2, { weekday: 1, minutes: 440 }),
      FREE.followUp.hrvNotSerious('stable'),
      FREE.compare.missing(7),
    ];
    for (const text of texts) expect([text, textProblems(text)]).toEqual([text, []]);
  });
});
