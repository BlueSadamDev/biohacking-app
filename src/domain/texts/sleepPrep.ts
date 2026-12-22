// Textes de la préparation de la nuit (lot 6, étape 1 ; DESIGN.md, « Écrans du lot 6 »). Fiches L7 et L19 :
// un repère, jamais un verdict. La dette est toujours en heures et minutes, jamais en pourcentage ; ni
// vocabulaire médical, ni couleur d'état. Relief balisé par astérisques ; texte nu pour la notification.

import type { BedtimeAdvice, DayType, SleepPrep } from '../sleepPrep';
import { SETTINGS } from '../settings';
import { countOf, hoursMinutes, pluralWord } from './common';
import { clock } from './experiments';

const DAY_TYPE: Record<DayType, string> = { work: 'semaine', free: 'week-end' };

/** Initiale du jour sous chaque barre, selon le jour de la semaine (0 = dimanche). */
export const DAY_INITIALS = ['D', 'L', 'M', 'M', 'J', 'V', 'S'] as const;

/**
 * Réponse de l'app à une question sur la dette de sommeil (coach, sans le modèle). `debtMinutes` null :
 * dette non calculable ; `bedMinutes` null : pas d'heure conseillée ; `nights` : nuits de la fenêtre.
 */
export function debtAnswer(d: { debtMinutes: number | null; nights: number; bedMinutes: number | null; limited: boolean }): string {
  const bed = d.bedMinutes === null ? null : clock(d.bedMinutes);
  if (d.debtMinutes === null) {
    const unknown = 'Je ne peux pas calculer ta dette de sommeil : il manque des nuits mesurées cette semaine.';
    return bed ? `${unknown} Ce soir, couche-toi vers ${bed}.` : unknown;
  }
  if (d.debtMinutes === 0) {
    const none = `Tu n’as pas de dette de sommeil sur les ${d.nights} dernières nuits.`;
    return bed ? `${none} Pour que ça dure, couche-toi vers ${bed} ce soir.` : none;
  }
  const debt = `Il te manque ${hoursMinutes(d.debtMinutes)} de sommeil sur les ${d.nights} dernières nuits.`;
  if (!bed) return `${debt} Je n’ai pas encore d’heure à te conseiller : il manque des nuits pour connaître ton heure de lever.`;
  const rest = d.limited
    ? 'Plus tôt, ton coucher deviendrait irrégulier : le reste se rattrape les soirs suivants.'
    : 'Le reste se rattrape petit à petit, les soirs suivants.';
  return `${debt} Couche-toi vers ${bed} ce soir. ${rest}`;
}

export const SLEEP_PREP = {
  title: 'Ta nuit',
  window: '7 dernières nuits',
  /** Légende des barres : le sommeil visé. */
  legend: (needMinutes: number) => `Pointillés : ${hoursMinutes(needMinutes)} visées.`,
  /** Écran « Ta nuit », seulement si le rappel part ce soir. */
  reminder: (at: number) => `Rappel à ${clock(at)}.`,
  debtMissing: 'Pas de dette calculable : il manque des nuits cette semaine.',
  /** Ajouté à la raison quand l'heure a été limitée à une heure avant le coucher habituel. */
  limited: 'Plus tôt, ton coucher deviendrait irrégulier : rattrape le reste les soirs suivants.',
  /** Carte et récap : « Ce soir : » devant l'heure. */
  recap: (bedMinutes: number, debtMinutes: number) =>
    debtMinutes > 0
      ? `Ce soir : couche-toi vers ${clock(bedMinutes)} (dette de ${hoursMinutes(debtMinutes)}).`
      : `Ce soir : couche-toi vers ${clock(bedMinutes)}.`,
  notificationTitle: 'Bientôt l’heure de dormir',
  notificationCatchUp: (bedMinutes: number) => `Couche-toi vers ${clock(bedMinutes)} pour rattraper ta dette de sommeil.`,
  notificationKeep: (bedMinutes: number, needMinutes: number) =>
    `Couche-toi vers ${clock(bedMinutes)} pour garder tes ${hoursMinutes(needMinutes)}.`,
} as const;

