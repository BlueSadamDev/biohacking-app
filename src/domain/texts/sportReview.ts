// Textes des bilans sportifs (lot 8, étape 1 ; docs/BILANS_SPORT.md, DESIGN.md « Écrans du lot 8 »).
// Relief balisé par astérisques. « Va avec » : deux faits qui se suivent, jamais une cause.

import type { ProgressLine } from '../activityProgress';
import { exerciseTypeLabel } from '../exerciseTypes';
import type { Range } from '../reviewData';
import { SETTINGS } from '../settings';
import type { ActionResult, ActionRule, Check, MealPosition, Outcome } from '../sportActions';
import type { ReviewKind } from '../sportReview';
import type { SportGroup } from '../sportRecovery';
import { EXERCISE_LABEL, type Exercise } from '../strength';
import type { Direction } from '../trends';
import { countOf, frenchNumber, hoursMinutes, joinList } from './common';

export type Tone = 'good' | 'mid' | 'neutral';
export type ReviewRow = { title: string; detail?: string; label?: string; tone?: Tone; value?: string };
export type ReviewLink = 'week' | 'sleep' | 'nutrition' | 'import' | 'targets' | 'strength';
export type ImprovementText = { title: string; finding: string; action: string; success: string; link: ReviewLink | null };

const A = SETTINGS.sportReview.actions;
const DAY = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const LIFT: Record<Exercise, { yours: string; at: string; the: string }> = {
  squat: { yours: 'ton squat', at: 'au squat', the: 'le squat' },
  bench: { yours: 'ton développé couché', at: 'au développé couché', the: 'le développé couché' },
  deadlift: { yours: 'ton soulevé de terre', at: 'au soulevé de terre', the: 'le soulevé de terre' },
  legpress: { yours: 'ta presse à cuisses', at: 'à la presse à cuisses', the: 'la presse à cuisses' },
  hipthrust: { yours: 'ton hip thrust', at: 'au hip thrust', the: 'le hip thrust' },
};
const GROUP: Record<string, string> = { run: 'Course', ride: 'Vélo', strength: 'Musculation', swim: 'Natation', hike: 'Randonnée', walk: 'Marche' };
const groupName = (g: SportGroup): string => GROUP[g] ?? exerciseTypeLabel(Number(g.slice('type-'.length)));
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const kgText = (kg: number) => `${frenchNumber(Math.round(kg))} kg`;
const exactKg = (kg: number) => `${frenchNumber(Math.round(kg * 10) / 10)} kg`;
/** « 40 min », « 1 h 30 ». */
const duration = (minutes: number) => (Math.round(minutes) < 60 ? `${Math.round(minutes)} min` : hoursMinutes(Math.round(minutes)));
const pace = (seconds: number) => {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')}`;
};
const meters = (m: number) => `${Math.round(m).toLocaleString('fr-FR')} m`;
const percent = (share: number) => `${Math.round(share * 100)} %`;

function dateText(key: string, options: Intl.DateTimeFormatOptions): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12).toLocaleDateString('fr-FR', options);
}
const monthName = (key: string) => dateText(key, { month: 'long' });
const shortDate = (key: string) => dateText(key, { day: 'numeric', month: 'long' }).replace(/^1 /, '1er ');
/** « de mai », « d’avril ». */
const ofName = (name: string) => (/^[aeiouéèâ]/i.test(name) ? `d’${name}` : `de ${name}`);

/** « Mai 2027 », « Avril à juin 2027 », « 2027 ». */
export function periodTitle(kind: ReviewKind, period: Range): string {
  const year = period.from.slice(0, 4);
  if (kind === 'year') return year;
  return kind === 'month' ? `${cap(monthName(period.from))} ${year}` : `${cap(monthName(period.from))} à ${monthName(period.to)} ${year}`;
}

