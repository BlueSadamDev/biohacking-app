// Réponses du coach écrites par l'app (22 décembre 2026), relues par l'utilisateur dans
// docs/COACH_REPONSES.md : une réponse par question proposée, choisie d'après les verdicts du résumé.
// Le modèle n'intervient pas. Aucun calcul ici : seulement les valeurs déjà présentes dans le résumé.
// Format : une explication, puis une ligne « Action : … ». null : il manque un chiffre pour répondre.

import type { CoachContext, SectionKey } from '../coachContext';
import { SETTINGS, type Settings } from '../settings';
import { countOf, frenchNumber, hoursMinutes, joinList } from './common';
import { clock } from './experiments';
import { plainText } from './markup';
import { debtAnswer } from './sleepPrep';
import { loadComparison } from './today';

export type AnswerId =
  | 'sleep-enough'
  | 'sleep-improve'
  | 'sleep-training'
  | 'sleep-recovery'
  | 'bedtime-regular'
  | 'bedtime-why'
  | 'sleep-debt'
  | 'screen-bedtime'
  | 'recovery-ok'
  | 'recovery-why'
  | 'recovery-better'
  | 'load-recovery'
  | 'hrv-low'
  | 'hrv-causes'
  | 'hrv-raise'
  | 'resting-hr'
  | 'resting-hr-low'
  | 'load-high'
  | 'load-ease'
  | 'load-resume'
  | 'load-keep'
  | 'target-origin'
  | 'target-over'
  | 'zone2-what'
  | 'zone2-add'
  | 'zone2-why'
  | 'strength-progress'
  | 'strength-stuck'
  | 'protein-strength'
  | 'protein-enough'
  | 'protein-spread'
  | 'muscle-fat'
  | 'weight-direction'
  | 'fat-change'
  | 'experiment-result'
  | 'experiment-hidden'
  | 'program-status'
  | 'program-next';

/** Phrases autour des réponses. */
export const COACH_ANSWERS = {
  /** Le modèle a échoué : réponse écrite la plus proche du sujet. */
  nearest: 'Je n’ai pas pu rédiger de réponse fiable à ta question. Voici ce que je peux te dire de plus proche.',
  cannot: (missing: string) => `Je ne peux pas encore te répondre : ${missing}.`,
  calibrating: 'ta calibration est en cours, je n’ai pas encore de norme pour comparer',
  notEnough: 'il manque des mesures récentes sur ce sujet',
  noMealYesterday: 'aucun repas enregistré hier dans Suivi macro',
  loadMissing: {
    'profile-missing': 'indique ton sexe et ta FC max dans Réglages pour que je calcule ta charge',
    calibrating: 'il me faut encore quelques semaines de séances pour connaître ton rythme habituel',
    'no-load': 'aucune séance avec fréquence cardiaque sur les 7 derniers jours',
    unreliable: 'trop de séances récentes n’ont pas de fréquence cardiaque',
  } as Readonly<Record<string, string>>,
  hrMaxMissing: 'indique ta FC max ou ton année de naissance dans Réglages pour que je compte tes minutes en zone 2',
} as const;

const KEEP_ALTERNATING = 'garde l’alternance entre séances intenses et journées plus légères.';
const KEEP_BEDTIME = 'garde tes horaires de coucher actuels.';
const SWAP_SESSION = 'remplace une séance intense par une séance légère cette semaine.';
const ADD_PROTEIN = 'ajoute une portion de protéines à un repas chaque jour.';
const WAIT_PERIOD = 'attends la fin de ta période avant d’en faire plus.';

/** Causes possibles d'une HRV plus basse, si les analyses les ont trouvées (lien probable ou confirmé). */
const HRV_CAUSES: readonly [string, string][] = [
  ['alcoholHrv', 'l’alcool'],
  ['caffeineHrv', 'la caféine tardive'],
  ['lateMealHrv', 'les repas tardifs'],
  ['lateSessionHrv', 'les séances intenses tardives'],
];

const LIFTS: readonly [string, string][] = [
  ['squat', 'squat'],
  ['bench', 'développé couché'],
  ['deadlift', 'soulevé de terre'],
  ['legpress', 'presse à cuisses'],
  ['hipthrust', 'hip thrust'],
];