/** Réglages > Mes cibles. */
export const SLEEP_NEED_SETTING = {
  label: 'Sommeil visé',
  a11y: 'Sommeil visé, en heures et minutes',
  hint: 'Sert à calculer ta dette de sommeil et ton heure de coucher conseillée.',
} as const;

/** Réglages > Notifications. */
export const BEDTIME_REMINDER_SETTING = {
  label: 'Rappel du coucher',
  a11y: 'Rappel du coucher',
  help: (at: number) => `30 min avant ton heure de coucher conseillée (ce soir à ${clock(at)}), même pendant les heures de silence.`,
  none: 'Pas d’heure conseillée ce soir.',
} as const;

type OkAdvice = Extract<BedtimeAdvice, { state: 'ok' }>;

/** Texte de la notification du rappel du coucher (texte nu). */
export function bedtimeNotificationBody(advice: OkAdvice): string {
  return advice.catchUpMinutes > 0
    ? SLEEP_PREP.notificationCatchUp(advice.bedMinutes)
    : SLEEP_PREP.notificationKeep(advice.bedMinutes, advice.needMinutes);
}

/** Ligne « Ce soir : couche-toi vers… » du récap du matin (texte nu) ; null sans heure conseillée. */
export function bedtimeRecapLine(prep: SleepPrep): string | null {
  if (prep.advice.state !== 'ok') return null;
  return SLEEP_PREP.recap(prep.advice.bedMinutes, prep.debt.state === 'ok' ? prep.debt.minutes : 0);
}

/** Écran « Ta nuit » (refonte, étape 2). */
export const NIGHT_DETAIL = {
  bedLabel: 'Coucher conseillé ce soir',
  why: 'D’où vient cette heure',
  rounded: (minutes: number) => `Arrondie à ${minutes} min`,
  wake: 'Lever prévu demain',
  need: 'Sommeil visé',
  fallAsleep: 'Temps pour t’endormir',
  catchUp: 'Rattrapage ce soir',
  debt: 'Dette de sommeil',
  debtNone: 'Rattrapée',
  debtUnknown: 'Non calculable',
  loading: 'Calcul de ta nuit en cours…',
} as const;

export type NightDetail = {
  /** Heure de coucher conseillée (« 22 h 50 ») ; null sans heure. */
  bed: string | null;
  /** Sans heure conseillée : pourquoi (avec relief), et quoi faire. */
  missing: { constat: string; detail: string } | null;
  /** D'où vient l'heure, ligne par ligne. */
  rows: { label: string; value: string }[];
  /** Phrases sous les lignes : heure limitée, dette non calculable. */
  notes: string[];
};

/** Contenu de l'écran « Ta nuit » (variantes : dette nulle, pas de lever connu, dette non calculable, heure limitée). */
export function nightDetail(prep: SleepPrep, settings: typeof SETTINGS = SETTINGS): NightDetail {
  const { advice, debt, typical } = prep;
  if (advice.state !== 'ok') {
    if (typical.state !== 'insufficient') return { bed: null, missing: { constat: SLEEP_PREP.debtMissing, detail: '' }, rows: [], notes: [] };
    const day = DAY_TYPE[typical.dayType];
    return {
      bed: null,
      missing: {
        constat: `Pas d’heure conseillée ce soir : il faut *${settings.sleepPrep.typicalMinNights} nuits* de ${day} pour connaître ton heure de lever.`,
        detail: `${countOf(typical.nights, 'nuit')} de ${day} ${pluralWord(typical.nights, 'retenue')}. Porte le bracelet la nuit.`,
      },
      rows: [],
      notes: [],
    };
  }
  const d = NIGHT_DETAIL;
  const rows: NightDetail['rows'] = [
    { label: d.wake, value: clock(advice.wakeMinutes) },
    { label: d.need, value: hoursMinutes(advice.needMinutes) },
    { label: d.fallAsleep, value: `${settings.sleepPrep.fallAsleepMinutes} min` },
  ];
  if (advice.catchUpMinutes > 0) rows.push({ label: d.catchUp, value: `${advice.catchUpMinutes} min` });
  rows.push({ label: d.debt, value: debt.state !== 'ok' ? d.debtUnknown : debt.minutes === 0 ? d.debtNone : hoursMinutes(debt.minutes) });
  const notes: string[] = [];
  if (advice.limited) notes.push(SLEEP_PREP.limited);
  if (debt.state !== 'ok') notes.push(SLEEP_PREP.debtMissing);
  return { bed: clock(advice.bedMinutes), missing: null, rows, notes };
}