export const REVIEW = {
  /** Carte de l'onglet Coach. */
  cardTitle: (kind: ReviewKind, period: Range) =>
    kind === 'year' ? `Ton année ${period.from.slice(0, 4)}` : kind === 'quarter' ? `Ton trimestre, ${periodTitle(kind, period).toLowerCase()}` : `Ton mois ${ofName(monthName(period.from))}`,
  kindName: { month: 'Mois', quarter: 'Trimestre', year: 'Année' } as Record<ReviewKind, string>,
  filters: { week: 'Semaines', month: 'Mois', quarter: 'Trimestres', year: 'Années' },
  filterLabel: 'Type de bilan',
  fresh: 'Nouveau',
  read: 'Lire le bilan',
  writing: 'Rédaction de ton bilan…',
  failed: 'Ton bilan n’a pas pu être rédigé. Il sera réessayé à ta prochaine visite.',
  missing: 'Ce bilan n’existe plus.',
  noneOf: 'Aucun bilan de ce type pour l’instant.',
  update: 'Mettre à jour ce bilan',
  updateHint: 'Utile après une séance importée ou corrigée. Les actions gardent leur date de départ.',
  updateFailed: 'Le bilan n’a pas pu être mis à jour. Réessaie dans un instant.',
  previousActions: 'Tes actions précédentes',
  running: 'En cours',
  /** Bilan du dimanche (étape 2). */
  weekSport: 'Sport',
  weekPrevious: 'Tes actions de la semaine dernière',
  weekPreviousNote: 'Vérifié avec tes données.',
  weekCompared: '4 dernières semaines, comparées aux 4 précédentes',
  weekUnchanged: 'Ton niveau et ta pratique n’ont pas changé de tendance cette semaine.',
  weekKeep: 'Garde *ton rythme d’entraînement* actuel.',
  weekKeepProgram: 'Suis *les séances prévues* de ton programme.',
  /** Onglet Programme : la semaine finie (étape 3). */
  synthesisCard: 'Ta semaine passée',
  synthesisOpen: 'Progrès, points forts et détail',
  synthesisTitle: (week: number, of: number) => `Semaine ${week} sur ${of}`,
  synthesisTodo: (action: string) => `À faire : ${action}`,
  synthesisNext: 'Prochaine étape',
  synthesisStep: (text: string, by: string) => `${text}, avant le ${shortDate(by)}.`,
  synthesisMissing: 'Il n’y a pas de semaine terminée à montrer.',
  workedDays: (days: readonly number[]) => `Tes séances ${joinList(days.map((d) => `du *${DAY[d]}*`))} sont toutes faites.`,
  progress: 'Tes progrès par activité',
  worked: 'Ce qui marche',
  improve: 'À améliorer',
  priorities: 'Tes priorités',
  todo: 'À faire',
  successIf: (text: string) => `Réussi si : ${text}.`,
  nothingToImprove: 'Rien ne ressort à améliorer. *Garde ce rythme.*',
  actionsTitle: 'Tes actions',
  balanceTitle: 'Équilibre',
  figuresShow: 'Voir les chiffres',
  figuresHide: 'Masquer les chiffres',
  fitnessTitle: 'Forme générale',
  notice: 'Des constats sur tes données, pas un avis médical.',
  highlightsTitle: (kind: ReviewKind) => (kind === 'year' ? 'Records' : 'Temps forts'),
  comparedTo: (kind: ReviewKind, before: Range, quarters: boolean) =>
    quarters ? 'Du premier au dernier trimestre' : kind === 'month' ? `Comparé à ${monthName(before.from)}` : kind === 'quarter' ? 'Comparé au trimestre d’avant' : `Comparé à ${before.from.slice(0, 4)}`,
  fitness: (f: { restingHr: Direction | null; hrv: Direction | null }): string | null => {
    const word: Record<Direction, string> = { up: 'en hausse', stable: 'stable', down: 'en baisse' };
    const parts = [f.restingHr && `FC au repos ${word[f.restingHr]}`, f.hrv && `HRV ${word[f.hrv]}`].filter(Boolean);
    return parts.length ? `${parts.join(', ')}.` : null;
  },
  balance: (endurance: number, strength: number) => {
    const others = Math.max(0, 100 - Math.round(endurance * 100) - Math.round(strength * 100));
    const parts = [`endurance ${percent(endurance)}`, `musculation ${percent(strength)}`, ...(others ? [`autres ${others} %`] : [])];
    return `${cap(joinList(parts))} de ton temps de séance.`;
  },
  zoneBalance: (upper: number, lower: number, full: number) =>
    `Musculation et cross training notés : ${upper} du haut, ${lower} du bas, ${countOf(full, 'complète')}.`,
  workedSessions: (target: number, n: number, of: number) => `Ta cible de ${countOf(target, 'séance')} par semaine est tenue *${countOf(n, 'semaine')} sur ${of}*.`,
  workedZone2: (n: number, of: number) => `Ta cible d’endurance douce (zone 2) est atteinte *${countOf(n, 'semaine')} sur ${of}*.`,
  workedSleep: (minutes: number) => `Ton sommeil atteint la durée visée : *${hoursMinutes(Math.round(minutes))}* par nuit en moyenne.`,
  workedProtein: (days: number) => `Tes protéines atteignent ta cible *${countOf(days, 'jour')} sur 7*.`,
  workedLoad: 'Ta charge d’entraînement *suit ton rythme habituel*.',
  actionsSummary: (done: number, of: number) => `*${countOf(done, 'réussie')} sur ${of}*.`,
  figures: (f: {
    activeMinutesPerWeek: number | null;
    zone2PerWeek: number | null;
    climbM: number | null;
    sleep: number | null;
    restingHr: number | null;
    hrvMs: number | null;
    proteinDays: { reached: number; days: number } | null;
    followed: number;
    tagged: number;
  }): { label: string; value: string }[] => [
    ...(f.activeMinutesPerWeek === null ? [] : [{ label: 'Activité par semaine, marche comprise', value: duration(f.activeMinutesPerWeek) }]),
    ...(f.zone2PerWeek === null ? [] : [{ label: 'Zone 2 par semaine', value: duration(f.zone2PerWeek) }]),
    ...(f.climbM === null ? [] : [{ label: 'Montée connue', value: meters(f.climbM) }]),
    ...(f.sleep === null ? [] : [{ label: 'Sommeil par nuit', value: hoursMinutes(Math.round(f.sleep)) }]),
    ...(f.restingHr === null ? [] : [{ label: 'FC au repos', value: `${Math.round(f.restingHr)} bpm` }]),
    ...(f.hrvMs === null ? [] : [{ label: 'HRV', value: `${Math.round(f.hrvMs)} ms` }]),
    ...(f.proteinDays === null ? [] : [{ label: 'Cible de protéines atteinte', value: `${countOf(f.proteinDays.reached, 'jour')} sur ${f.proteinDays.days}` }]),
    { label: 'Jours suivis', value: String(f.followed) },
    ...(f.tagged ? [{ label: 'Jours de période, mis à part', value: String(f.tagged) }] : []),
  ],
} as const;