const say = (explanation: string, action: string) => `${explanation}\nAction : ${action}`;
const lifts = (names: string[]) => joinList(names.map((n) => `${n.startsWith('presse') ? 'ta' : 'ton'} ${n}`));
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Réponse écrite pour une question ; null si les chiffres nécessaires manquent. */
export function writtenAnswer(id: AnswerId, context: CoachContext, settings: Settings = SETTINGS): string | null {
  const value = (section: SectionKey, field: string) => context.sections.find((s) => s.key === section)?.values[field];
  const num = (section: SectionKey, field: string): number | null => {
    const v = value(section, field);
    return typeof v === 'number' ? v : null;
  };
  const str = (section: SectionKey, field: string): string | null => {
    const v = value(section, field);
    return typeof v === 'string' ? v : null;
  };

  // --- Valeurs partagées par plusieurs réponses ---
  const slept = num('sleep', 'minutes7d');
  const sleepTarget = hoursMinutes(num('sleep', 'targetMinutes') ?? settings.recovery.sleepTargetMinutes);
  const sleepShort = slept === null ? null : value('sleep', 'belowTarget') === true;
  const perNight = slept === null ? '' : `${hoursMinutes(slept)} par nuit en moyenne`;
  const bed = num('sleepPrep', 'bedMinutes');
  const goToBed = bed === null ? 'couche-toi 30 minutes plus tôt ce soir.' : `couche-toi vers ${clock(bed)} ce soir.`;

  const status = str('load', 'status');
  const loadValue = context.sections.find((s) => s.key === 'load')?.values.ratio;
  const compared = typeof loadValue === 'number' ? plainText(loadComparison(loadValue)) : '';
  const loadUp = status === 'rising' || status === 'high';

  const recTrend = str('recovery', 'trend');
  const rec7 = num('recovery', 'mean7d');
  const rec30 = num('recovery', 'mean30d');
  const recCompared = `${rec7} en moyenne sur 7 jours, contre ${rec30} sur 30 jours`;

  const hrv = num('hrv', 'ms7d');
  const position = str('hrv', 'position');
  const hrvNorm = `${num('hrv', 'low')} à ${num('hrv', 'high')} ms`;

  const below = num('nutrition', 'proteinDaysBelow7d');
  const known = num('nutrition', 'proteinDaysKnown7d') ?? 0;
  const proteinLow = below === null ? null : below > settings.alerts.proteinMaxDaysBelow;
  const daysBelow = below === null ? '' : `sous ta cible ${countOf(below, 'jour')} sur ${known}`;
  const daysReached = below === null ? '' : `dans ta cible ${countOf(known - below, 'jour')} sur ${known}`;
  const fewMeals = () =>
    say(
      `Je ne peux pas le dire sur la semaine : tu n’as enregistré tes repas que ${countOf(known, 'jour')} sur ${settings.nutrition.weekDays}.`,
      'note tous tes repas dans Suivi macro pendant quelques jours.',
    );

  const withTrend = (trend: string) => LIFTS.filter(([k]) => value('strength', `${k}Trend`) === trend).map(([, name]) => name);

  // Période « Malade » ou « Blessure » : jamais d'action qui demande de s'entraîner davantage.
  const current = str('period', 'current');
  const trainMore = (action: string) => (current === 'sick' || current === 'injury' ? WAIT_PERIOD : action);

  const zone2 = num('zone2', 'zone2Minutes');
  const zone2Target = num('zone2', 'zone2Target');
  const zone2Missing = zone2 === null || zone2Target === null ? null : Math.max(0, zone2Target - zone2);
  const up5 = (minutes: number) => Math.max(settings.coach.answers.zone2MinOuting, Math.ceil(minutes / 5) * 5);
  const zone2Action = (): string => {
    if (zone2Missing === null) return trainMore('fais une sortie de vélo tranquille ou de marche rapide cette semaine.');
    if (zone2Missing === 0) return 'garde la même sortie la semaine prochaine.';
    return trainMore(
      zone2Missing > settings.coach.answers.zone2SplitMinutes
        ? `coupe-les en deux sorties de ${up5(zone2Missing / 2)} minutes d’ici dimanche soir.`
        : `fais une sortie de ${up5(zone2Missing)} minutes de vélo tranquille ou de marche rapide d’ici dimanche soir.`,
    );
  };

  switch (id) {
    // --- Sommeil ---
    case 'sleep-enough':
      if (slept === null) return null;
      return sleepShort
        ? say(`Pas tout à fait. Tu dors ${perNight} sur 7 jours, pour ${sleepTarget} visées.`, goToBed)
        : say(`Oui. Tu dors ${perNight} sur 7 jours, pour ${sleepTarget} visées.`, KEEP_BEDTIME);

    case 'sleep-improve': {
      if (slept === null) return null;
      const min = settings.coach.answers.behaviorMinDays;
      const noted = (key: string, name: string, effect: string): string => {
        const yes = num('behaviors', `${key}Yes`) ?? 0;
        return yes >= min ? ` Tu as noté ${name} ${countOf(yes, 'jour')} sur ${num('behaviors', `${key}Known`)} : ${effect}.` : '';
      };
      const habits =
        noted('caffeine', 'de la caféine tardive', 'elle raccourcit souvent la nuit') + noted('alcohol', 'de l’alcool', 'il peut raccourcir la nuit');
      return sleepShort
        ? say(
            `Commence par la durée : tu dors ${perNight} sur 7 jours, pour ${sleepTarget} visées. Avancer un peu ton coucher plusieurs soirs de suite marche mieux qu’une grasse matinée le week-end.${habits}`,
            goToBed,
          )
        : say(
            `Ta durée est bonne : ${perNight} sur 7 jours. Ce qui compte maintenant, c’est la régularité.${habits}`,
            'couche-toi à peu près à la même heure chaque soir, week-end compris.',
          );
    }

    case 'sleep-training':
      return say(
        'S’entraîner le soir ne gêne pas le sommeil en général. L’exception, c’est une séance intense finie juste avant de te coucher : elle peut retarder l’endormissement.',
        `termine tes séances intenses au moins une heure avant ton coucher${bed === null ? '' : `, donc avant ${clock(bed - 60)} ce soir`}.`,
      );

    case 'sleep-recovery': {
      if (slept === null) return null;
      const weights = 'Oui. Il compte pour un quart de ton score de récupération ; ta HRV compte pour la moitié et ta FC au repos pour le dernier quart.';
      return sleepShort
        ? say(`${weights} Cette semaine, il le tire vers le bas : ${perNight}, pour ${sleepTarget} visées.`, goToBed)
        : say(`${weights} Cette semaine, il joue en ta faveur : ${perNight}.`, KEEP_BEDTIME);
    }

    case 'bedtime-regular': {
      const nights = num('sleep', 'bedNights');
      const spread = num('sleep', 'bedSpreadMinutes');
      const usual = num('sleep', 'bedUsualMinutes');
      const far = num('sleep', 'bedFarMinutes');
      const farDay = str('sleep', 'bedFarDay');
      if (nights === null || nights < settings.alerts.bedtimeMinNights || spread === null || usual === null || far === null || !farDay) return null;
      const limit = settings.alerts.bedtimeSpreadMinutes;
      const facts = `Sur les ${nights} nuits mesurées ces ${settings.alerts.bedtimeWindowNights} derniers jours, il y a ${hoursMinutes(spread)} d’écart entre ton coucher le plus tôt et le plus tard`;
      const habit = `Tu te couches d’habitude vers ${clock(usual)}`;
      const usualBed = `couche-toi vers ${clock(bed ?? usual)} ce soir.`;
      return spread > limit
        ? say(`Pas vraiment. ${facts}. ${habit} ; le plus éloigné : ${farDay} soir, à ${clock(far)}.`, usualBed)
        : say(`Oui. ${facts}, dans la limite de ${hoursMinutes(limit)}. ${habit}.`, sleepShort ? usualBed : KEEP_BEDTIME);
    }

    case 'bedtime-why': {
      const wake = num('sleepPrep', 'wakeMinutes');
      const need = num('sleepPrep', 'needMinutes');
      if (bed === null || wake === null || need === null) return null;
      const start = `Je pars de ton réveil ${value('sleepPrep', 'wakeChosen') === true ? 'choisi' : 'habituel'}, ${clock(wake)} pour demain.`;
      const asleep = `${settings.sleepPrep.fallAsleepMinutes} minutes pour t’endormir`;
      const catchUp = num('sleepPrep', 'catchUpMinutes') ?? 0;
      if (value('sleepPrep', 'bedtimeLimited') === true) {
        const debt = value('sleepPrep', 'hasDebt') === true ? ', et de quoi rattraper ta dette' : '';
        return say(
          `${start} J’enlève ${hoursMinutes(need)} de sommeil visé, ${asleep}${debt}. Le calcul donnait plus tôt, mais je ne t’avance jamais de plus d’une heure par rapport à ton coucher habituel, pour que tes horaires restent réguliers.`,
          goToBed,
        );
      }
      return say(
        catchUp > 0
          ? `${start} J’enlève ${hoursMinutes(need)} de sommeil visé, ${asleep} et ${catchUp} minutes pour rattraper ta dette.`
          : `${start} J’enlève ${hoursMinutes(need)} de sommeil visé et ${asleep}.`,
        goToBed,
      );
    }

    case 'sleep-debt':
      return debtAnswer({
        debtMinutes: num('sleepPrep', 'debtMinutes'),
        nights: num('sleepPrep', 'debtNights') ?? settings.sleepPrep.debtNights,
        bedMinutes: bed,
      });

    case 'screen-bedtime':
      return (num('discoveries', 'screenBedtime') ?? 0) > 0
        ? say(
            'D’après tes données, oui, cela semble être le cas : les soirs avec plus d’écran, tu te couches plus tard. Ce lien n’est pas une preuve de cause.',
            'pose ton téléphone 30 minutes avant ton heure de coucher.',
          )
        : say(
            'Je ne sais pas encore : tes données ne permettent pas de conclure. Dans les études, une heure d’écran en plus le soir va avec un coucher plus tardif d’un quart d’heure environ.',
            'pour essayer, pose ton téléphone 30 minutes avant ton heure de coucher.',
          );

    // --- Récupération, HRV, FC au repos ---
    case 'recovery-ok': {
      const score = num('recovery', 'score');
      if (score === null || context.calibrating) return null;
      const week = rec7 === null ? '' : `, et de ${rec7} en moyenne sur 7 jours`;
      if (score >= settings.zones.goodMin) {
        return say(`Oui. Ton score est de ${score} sur 100 aujourd’hui${week}.`, trainMore('tu peux garder ta séance prévue.'));
      }
      if (score > settings.zones.lowMax) {
        return say(`En partie. Ton score est de ${score} sur 100 aujourd’hui${week}.`, trainMore('garde ta séance, mais reste sur un effort modéré.'));
      }
      return say(
        `Pas aujourd’hui. Ton score est de ${score} sur 100${rec7 === null ? '' : `, pour ${rec7} en moyenne sur 7 jours`}.`,
        'choisis le repos ou une marche tranquille.',
      );
    }

    case 'recovery-why': {
      if (recTrend === null || rec7 === null || rec30 === null) return null;
      if (recTrend !== 'en baisse') return say(`Elle ne baisse pas : ${recCompared}.`, 'garde le même rythme de séances et de repos.');
      const signs = [
        sleepShort ? 'tu dors moins que la durée visée' : null,
        position === 'below' ? 'ta HRV est sous ta norme' : null,
        (num('restingHr', 'delta') ?? 0) >= settings.display.restingHrHighBpm ? 'ta FC au repos est plus haute que d’habitude' : null,
        loadUp ? 'ta charge d’entraînement augmente' : null,
      ].filter((s): s is string => s !== null);
      if (signs.length === 0) {
        return say(
          `Elle est de ${recCompared}. Je ne vois pas pourquoi dans tes chiffres.`,
          'allège une séance cette semaine et regarde si elle remonte.',
        );
      }
      const action = sleepShort ? `commence par ton sommeil : ${goToBed}` : loadUp ? SWAP_SESSION : 'allège une séance cette semaine.';
      return say(`Elle est de ${recCompared}. Ce qui peut l’expliquer dans tes chiffres : ${joinList(signs)}.`, action);
    }

    case 'recovery-better':
      if (loadUp) {
        return say(
          `Espace tes séances dures. Tu t’entraînes ${compared}, et la fatigue d’une séance met quelques jours à s’effacer.`,
          'place une journée légère après ta prochaine grosse séance.',
        );
      }
      if (slept === null) return null;
      if (sleepShort) {
        const load = status === null ? 'Tu' : 'Ta charge n’augmente pas, mais tu';
        return say(`Dors plus. ${load} dors ${hoursMinutes(slept)} par nuit pour ${sleepTarget} visées.`, goToBed);
      }
      if (status === null) return null;
      return say('Continue comme ça : ta charge n’augmente pas trop et tu dors assez.', KEEP_ALTERNATING);

    case 'load-recovery': {
      if (status === null || recTrend === null || rec7 === null || rec30 === null) return null;
      const falling = recTrend === 'en baisse';
      if (loadUp && falling) {
        return say(`C’est possible. Tu t’entraînes ${compared}, et ta récupération baisse en même temps : ${recCompared}.`, SWAP_SESSION);
      }
      if (loadUp) {
        return say(
          `Pas pour l’instant. Tu t’entraînes ${compared}, mais ta récupération tient : ${rec7} en moyenne sur 7 jours.`,
          'n’augmente pas encore ta charge la semaine prochaine.',
        );
      }
      if (falling) {
        return say(
          'Probablement pas : ta récupération baisse alors que ta charge n’augmente pas.',
          sleepShort && slept !== null
            ? `regarde plutôt ton sommeil : ${hoursMinutes(slept)} par nuit pour ${sleepTarget} visées.`
            : 'allège une séance cette semaine et regarde si elle remonte.',
        );
      }
      return say('Rien ne le montre : ta charge n’augmente pas trop et ta récupération tient.', 'garde le même volume d’entraînement.');
    }

    case 'hrv-low':
      if (hrv === null || position === null) return null;
      return position === 'below'
        ? say(
            `Elle est de ${hrv} ms en moyenne sur 7 jours, sous ta norme de ${hrvNorm}. C’est souvent un signe de fatigue accumulée.${
              loadUp ? ' Dans tes chiffres, ta charge d’entraînement augmente aussi.' : ''
            }`,
            'garde une journée légère après ta prochaine grosse séance.',
          )
        : say(
            `Elle n’est pas basse : ${hrv} ms en moyenne sur 7 jours, pour une norme de ${hrvNorm}. Une nuit isolée plus basse ne veut pas dire grand-chose.`,
            'regarde ta moyenne sur 7 jours plutôt que la valeur d’une nuit.',
          );

    case 'hrv-causes': {
      const found = HRV_CAUSES.filter(([k]) => (num('discoveries', k) ?? 0) < 0).map(([, name]) => name);
      const now =
        hrv !== null && position !== null && position !== 'below'
          ? `En ce moment, elle n’est pas basse : ${hrv} ms, pour une norme de ${hrvNorm}. `
          : '';
      return found.length > 0
        ? say(
            `${now}D’après tes données, voici ce qui semble compter chez toi : ${joinList(found)}. Ta HRV est alors plus basse la nuit suivante. Ce lien n’est pas une preuve de cause. Les grosses séances la font aussi baisser pendant quelques jours.`,
            'compare tes prochaines nuits, avec et sans.',
          )
        : say(
            `${now}Les causes les plus connues sont la fatigue des grosses séances, pendant quelques jours, et l’alcool, la nuit même. Tes données ne montrent pas encore laquelle compte le plus chez toi.`,
            'remplis ton journal chaque matin pour que je puisse le chercher.',
          );
    }

    case 'hrv-raise':
      if (hrv === null || position === null) return null;
      if (position !== 'below') {
        return say(
          `Tu n’as rien à faire remonter : elle est de ${hrv} ms en moyenne sur 7 jours, pour une norme de ${hrvNorm}. Le but est qu’elle reste stable, pas qu’elle monte sans cesse.`,
          KEEP_ALTERNATING,
        );
      }
      return loadUp
        ? say(
            `Laisse la fatigue s’effacer : ta HRV est sous ta norme et tu t’entraînes ${compared}.`,
            'remplace ta prochaine séance intense par une séance légère.',
          )
        : say(
            `Laisse-lui quelques jours : elle est de ${hrv} ms, sous ta norme de ${hrvNorm}${status === null ? '' : ', et ta charge n’a pas augmenté'}.`,
            'allège ta prochaine séance et évite l’alcool ce soir.',
          );

    case 'resting-hr': {
      const tonight = num('restingHr', 'tonight');
      const delta = num('restingHr', 'delta');
      if (tonight === null || delta === null) return null;
      const usual = `ta moyenne sur ${settings.norms.restingHrBaselineDays} jours`;
      if (delta >= settings.display.restingHrHighBpm) {
        return say(
          `Elle est plus haute que d’habitude : ${tonight} bpm cette nuit, ${delta} de plus que ${usual}. Ton corps récupère peut-être moins bien : une grosse séance, de l’alcool ou un repas tardif peuvent la faire monter.`,
          'évite l’intensité aujourd’hui.',
        );
      }
      if (delta <= -settings.display.restingHrHighBpm) {
        return say(
          `Elle est plus basse que d’habitude : ${tonight} bpm cette nuit, ${-delta} de moins que ${usual}. C’est plutôt bon signe.`,
          'garde ton rythme actuel.',
        );
      }
      return say(`Rien de particulier : ${tonight} bpm cette nuit, proche de ${usual}.`, 'garde ton rythme actuel.');
    }

    case 'resting-hr-low': {
      const tonight = num('restingHr', 'tonight');
      const delta = num('restingHr', 'delta');
      if (tonight === null || delta === null) return null;
      const usual = `ta moyenne sur ${settings.norms.restingHrBaselineDays} jours`;
      const lower = delta <= -settings.display.restingHrHighBpm;
      return say(
        `Non, pas en soi. Une FC au repos basse est fréquente chez les personnes qui s’entraînent régulièrement. ${
          lower ? `La tienne est à ${tonight} bpm, ${-delta} de moins que ${usual}.` : `La tienne est à ${tonight} bpm, ${delta >= settings.display.restingHrHighBpm ? `${delta} de plus que ${usual}` : `proche de ${usual}`}.`
        }`,
        'si tu as des vertiges ou des malaises, parles-en à un médecin.',
      );
    }

    // --- Charge et cible d'effort ---
    case 'load-high':
      switch (status) {
        case 'under':
          return say(`Non, c’est l’inverse : tu t’entraînes ${compared}.`, trainMore('ajoute une séance modérée cette semaine.'));
        case 'balanced':
          return say(`Non. Tu t’entraînes ${compared}, ce qui reste ton rythme normal.`, 'garde le même volume la semaine prochaine.');
        case 'rising':
          return say(`Pas encore, mais elle monte : tu t’entraînes ${compared}.`, 'remplace une séance intense par une séance légère.');
        case 'high':
          return say(
            `Oui. Tu t’entraînes ${compared} : ton corps n’a pas eu le temps de s’y habituer.`,
            'fais une journée de repos, puis une séance légère.',
          );
        default:
          return null;
      }

    case 'load-ease':
      return say(
        'Une semaine plus légère n’efface pas ta forme : la fatigue part en quelques jours, la forme beaucoup plus lentement.',
        trainMore('garde tes séances de force, et remplace une séance intense par 1 h de marche rapide ou 20 minutes de mobilité.'),
      );

    case 'load-resume': {
      const start =
        status === 'under'
          ? `Monte par petites étapes : tu t’entraînes ${compared}, donc revenir d’un coup à ton volume normal ferait une grosse marche.`
          : 'Monte par petites étapes, pour laisser à ton corps le temps de s’habituer.';
      const low = num('effortTarget', 'low');
      const high = num('effortTarget', 'high');
      return say(
        start,
        trainMore(
          low !== null && high !== null && high > 0
            ? `ajoute une seule séance modérée cette semaine, en restant dans ta cible d’effort : ${low} à ${high} aujourd’hui.`
            : 'ajoute une seule séance modérée cette semaine, puis une autre la semaine prochaine.',
        ),
      );
    }

    case 'load-keep':
      return say(
        'La forme s’efface lentement, donc quelques semaines plus calmes ne te ramènent pas à zéro. Mieux vaut des séances courtes et régulières qu’un arrêt complet.',
        trainMore('garde au moins une séance de force et une sortie d’endurance douce par semaine.'),
      );

    case 'target-origin': {
      const low = num('effortTarget', 'low');
      const high = num('effortTarget', 'high');
      const base = num('effortTarget', 'base');
      const score = num('effortTarget', 'score');
      const band = { high: 'bonne', mid: 'moyenne', low: 'basse' }[str('effortTarget', 'band') ?? ''];
      if (low === null || high === null || base === null || score === null || !band) return null;
      const capped = value('effortTarget', 'capped') === true ? ' Je l’ai aussi réduite, parce que tes derniers jours sont déjà plus chargés que d’habitude.' : '';
      return say(
        `Elle part de ta charge habituelle, ${base} par jour, puis je l’ajuste selon ta récupération du matin : elle est ${band} aujourd’hui, avec un score de ${score} sur 100.${capped} C’est un repère de prudence, pas un objectif à atteindre.`,
        high === 0 ? 'choisis le repos ou un effort très léger aujourd’hui.' : low === 0 ? `reste à ${high} au plus aujourd’hui.` : `vise entre ${low} et ${high} aujourd’hui.`,
      );
    }

    case 'target-over': {
      const high = num('effortTarget', 'high');
      const done = num('effortTarget', 'done');
      if (high === null || done === null) return null;
      return done > high
        ? say(
            `Rien de grave : tu es à ${done}, pour ${high} au plus. C’est un repère, et une journée au-dessus ne change pas grand-chose.`,
            'repos pour le reste de la journée, et une séance plus légère demain.',
          )
        : say(
            `Tu ne l’as pas dépassée : tu es à ${done}, pour ${high} au plus. Si cela arrive, une journée au-dessus ne change pas grand-chose.`,
            'dans ce cas, prends la fin de journée en repos et allège le lendemain.',
          );
    }

    // --- Zone 2 ---
    case 'zone2-what': {
      const low = num('zone2', 'zone2LowBpm');
      const high = num('zone2', 'zone2HighBpm');
      const range = low === null || high === null ? 'Celles qui restent en endurance douce' : `Celles qui gardent ton cœur entre ${low} et ${high} battements par minute`;
      return say(
        `${range} : tu respires plus fort, mais tu peux encore parler. Par exemple le vélo tranquille, la course lente, la natation ou la marche rapide.`,
        trainMore('essaie 45 minutes de vélo tranquille cette semaine.'),
      );
    }

    case 'zone2-add': {
      if (zone2 === null || zone2Target === null || zone2Missing === null) return null;
      return zone2Missing === 0
        ? say(`Tu n’as pas besoin d’en ajouter : ${zone2} minutes depuis lundi, pour ${zone2Target} visées.`, zone2Action())
        : say(
            `Il te manque ${countOf(zone2Missing, 'minute')} : tu en as fait ${zone2} depuis lundi, pour ${zone2Target} visées.`,
            zone2Action(),
          );
    }

    case 'zone2-why':
      return say(
        'Elle développe ton endurance sans trop te fatiguer, donc elle se glisse facilement entre tes séances de force. En quelques mois, l’endurance fait aussi baisser la FC au repos, ce que la musculation seule ne fait pas vraiment.',
        zone2Missing !== null && zone2Missing > settings.coach.answers.zone2SplitMinutes
          ? trainMore(`fais deux sorties de ${up5(zone2Missing / 2)} minutes d’ici dimanche soir.`)
          : zone2Action(),
      );

    // --- Force et protéines ---
    case 'strength-progress': {
      const rising = withTrend('rising');
      const stagnant = withTrend('stagnant');
      if (!LIFTS.some(([k]) => value('strength', `${k}Trend`) != null)) return null;
      const weeks = Math.round(settings.strength.stagnationDays / 7);
      if (stagnant.length > 0) {
        const stuck = `${lifts(stagnant)} ${stagnant.length > 1 ? 'stagnent' : 'stagne'} : pas de record depuis ${weeks} semaines.`;
        return say(
          rising.length > 0 ? `${capital(lifts(rising))} ${rising.length > 1 ? 'progressent' : 'progresse'}, mais ${stuck}` : capital(stuck),
          `change une chose à ton programme de ${stagnant[0]} : les séries, les répétitions ou la variante.`,
        );
      }
      if (proteinLow) {
        return say(`Tes exercices ne stagnent pas. Le point à améliorer est dans l’assiette : tes protéines étaient ${daysBelow}.`, ADD_PROTEIN);
      }
      if (rising.length > 0) {
        return say(
          `Continue : ${lifts(rising)} ${rising.length > 1 ? 'progressent' : 'progresse'}${proteinLow === false ? ', et tes protéines suivent' : ''}.`,
          'garde ton programme tel quel.',
        );
      }
      return say(
        'Je ne vois pas encore de progression nette dans tes séries, ni de stagnation.',
        'saisis tes séries après chaque séance pour que je suive ta force.',
      );
    }

    case 'strength-stuck': {
      const stagnant = withTrend('stagnant');
      if (!LIFTS.some(([k]) => value('strength', `${k}Trend`) != null)) return null;
      if (stagnant.length === 0) return say('Aucun de tes exercices suivis ne stagne en ce moment.', 'garde ton programme tel quel.');
      const weeks = Math.round(settings.strength.stagnationDays / 7);
      const many = stagnant.length > 1;
      return say(
        `${capital(lifts(stagnant))} ${many ? 'n’ont pas battu leur record' : 'n’a pas battu son record'} depuis ${weeks} semaines : ton corps s’est sans doute habitué à ce programme.${
          sleepShort ? ' Dors aussi davantage : après une nuit de moins de 6 heures, la force baisse un peu.' : ''
        }`,
        'change une seule chose pendant 3 à 4 semaines : les séries, les répétitions ou la variante.',
      );
    }

    case 'protein-strength':
      if (proteinLow === null) return known > 0 ? fewMeals() : null;
      return proteinLow
        ? say(`Pas encore. Tu étais ${daysBelow}.`, ADD_PROTEIN)
        : say(
            `Oui. Tu étais ${daysReached}. Dans les études, le gain plafonne vers ${frenchNumber(settings.evidence.protein.referenceGPerKg)} g par kg de poids et par jour, donc en manger beaucoup plus n’apporte rien.`,
            'garde tes apports au même niveau.',
          );

    case 'protein-enough': {
      if (proteinLow === null) return known > 0 ? fewMeals() : null;
      const g = num('nutrition', 'proteinG');
      const target = num('nutrition', 'proteinTargetG');
      const yesterday = g === null || target === null ? '' : ` Hier, tu as mangé ${g} g pour ${target} g visés.`;
      return proteinLow
        ? say(`Pas assez : tu étais ${daysBelow}.${yesterday}`, ADD_PROTEIN)
        : say(`Oui, le plus souvent : tu étais ${daysReached}.${yesterday}`, 'garde tes apports au même niveau.');
    }

    case 'protein-spread': {
      const count = num('nutrition', 'proteinMealsCount');
      const total = num('nutrition', 'proteinMealsTotal');
      const grams = num('nutrition', 'proteinMealThresholdG');
      const goal = settings.nutrition.proteinMealsPerDay;
      if (count === null || total === null || grams === null) return null;
      return count >= goal
        ? say(
            `Ta répartition est bonne : hier, ${count} repas avaient au moins ${grams} g de protéines. Le total de la journée compte quand même plus.`,
            'continue comme ça.',
          )
        : say(
            `Vise ${goal} repas avec au moins ${grams} g de protéines. Hier, ${count === 0 ? 'aucun repas n’' : `${count} repas sur ${total} `}y ${
              count > 1 ? 'arrivaient' : 'arrivait'
            }. Le total de la journée compte quand même plus que la répartition.`,
            'renforce d’abord le repas le plus pauvre en protéines.',
          );
    }

    // --- Poids et mesures ---
    case 'muscle-fat': {
      if (num('weight', 'trendKgPerWeek') === null) {
        const n = num('weight', 'weighings');
        const b = settings.bodyComposition;
        return n === null
          ? null
          : say(
              `Je ne peux pas encore le dire : il me faut ${b.trendMinWeighings} pesées sur ${b.trendDays} jours, et tu en as ${n}.`,
              'pèse-toi le matin à jeun, et note-le dans le journal.',
            );
      }
      const reading = str('weight', 'reading');
      if (!reading) return null;
      return say(
        `Je ne le mesure pas directement, mais je peux croiser ton poids, ta force et tes protéines. ${reading}`,
        'continue à te peser le matin à jeun et à noter tes séries.',
      );
    }

    case 'weight-direction': {
      const kg = num('weight', 'kg7d');
      const target = num('weight', 'targetKg');
      const slope = num('weight', 'trendKgPerWeek');
      if (kg === null || slope === null) return null;
      const now = `${frenchNumber(kg)} kg en moyenne sur 7 jours`;
      const stable = str('weight', 'trend') === 'stable';
      const pace = `tu ${slope > 0 ? 'prends' : 'perds'} ${frenchNumber(Math.abs(slope))} kg par semaine`;
      if (target === null) {
        return say(
          `${stable ? `Ton poids est stable, à ${now}` : `Tu es à ${now}, et ${pace}`}. Je ne sais pas si c’est le bon sens, car tu n’as pas indiqué de poids visé.`,
          'ajoute-le dans Réglages.',
        );
      }
      const aim = `pour ${frenchNumber(target)} kg visés`;
      const gap = kg - target;
      if (Math.abs(gap) <= settings.bodyComposition.targetToleranceKg) {
        return say(`Oui, tu es à ton poids visé : ${now}, ${aim}.`, 'garde les mêmes apports.');
      }
      const portions = `${gap < 0 ? 'augmente' : 'réduis'} un peu tes portions cette semaine.`;
      if (stable) return say(`Il ne bouge pas : ${now}, ${aim}.`, portions);
      return gap < 0 === slope > 0
        ? say(`Oui. Tu es à ${now}, ${aim}, et ${pace}.`, 'garde les mêmes apports.')
        : say(`Pas pour l’instant. Tu es à ${now}, ${aim}, et ${pace}.`, portions);
    }

    case 'fat-change': {
      const b = settings.bodyMeasures;
      const change = num('weight', 'fatChange');
      const direction = str('weight', 'fatDirection');
      if (change === null || direction === null) {
        return say(
          `Je ne peux pas encore le dire : il me faut ${b.fatMinEntries} saisies sur ${b.fatSmoothDays} jours, et autant sur les semaines d’avant pour comparer.`,
          'note-la le matin à jeun, plusieurs fois par semaine.',
        );
      }
      return direction === 'stable'
        ? say(
            `Non. L’écart est de moins d’un point sur ${b.fatChangeDays} jours, et une balance ne sait pas mesurer aussi finement.`,
            'continue à la noter le matin à jeun.',
          )
        : say(
            `Il semble que oui : elle a ${change < 0 ? 'baissé' : 'augmenté'} de ${frenchNumber(Math.round(Math.abs(change) * 10) / 10)} point${
              Math.abs(change) >= 2 ? 's' : ''
            } sur ${b.fatChangeDays} jours. Cela reste une estimation de balance.`,
            'compare avec ton tour de taille à la prochaine mesure.',
          );
    }

    // --- Programme ---
    case 'program-status': {
      if (value('program', 'state') === null || value('program', 'state') === undefined) return null;
      if (value('program', 'state') === 'before') {
        return say(`Il commence le ${str('program', 'start')}. D’ici là, rien n’est compté.`, 'garde ton rythme habituel jusqu’au départ.');
      }
      if (value('program', 'paused') === true) {
        return say('Il est en pause pendant ta période : rien n’est compté en retard.', 'reprends quand ta période est finie, je te proposerai une reprise progressive si l’arrêt a été long.');
      }
      const place = `Tu es en phase ${str('program', 'phase')}, semaine ${num('program', 'week')} sur ${num('program', 'weeks')}.`;
      const verdict = str('program', 'verdict');
      const done = num('program', 'done') ?? 0;
      const planned = num('program', 'planned') ?? 0;
      const extra = num('program', 'extra') ?? 0;
      const week = planned === 0 ? ' Rien n’est prévu cette semaine.' : ` Cette semaine, tu as fait ${countOf(done, 'séance')} sur ${planned}${extra ? `, plus ${extra} en plus` : ''}.`;
      const next = str('program', 'next');
      return say(
        `${place} ${verdict ? `Avancement : ${verdict.toLowerCase()}.` : 'Il me faut une semaine complète pour juger ton avancement.'}${week}`,
        next ? `fais ta prochaine séance, ${next.toLowerCase()}.` : 'récupère jusqu’à la semaine prochaine.',
      );
    }

    case 'program-next': {
      if (value('program', 'state') === null || value('program', 'state') === undefined) return null;
      if (value('program', 'state') === 'before') return say(`Ton programme commence le ${str('program', 'start')}.`, 'garde ton rythme habituel jusqu’au départ.');
      if (value('program', 'paused') === true) return say('Ton programme est en pause pendant ta période : aucune séance ne t’attend.', 'repose-toi, rien n’est à rattraper.');
      const next = str('program', 'next');
      if (!next) return say('Il ne reste aucune séance prévue cette semaine.', 'récupère jusqu’à la semaine prochaine.');
      return say(
        `${next}, prévue ${(str('program', 'nextDetail') ?? '').toLowerCase()}. Si ce jour ne te va pas, ouvre la séance dans l’onglet Programme et change son jour.`,
        'regarde ta cible d’effort le matin même : elle passe d’abord.',
      );
    }

    // --- Expériences ---
    case 'experiment-result': {
      const result = str('experiments', 'lastResult');
      if (result) {
        return say(
          `${result} Les jours ont été tirés au sort, donc le hasard du calendrier joue moins. Ce résultat vaut pour toi, sur cette période : ce n’est pas une preuve.`,
          'garde l’habitude si elle te convient, ou refais l’expérience pour vérifier.',
        );
      }
      return value('experiments', 'running') === true
        ? say(
            `Il n’y a pas encore de résultat : tu en es au jour ${num('experiments', 'day')} sur ${num('experiments', 'total')}.`,
            'suis la consigne du jour.',
          )
        : say('Je n’ai pas encore de résultat net à t’expliquer.', 'lance une expérience depuis l’onglet Tendances.');
    }

    case 'experiment-hidden':
      return say(
        'Parce qu’en regardant trop tôt, on prend facilement le hasard pour un effet. Et connaître le résultat provisoire pourrait changer ta façon de faire.',
        'va jusqu’au bout : le résultat s’affichera à la fin.',
      );
  }
}
