// Textes de la composition corporelle (lot 6, étape 3) : lignes de la carte, constat de tête, feuille
// « Tour de taille », ligne du récap du matin, Contrôle des données. Relief balisé *…*, jamais de diagnostic.

import type { WaistTrend, FatTrend } from '../bodyMeasures';
import type { WeighingSummary } from '../weighings';
import { SETTINGS } from '../settings';
import { countOf, frenchNumber, pluralWord } from './common';
import { plainText } from './markup';

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'] as const;

/** « 2026-12-21 » → « 21 déc. ». */
export function shortDate(day: string): string {
  const [, m, d] = day.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}

/** « 2026-12 » → « déc. ». */
export function shortMonth(month: string): string {
  return MONTHS[Number(month.split('-')[1]) - 1];
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export const BODY_MEASURES = {
  weightTitle: 'Poids',
  fatTitle: 'Masse grasse',
  fatEstimate: 'estimation',
  waistTitle: 'Tour de taille',
  fatLegend: `Moyenne sur ${SETTINGS.bodyMeasures.fatSmoothDays} jours. Un écart de moins d’${SETTINGS.bodyMeasures.fatChangePoints} point ne compte pas.`,
  waistNone: 'Pas encore de mesure.',
  waistButton: 'Mesurer mon tour de taille',
  sheetTitle: 'Tour de taille',
  sheetField: 'Tour de taille (cm)',
  sheetProtocol: 'Mesure *au niveau du nombril*, debout, en fin d’expiration normale, le matin à jeun. Ruban à plat, sans serrer.',
  sheetFrequency: 'Une fois par mois suffit : toujours au même endroit, de la même façon.',
  sheetSave: 'Enregistrer',
  sheetCancel: 'Annuler',
  sheetInvalid: (min: number, max: number) => `Entre ${min} et ${max} cm, ou laisse vide.`,
  recapWaist: 'Pense à mesurer ton tour de taille ce mois-ci.',
} as const;

/** Légende du poids : « Moyenne sur 7 jours. 9 pesées sur 14 jours, 2 écartées (prises après le premier repas). » */
export function weightLegend(s: WeighingSummary | null): string {
  const base = `Moyenne sur ${SETTINGS.targets.weightAverageDays} jours.`;
  if (!s) return base;
  const parts = [`${countOf(s.days, 'pesée')} sur ${s.periodDays} jours`];
  const late = s.discarded.late;
  const meal = s.discarded['after-meal'];
  const total = late + meal;
  if (total > 0) {
    const reasons: string[] = [];
    if (meal > 0) reasons.push('prises après le premier repas');
    if (late > 0) reasons.push('prises trop tard après le réveil');
    parts[0] += `, ${total} ${pluralWord(total, 'écartée')} (${reasons.join(' ou ')})`;
  }
  return `${base} ${parts[0]}.`;
}

const FAT_WORD = { down: 'en baisse', up: 'en hausse', stable: 'stable' } as const;

/** « environ 17 % · stable » ; null quand il n'y a pas encore assez de mesures. */
export function fatValue(t: FatTrend): string | null {
  if (t.state !== 'ok') return null;
  const base = `environ ${Math.round(t.average)} %`;
  return t.direction ? `${base} · ${FAT_WORD[t.direction]}` : base;
}

/** « Pas assez de mesures : 2 sur 4 en 14 jours. » */
export function fatNotEnough(count: number, required: number): string {
  return `Pas assez de mesures : ${count} sur ${required} en ${SETTINGS.bodyMeasures.fatSmoothDays} jours.`;
}

/** « 84,2 cm · 12 déc. » */
export function waistValue(w: WaistTrend): string | null {
  return w.last ? `${frenchNumber(round1(w.last.value))} cm · ${shortDate(w.last.date)}` : null;
}

/**
 * Constat de tête : seulement quand un changement dépasse son seuil sur 4 semaines. Jamais « muscle » ou
 * « gras » conclu d'une seule mesure. null sinon.
 */
export function bodyConstat(fat: FatTrend, waist: WaistTrend): string | null {
  const lines: string[] = [];
  if (waist.change !== null && waist.direction && waist.direction !== 'stable') {
    const cm = frenchNumber(round1(Math.abs(waist.change)));
    lines.push(`Ton tour de taille a ${waist.direction === 'down' ? 'baissé' : 'augmenté'} de *${cm} cm* en un mois.`);
  }
  if (fat.state === 'ok' && fat.change !== null && fat.direction && fat.direction !== 'stable') {
    const pts = frenchNumber(round1(Math.abs(fat.change)));
    lines.push(
      `Ta masse grasse estimée a ${fat.direction === 'down' ? 'baissé' : 'augmenté'} de *${pts} ${pluralWord(Math.abs(fat.change), 'point')}* en 4 semaines.`,
    );
  }
  return lines.length > 0 ? lines.join(' ') : null;
}

/** Faits pour le coach (texte nu écrit par l'app, sans interprétation). */
export function bodyCoachFacts(fat: FatTrend, waist: WaistTrend): string[] {
  const facts: string[] = [];
  const v = fatValue(fat);
  if (v) facts.push(`Masse grasse (estimation d’une balance) : ${v}.`);
  const w = waistValue(waist);
  if (w) facts.push(`Tour de taille : ${w}.`);
  const c = bodyConstat(fat, waist);
  if (c) facts.push(plainText(c));
  return facts;
}

/** Lignes de la carte Contrôle des données « Pesées (14 jours) » (texte nu). */
export function weighingCheckLines(s: WeighingSummary, manualDays: number, fatEntries: number): string[] {
  const n = s.periodDays;
  const lines = [
    `Saisies du journal : ${countOf(manualDays, 'jour')} sur ${n}.`,
    `Pesées retenues : ${countOf(s.days, 'jour')} sur ${n}.`,
    `Pesées Zepp écartées : ${s.discarded['after-meal']} après le premier repas, ${s.discarded.late} trop tard après le réveil.`,
  ];
  if (s.unverified > 0) lines.push(`${countOf(s.unverified, 'pesée Zepp')} non vérifiée (heure du réveil inconnue), gardée.`);
  lines.push(`Masse grasse saisie : ${countOf(fatEntries, 'jour')} sur ${n}.`);
  return lines;
}