const WHERE: Record<string, string> = { run: 'en course', climb: 'en montée', squat: 'au squat', bench: 'au développé couché', deadlift: 'au soulevé de terre', legpress: 'à la presse à cuisses', hipthrust: 'au hip thrust' };
const UNIT: Record<ReviewKind, { name: string; plain: string }> = {
  month: { name: 'Un mois', plain: 'mois' },
  quarter: { name: 'Un trimestre', plain: 'trimestre' },
  year: { name: 'Une année', plain: 'année' },
};

/** « En bref » : le volume, puis ce qui progresse ou recule. */
export function headlineText(
  kind: ReviewKind,
  v: { partial: boolean; sessions: number; minutes: number; change: number | null; regular: boolean | null; progress: readonly ProgressLine[] },
): string {
  if (v.partial) return 'Bilan partiel : trop peu de jours suivis pour conclure.';
  if (v.sessions === 0) return `${UNIT[kind].name} sans séance enregistrée.`;
  const limit = SETTINGS.sportReview.progress.practiceChange;
  const e = kind === 'year' ? 'e' : '';
  const volume =
    v.change !== null && v.change >= limit ? `plus chargé${e}` : v.change !== null && v.change <= -limit ? 'plus calme' : v.regular === null ? 'de sport' : v.regular ? (e ? 'régulière' : 'régulier') : 'avec des hauts et des bas';
  const of = (verdict: 'up' | 'down') => v.progress.filter((p) => p.verdict === verdict).map((p) => WHERE[p.key]).filter(Boolean);
  const [up, down] = [of('up'), of('down')];
  const start = `${UNIT[kind].name} ${volume}`;
  if (up.length && down.length) return `${start} : du progrès ${joinList(up)}, un recul ${joinList(down)}.`;
  if (up.length) return `${start}, avec ${up.length > 1 ? 'des progrès' : 'un progrès'} ${joinList(up)}.`;
  if (down.length) return `${start}, avec un recul ${joinList(down)}.`;
  return v.progress.some((p) => p.verdict === 'stable') ? `${start}. Ton niveau est stable.` : `${start}.`;
}

type Totals = { sessions: number; minutes: number };
const hours = (minutes: number) => (minutes < 60 ? duration(minutes) : `${Math.round(minutes / 60)} h`);
export function totalsText(kind: ReviewKind, now: Totals, before: (Totals & { from: string }) | null): string {
  const text = (t: Totals) => `${countOf(t.sessions, 'séance')}, ${hours(t.minutes)}`;
  if (!before) return `${text(now)}.`;
  const when = kind === 'month' ? `En ${monthName(before.from)}` : kind === 'quarter' ? 'Le trimestre d’avant' : `En ${before.from.slice(0, 4)}`;
  return `${text(now)}. ${when} : ${text(before)}.`;
}