/** Carte « Nuit » de Contrôle des données (texte nu, sans relief) : le calcul nuit par nuit. */
export const SLEEP_PREP_CHECK = {
  title: 'Nuit',
  none: 'Pas encore de calcul de la nuit.',
  need: (needMinutes: number) => `Sommeil visé : ${hoursMinutes(needMinutes)}.`,
  measured: (measured: number, total: number) => `Nuits mesurées : ${measured} sur ${total}.`,
  night: (date: string, asleep: number | null, delta: number | null, tagged: boolean) =>
    asleep === null || delta === null
      ? `${date} : pas de données.`
      : `${date} : ${hoursMinutes(asleep)} dormies, ${delta > 0 ? `manque ${hoursMinutes(delta)}` : delta < 0 ? `rembourse ${hoursMinutes(-delta)}` : 'à la cible'}${tagged ? ' (jour étiqueté, compté)' : ''}.`,
  debt: (minutes: number) => `Dette de sommeil : ${minutes === 0 ? 'aucune' : hoursMinutes(minutes)}.`,
  debtMissing: (measured: number, required: number) => `Dette non calculable : ${measured} nuits mesurées, ${required} requises.`,
  wake: (dayType: DayType, nights: number, wakeMinutes: number) =>
    `Heure de réveil prévue demain : ${clock(wakeMinutes)} (médiane de ${nights} nuits de ${DAY_TYPE[dayType]}, hors jours étiquetés).`,
  wakeMissing: (dayType: DayType, nights: number, required: number) =>
    `Pas d’heure de réveil : ${nights} nuits de ${DAY_TYPE[dayType]} retenues, ${required} requises.`,
  usualBed: (bedMinutes: number) => `Coucher habituel : ${clock(bedMinutes)}.`,
  catchUp: (minutes: number) => `Rattrapage compris : ${minutes} min.`,
  advice: (bedMinutes: number, limited: boolean) =>
    `Heure conseillée : ${clock(bedMinutes)}${limited ? ' (limitée à 1 h avant le coucher habituel)' : ''}.`,
  noAdvice: 'Pas d’heure conseillée.',
} as const;

/** Lignes de la carte « Nuit » de Contrôle des données. */
export function sleepPrepCheckLines(prep: SleepPrep | null, settings: typeof SETTINGS = SETTINGS): string[] {
  const c = SLEEP_PREP_CHECK;
  if (!prep) return [c.none];
  const p = settings.sleepPrep;
  const lines = [c.need(prep.needMinutes), c.measured(prep.debt.measured, prep.debt.nights.length)];
  for (const n of prep.debt.nights) lines.push(c.night(n.date, n.asleepMinutes, n.deltaMinutes, n.tagged));
  lines.push(prep.debt.state === 'ok' ? c.debt(prep.debt.minutes) : c.debtMissing(prep.debt.measured, p.debtMinNights));
  const t = prep.typical;
  lines.push(
    t.state === 'ok' ? c.wake(t.dayType, t.nights, t.wakeMinutes) : c.wakeMissing(t.dayType, t.nights, p.typicalMinNights),
  );
  if (t.state === 'ok') lines.push(c.usualBed(t.bedMinutes));
  const a = prep.advice;
  if (a.state === 'ok') lines.push(c.catchUp(a.catchUpMinutes), c.advice(a.bedMinutes, a.limited));
  else lines.push(c.noAdvice);
  return lines;
}