/** Bilan du dimanche : volume de la semaine, face aux 4 semaines d'avant (`usual` : minutes par semaine). */
/** « Ce mois-ci, tu fais plus de cross training et moins de fractionné intense. » ; null sans changement de pratique. */
export function practiceText(lines: readonly ProgressLine[]): string | null {
  const names = (verdict: 'more' | 'less') => lines.filter((l) => l.measure === 'practice' && l.verdict === verdict).map((l) => `de ${progressRow(l).title.toLowerCase()}`);
  const [more, less] = [names('more'), names('less')];
  const parts = [...(more.length ? [`plus ${joinList(more)}`] : []), ...(less.length ? [`moins ${joinList(less)}`] : [])];
  return parts.length ? `Ce mois-ci, tu fais ${joinList(parts)}.` : null;
}

export function weekTotalsText(now: Totals, usual: number | null): string {
  const base = now.sessions === 0 ? '*Aucune séance* cette semaine' : `*${countOf(now.sessions, 'séance')}, ${duration(now.minutes)}*`;
  if (usual === null || usual < 1) return `${base}.`;
  const rhythm = `${duration(usual)} par semaine`;
  if (now.sessions === 0) return `${base}. Tes 4 semaines d’avant : ${rhythm}.`;
  const change = now.minutes / usual - 1;
  const limit = SETTINGS.sportReview.progress.practiceChange;
  return `${base}, ${change >= limit ? 'plus que' : change <= -limit ? 'moins que' : 'proche de'} tes 4 semaines d’avant (${rhythm}).`;
}

/** En bref, dans l'onglet Programme : séances faites, ce qui progresse, et la sortie longue si elle a sauté. */
export function synthesisHeadline(done: number, planned: number, up: readonly ProgressLine[], longMissed: boolean, extra = 0): string {
  const count = `*${countOf(done, 'séance')} sur ${planned}*${extra ? `, plus ${extra} en plus` : ''}.`;
  const first = up[0];
  const progress = first && (first.measure === 'oneRm' ? `${cap(LIFT[first.key as Exercise].yours)} progresse` : first.measure === 'pace' ? 'Ta course progresse' : 'Ta montée progresse');
  if (progress && longMissed) return `${count} ${progress}, mais ta sortie longue a sauté.`;
  if (progress) return `${count} ${progress}.`;
  if (longMissed) return `${count} Ta sortie longue a sauté.`;
  return planned > 0 && done === planned ? `${count} Ta semaine est complète.` : count;
}

export function partialText(
  kind: ReviewKind,
  period: Range,
  v: { followed: number; required: number; partial: boolean; compared: boolean; beforeDays: number },
): string[] {
  if (v.partial) return [`Aube a suivi ${countOf(v.followed, 'jour')} sur cette période, il en faut ${v.required} pour juger tes progrès.`];
  if (v.compared) return [];
  const before = kind === 'month' ? 'le mois d’avant' : kind === 'quarter' ? 'le trimestre d’avant' : 'l’année d’avant';
  if (v.beforeDays === 0) return [`Pas de comparaison : Aube ne te suivait pas encore ${before}.`];
  return [`Pas de comparaison : Aube n’a suivi que ${countOf(v.beforeDays, 'jour')} ${before}, il en faut ${v.required}.`];
}

const LEVEL: Record<'up' | 'stable' | 'down' | 'insufficient', { label: string; tone: Tone }> = {
  up: { label: 'En progrès', tone: 'good' },
  stable: { label: 'Stable', tone: 'neutral' },
  down: { label: 'En baisse', tone: 'mid' },
  insufficient: { label: 'Pas assez de données', tone: 'neutral' },
};
const PRACTICE = { more: 'Plus de pratique', less: 'Moins de pratique', same: 'Pratique stable' } as const;

/** Une ligne de « Tes progrès par activité ». */
export function progressRow(p: ProgressLine): ReviewRow {
  if (p.measure === 'practice') {
    return { title: groupName(p.group), detail: `${duration(p.before)} → ${duration(p.after)} par semaine · niveau non mesuré`, label: PRACTICE[p.verdict], tone: 'neutral' };
  }
  const title = p.measure === 'oneRm' ? EXERCISE_LABEL[p.key as Exercise] : p.measure === 'pace' ? 'Course' : 'Marche et randonnée';
  const base = { title, ...LEVEL[p.verdict] };
  if (p.before === null || p.after === null) {
    const wanted = p.measure === 'oneRm' ? 'séance notée' : p.measure === 'pace' ? 'sortie facile importée de la montre' : 'sortie avec de la montée';
    const plural = p.measure === 'oneRm' ? 'séances notées' : p.measure === 'pace' ? 'sorties faciles importées de la montre' : 'sorties avec de la montée';
    return { ...base, detail: p.missing.now ? `Il manque ${countOf(p.missing.now, wanted, plural)}` : 'Trop peu de séances comparables la période d’avant' };
  }
  const detail =
    p.measure === 'oneRm'
      ? `${kgText(p.before)} → ${kgText(p.after)} de 1RM estimé`
      : p.measure === 'pace'
        ? `${pace(p.before)} → ${pace(p.after)} au km, à FC égale`
        : `${Math.round(p.before)} → ${meters(p.after)} de montée par heure, à FC égale`;
  return { ...base, detail: p.toConfirm ? `${detail}. À confirmer : la chaleur change la FC` : detail };
}

const MEAL: Record<MealPosition, string> = {
  first: 'ton *premier repas*, le plus pauvre',
  middle: 'ton *repas du milieu de journée*, le plus pauvre',
  last: 'ton *dernier repas*, le plus pauvre',
};

/** Titre court, constat, action et mesure d'une ligne des tableaux. */
export function improvementText(r: ActionRule, check: Check): ImprovementText {
  const text = ruleText(r);
  return { ...text, success: successText(check) };
}

function ruleText(r: ActionRule): Omit<ImprovementText, 'success'> {
  switch (r.rule) {
    case 'load-high':
      return { title: 'Alléger une semaine', finding: 'Ta charge de la semaine dépasse nettement ton rythme habituel.', action: 'Retire *une séance* cette semaine, ou remplace-la par une séance douce.', link: null };
    case 'recovery-low':
      return { title: 'Un jour léger après chaque grosse séance', finding: 'Ta récupération baisse et ta HRV est sous ta norme.', action: 'Garde *un jour léger* après chaque grosse séance.', link: null };
    case 'hard-gap':
      return { title: `Espacer tes séances : ${groupName(r.sport)}`, finding: `Tes séances de ${groupName(r.sport).toLowerCase()} se suivent de plus près que ta récupération habituelle.`, action: `Laisse *${countOf(r.days, 'jour')}* entre deux séances de ${groupName(r.sport).toLowerCase()}.`, link: null };
    case 'load-low':
      return { title: 'Ajouter une séance modérée', finding: 'Ta charge de la semaine est nettement sous ton rythme habituel.', action: `Ajoute *une séance modérée de ${r.minutes} minutes*.`, link: null };
    case 'move-day':
      return {
        title: r.long ? 'Changer le jour de ta sortie longue' : `Déplacer ta séance du ${DAY[r.from]}`,
        finding: `Ta ${r.long ? 'sortie longue' : 'séance'} du ${DAY[r.from]} a sauté *${countOf(r.missed, 'fois', 'fois')}* en ${countOf(r.weeks, 'semaine')}, alors que tes séances du ${DAY[r.to]} sont toutes faites.`,
        action: `Passe ta ${r.long ? 'sortie longue' : `séance du ${DAY[r.from]}`} au *${DAY[r.to]}*, et celle du ${DAY[r.to]} au ${DAY[r.from]}.`,
        link: 'week',
      };
    case 'short-nights':
      return { title: 'Te coucher plus tôt la veille', finding: `*${r.short} de tes ${r.missed} séances manquées* suivent une nuit courte.`, action: `La veille d’une séance, couche-toi *${A.bedtimeMinutes} minutes plus tôt*.`, link: 'sleep' };
    case 'fixed-days':
      return { title: 'Garder deux jours fixes', finding: 'Tes séances changent de jour d’une semaine à l’autre, et ta cible est souvent manquée.', action: `Réserve *le ${DAY[r.days[0]]} et le ${DAY[r.days[1]]}*, tes jours les plus fréquents.`, link: null };
    case 'fewer-sessions':
      return { title: 'Viser une séance de moins', finding: `Ta cible de séances est manquée *${countOf(r.missed, 'semaine')} sur ${r.weeks}*.`, action: `Vise *${countOf(r.target, 'séance')} par semaine*, le temps de retrouver un rythme.`, link: 'targets' };
    case 'heart-rate':
      return { title: 'Mesurer la fréquence cardiaque', finding: `*${r.without} de tes ${r.total} séances* n’ont pas assez de fréquence cardiaque : ton endurance ne peut pas être jugée.`, action: 'Serre un peu plus *ton bracelet* pendant l’effort.', link: null };
    case 'slow-down':
      return { title: 'Ralentir tes sorties faciles', finding: `*${r.hardPercent} %* de ton temps d’endurance est trop intense, et ta zone 2 manque.`, action: `Sur tes sorties faciles, reste *sous ${r.bpm} battements par minute*.`, link: null };
    case 'add-outing':
      return { title: 'Ajouter une sortie douce', finding: `Ta cible de zone 2 est manquée *${countOf(r.missed, 'semaine')} sur ${r.weeks}*.`, action: `Ajoute *une sortie douce de ${r.minutes} minutes*, par exemple le ${DAY[r.day]}.`, link: null };
    case 'add-intense':
      return { title: 'Une sortie plus intense par semaine', finding: 'Ta zone 2 est tenue, mais ton niveau en course ne bouge plus.', action: 'Rends *une sortie par semaine* plus intense, par exemple avec des côtes.', link: null };
    case 'long-shorter':
      return { title: 'Allonger ta sortie longue par étapes', finding: `Ta sortie longue a été plus courte que prévu *${countOf(r.times, 'fois', 'fois')}* ces dernières semaines.`, action: `Pour ta sortie longue, repars de *${duration(r.minutes)}*, puis allonge peu à peu.`, link: null };
    case 'climb-unknown':
      return { title: 'Connaître ta montée', finding: `La montée manque sur *${countOf(r.times, 'randonnée')}*.`, action: '*Importe le fichier de ta montre* après chaque sortie, ou saisis la montée dans l’activité.', link: 'import' };
    case 'long-missing':
      return { title: 'Prévoir une sortie longue', finding: 'Aucune sortie longue ces 4 dernières semaines.', action: `Prévois *une sortie de ${duration(r.minutes)}*, à allure facile.`, link: null };
    case 'log-sets':
      return { title: 'Noter tes séries', finding: `Tes séries sont notées pour *${countOf(r.logged, 'séance')} de musculation sur ${r.sessions}* : ta force ne peut pas être suivie.`, action: 'Note *ta meilleure série* après chaque séance.', link: 'strength' };
    case 'lift-often':
      return {
        title: `Travailler ${LIFT[r.exercise].the} plus souvent`,
        finding: `${cap(LIFT[r.exercise].yours)} ne progresse plus. Cela va avec *${countOf(r.times, 'séance')} en ${countOf(r.weeks, 'semaine')}*.`,
        action: `Fais ${LIFT[r.exercise].the} *2 fois par semaine*, la deuxième plus légère.`,
        link: 'strength',
      };
    case 'light-week':
      return { title: 'Une semaine de musculation légère', finding: `${cap(LIFT[r.exercise].yours)} ne progresse plus. Cela va avec une charge d’entraînement trop haute.`, action: 'Fais *une semaine légère* : mêmes poids, moins de séries.', link: null };
    case 'protein':
      return {
        title: 'Ajouter une portion de protéines',
        finding: `${cap(LIFT[r.exercise].yours)} ne progresse plus. Cela va avec *${countOf(r.below, 'jour')} sur 7* sous ta cible de protéines.`,
        action: r.meal ? `Ajoute une portion de protéines à ${MEAL[r.meal]}.` : 'Ajoute *une portion de protéines* à un repas chaque jour.',
        link: 'nutrition',
      };
    case 'sleep':
      return {
        title: 'Te coucher plus tôt la veille',
        finding: `${cap(LIFT[r.exercise].yours)} ne progresse plus. Cela va avec des nuits de *${duration(r.missing)}* sous ton sommeil visé.`,
        action: `La veille d’une séance, couche-toi *${A.bedtimeMinutes} minutes plus tôt*.`,
        link: 'sleep',
      };
    case 'change-sets':
      return {
        title: `Changer tes séries ${LIFT[r.exercise].at}`,
        finding: `${cap(LIFT[r.exercise].yours)} ne progresse plus${r.ruledOut ? ', et ni ta charge, ni tes protéines, ni ton sommeil ne ressortent' : ''}.`,
        action: `${cap(LIFT[r.exercise].at)}, essaie *${r.sets} séries de ${r.reps} à ${exactKg(r.kg)}* pendant 6 semaines.`,
        link: 'strength',
      };
    case 'no-strength':
      return { title: 'Garder une séance de musculation', finding: 'Aucune musculation ces 4 dernières semaines.', action: 'Fais *une séance par semaine* : elle suffit le plus souvent à entretenir ta force.', link: null };
    case 'no-endurance':
      return { title: 'Garder une sortie douce', finding: 'Aucune séance d’endurance ces 4 dernières semaines.', action: `Fais *une sortie douce de ${A.moderateMinutes} minutes* par semaine.`, link: null };
    case 'one-sport':
      return { title: 'Varier tes sports', finding: `*${r.percent} %* de ton temps va à un seul sport : ${groupName(r.sport).toLowerCase()}.`, action: 'Remplace *une séance par semaine* par un autre sport que tu pratiques déjà.', link: null };
  }
}

/** « Réussi si … » sans le point. */
function successText(c: Check): string {
  const most = 'au moins 3 des 4 prochaines semaines';
  switch (c.check) {
    case 'load-max':
      return 'ta charge revient dans ton rythme en 7 jours';
    case 'load-min':
      return 'ta charge revient dans ton rythme en 14 jours';
    case 'hrv':
      return 'ta HRV revient dans ta norme en 14 jours';
    case 'gap':
      return 'l’écart est respecté 3 fois sur 4';
    case 'days':
      return `une séance ces deux jours-là, ${most}`;
    case 'long-done':
      return `ta sortie longue est faite ${most}`;
    case 'served':
      return 'les trois quarts de tes séances prévues sont faites en 4 semaines';
    case 'sleep-before':
      return `au moins ${hoursMinutes(c.minutes)} de sommeil avant 2 séances sur 3`;
    case 'sessions':
      return `${countOf(c.target, 'séance')} par semaine, ${most}`;
    case 'heart-rate':
      return 'la fréquence cardiaque est mesurée sur 3 séances sur 4';
    case 'hard-share':
      return `moins de ${percent(c.max)} de ton temps d’endurance au-dessus de la zone 2`;
    case 'zone2':
      return `ta cible de zone 2 est atteinte ${most}`;
    case 'intense':
      return `une sortie intense ${most}`;
    case 'long':
      return c.times > 1 ? `${duration(c.minutes)} atteintes ${countOf(c.times, 'fois', 'fois')} en 4 semaines` : `une sortie de ${duration(c.minutes)} faite en 4 semaines`;
    case 'climb-known':
      return 'la montée est connue pour chaque randonnée';
    case 'logged':
      return 'tes séries sont notées 3 séances sur 4';
    case 'lift-often':
      return `2 séances par semaine, ${most}`;
    case 'protein':
      return `ta cible est atteinte ${A.proteinDays} jours sur 7 en 4 semaines`;
    case 'one-rm':
      return `ton 1RM estimé atteint ${kgText(c.goalKg)} en 6 semaines`;
    case 'group':
      return c.group === 'two-sports' ? `deux sports dans la semaine, ${most}` : `une séance ${most}`;
  }
}

const RESULT: Record<ActionResult, { label: string; tone: Tone }> = {
  done: { label: 'Réussie', tone: 'good' },
  partly: { label: 'En partie', tone: 'mid' },
  'not-yet': { label: 'Pas encore', tone: 'neutral' },
  unknown: { label: 'Impossible à vérifier', tone: 'neutral' },
};

/** Ligne de « Tes actions précédentes ». */
export function outcomeText(rule: ActionRule, check: Check, outcome: Outcome | null, end: string): ReviewRow {
  const { title } = ruleText(rule);
  if (!outcome) return { title, detail: `Vérifiée après le ${shortDate(end)}`, label: REVIEW.running, tone: 'neutral' };
  return { title, detail: outcome.result === 'unknown' ? 'Pas assez de données sur la période' : outcomeDetail(check, outcome), ...RESULT[outcome.result] };
}

function outcomeDetail(check: Check, o: Outcome): string {
  const of = (word: string, plural?: string) => `${countOf(o.value ?? 0, word, plural)} sur ${o.outOf}`;
  switch (check.check) {
    case 'load-max':
      return o.result === 'done' ? 'Charge revenue dans ton rythme' : 'Charge encore au-dessus de ton rythme';
    case 'load-min':
      return o.result === 'done' ? 'Charge revenue dans ton rythme' : 'Charge encore sous ton rythme';
    case 'hrv':
      return o.result === 'done' ? 'HRV revenue dans ta norme' : 'HRV encore sous ta norme';
    case 'hard-share':
      return `${o.value} % du temps au-dessus de la zone 2`;
    case 'one-rm':
      return `${kgText(o.value ?? 0)} de 1RM estimé`;
    case 'gap':
      return of('fois', 'fois');
    case 'sleep-before':
      return of('nuit');
    case 'protein':
      return of('jour');
    case 'long':
    case 'long-done':
      return of('sortie');
    case 'served':
    case 'heart-rate':
    case 'climb-known':
    case 'logged':
      return of('séance');
    default:
      return of('semaine');
  }
}

/** Checks qui se comptent en semaines : sur une seule, « 1 semaine sur 1 » ne dirait rien. */
const WEEKLY_CHECKS: readonly Check['check'][] = ['days', 'sessions', 'zone2', 'intense', 'lift-often', 'group'];

/** Ligne du bilan du dimanche pour l'action sport de la semaine d'avant. `sessions` : null si la semaine n'est pas jugée. */
export function weekOutcomeRow(rule: ActionRule | null, check: Check, outcome: Outcome, sessions: number | null): ReviewRow {
  const title = rule ? ruleText(rule).title : check.check === 'served' ? 'Suivre ton programme' : 'Garder ton rythme';
  if (sessions === null) return { title, detail: 'Semaine non jugée (période, ou trop peu de données)', ...RESULT.unknown };
  if (check.check === 'one-rm') return { title, detail: 'Trop tôt pour juger sur une semaine', ...RESULT.unknown };
  const count = countOf(sessions, 'séance');
  const detail = check.check === 'sessions'
    ? `${count}, pour ${check.target} visées`
    : outcome.result === 'unknown'
      ? 'Pas assez de données sur la semaine'
      : WEEKLY_CHECKS.includes(check.check)
        ? `${count} dans la semaine`
        : outcomeDetail(check, outcome);
  return { title, detail, ...RESULT[outcome.result] };
}

export function weekSleepRow(now: number | null, prior: number | null, good: boolean): ReviewRow {
  const title = 'Sommeil';
  if (now === null) return { title, detail: 'Pas assez de nuits pour juger', ...RESULT.unknown };
  const detail = `${hoursMinutes(Math.round(now))} par nuit${prior === null ? '' : `, contre ${hoursMinutes(Math.round(prior))} la semaine d’avant`}`;
  return { title, detail, ...RESULT[good ? 'done' : 'not-yet'] };
}

export function weekProteinRow(now: { reached: number; days: number } | null, prior: { reached: number; days: number } | null, good: boolean): ReviewRow {
  const title = 'Protéines';
  if (!now) return { title, detail: 'Pas assez de repas enregistrés pour juger', ...RESULT.unknown };
  const detail = `${countOf(now.reached, 'jour')} sur ${now.days} dans la cible${prior ? `, contre ${prior.reached} sur ${prior.days} la semaine d’avant` : ''}`;
  return { title, detail, ...RESULT[good ? 'done' : 'not-yet'] };
}

/** Trimestre et année : le constat, et depuis combien de mois il revient. */
export function priorityFinding(finding: string, months: number, of: number): string {
  return months >= 2 ? `${finding} Un sujet présent ${countOf(months, 'mois')} sur ${of}.` : finding;
}

/** Records et mois extrêmes. */
export function highlightRows(h: {
  lifts: readonly { exercise: Exercise; kg: number; date: string }[];
  run: { date: string; minutes: number } | null;
  hike: { date: string; minutes: number } | null;
  climb: { date: string; meters: number } | null;
  active: { most: { date: string }; least: { date: string } } | null;
}): ReviewRow[] {
  const month = (date: string) => cap(monthName(date));
  return [
    ...h.lifts.map((l) => ({ title: EXERCISE_LABEL[l.exercise], detail: `${month(l.date)}, 1RM estimé`, value: kgText(l.kg) })),
    ...(h.run ? [{ title: 'Course la plus longue', detail: month(h.run.date), value: duration(h.run.minutes) }] : []),
    ...(h.hike ? [{ title: 'Marche la plus longue', detail: month(h.hike.date), value: duration(h.hike.minutes) }] : []),
    ...(h.climb ? [{ title: 'Montée en une sortie', detail: month(h.climb.date), value: meters(h.climb.meters) }] : []),
    ...(h.active ? [{ title: 'Mois le plus actif', value: month(h.active.most.date) }, { title: 'Mois le plus calme', value: month(h.active.least.date) }] : []),
  ];
}
