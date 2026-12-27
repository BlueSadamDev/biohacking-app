// Bilan du dimanche écrit par l'app (lot 8 ; docs/BILAN_SEMAINE_TEXTES.md). Calcul pur : un titre, au plus deux phrases
// (la preuve, puis ce qu'on ne voit pas d'un coup d'œil) et la deuxième action, sur le sommeil ou les protéines.
// Rien n'est inventé : une remarque n'existe que si sa condition est remplie.

import { averageSleep } from './activityProgress';
import { addDays } from './dates';
import { mean, nightsBetween } from './norms';
import { isTaggedDay, taggedDaysBetween, withoutTaggedNights } from './periods';
import { computeRecovery } from './recovery';
import { activitiesIn, followedDays, isEndurance, lastWeeks, loadRatioOn, median, sessionsIn, totalMinutes, weekday, type Range, type ReviewData, type ReviewSession } from './reviewData';
import { SETTINGS, type Settings } from './settings';
import { poorestMeal } from './sportActions';
import type { SportWeek } from './sportWeek';
import { HEADLINES, PROOF, REMARK, SECOND_ACTION, STORY_FACTS, type Situation } from './texts/weekStory';

export type Topic = 'sleep' | 'load' | 'endurance' | 'nutrition';
export type Remark = { key: string; value: number };

export type WeekStory = {
  headline: string;
  sentences: string[];
  /** Deuxième action (sommeil ou protéines) ; null en période, sans données, ou rien de mesurable. */
  action: string | null;
  rest: 'sleep' | 'nutrition' | null;
  /** Remarque dite, pour ne pas la répéter la semaine suivante. */
  remark: Remark | null;
  facts: string[];
};

/** Ce que les bilans précédents ont déjà dit, le plus récent d'abord. */
export type Told = { headline?: string; remark?: Remark | null };

type Candidate = Remark & { topic: Topic; text: string };

/** Minutes après midi : 23 h → 660, 0 h 30 → 750. */
const afterNoon = (ms: number) => {
  const d = new Date(ms);
  return (d.getHours() * 60 + d.getMinutes() + 12 * 60) % (24 * 60);
};
const quarter = (minutes: number) => Math.round(minutes / 15) * 15;
/** Soir d'une nuit datée par son réveil. */
const eveningOf = (day: string) => (weekday(day) + 6) % 7;

export function buildWeekStory(
  data: ReviewData,
  week: Range,
  sport: SportWeek | null,
  told: readonly Told[] = [],
  settings: Settings = SETTINGS,
): WeekStory {
  const s = settings.weekStory;
  const need = data.user.sleepNeedMinutes;
  const nights = withoutTaggedNights(data.nights, data.periods);
  const weekNights = nightsBetween(nights, week.from, week.to);
  const before = { from: addDays(week.from, -28), to: addDays(week.from, -1) };
  const tagged = taggedDaysBetween(week.from, week.to, data.periods);
  const followed = followedDays(data, week);
  const sessions = sessionsIn(data, week);
  const minutes = totalMinutes(sessions);

  // Récupération : par matin, et moyenne des 30 jours.
  const scores = new Map<string, number>();
  for (let day = addDays(week.to, -29); day <= week.to; day = addDays(day, 1)) {
    if (isTaggedDay(day, data.periods)) continue;
    const score = computeRecovery(nights, day, settings).score;
    if (score !== null) scores.set(day, score);
  }
  const usualScore = mean([...scores.values()]);
  const weekScores = [...scores].filter(([day]) => day >= week.from);
  const weekScore = weekScores.length >= 3 ? mean(weekScores.map(([, v]) => v)) : null;

  // Entraînement habituel : moyenne des semaines entières d'avant.
  const priorWeeks = lastWeeks(data, addDays(week.from, -1), settings);
  const enoughHistory = priorWeeks.length >= settings.sportReview.minWeeks;
  const usualCount = enoughHistory ? mean(priorWeeks.map((w) => sessionsIn(data, w).length))! : null;
  const usualMinutes = enoughHistory ? mean(priorWeeks.map((w) => totalMinutes(sessionsIn(data, w))))! : null;
  const held =
    sessions.length > 0 &&
    (sessions.length >= data.user.sessionsPerWeek || (usualMinutes !== null && minutes >= usualMinutes * s.heldShare && sessions.length >= usualCount! * s.heldShare));
  const lighter = usualMinutes !== null && minutes < usualMinutes * s.heldShare;

  const sleep = averageSleep(data, week, s.minDays);
  const sleepShort = sleep !== null && need - sleep > s.sleepShortMinutes;
  const zone2Of = (list: readonly ReviewSession[]) => list.reduce((sum, x) => sum + (x.zones?.[1] ?? 0), 0);
  const zone2 = zone2Of(activitiesIn(data, week));
  const target = data.user.zone2TargetMinutes;

  const ratio = loadRatioOn(data, week.to, settings);
  const falling = weekScore !== null && usualScore !== null && usualScore - weekScore >= settings.coach.context.recoveryTrendPoints;
  const situation: Situation =
    tagged >= settings.sportReview.taggedDaysPerWeek
      ? 'period'
      : followed < s.minDays
        ? 'thin'
        : ratio !== null && ratio > settings.load.balancedMax
          ? 'load'
          : falling
            ? 'recovery'
            : held && sleep !== null
              ? sleepShort
                ? 'held-short'
                : 'held-ok'
              : lighter
                ? weekScore !== null && usualScore !== null && weekScore >= usualScore
                  ? 'lighter-rested'
                  : 'lighter'
                : 'usual';

  // Une tournure attend trois semaines avant de revenir.
  const recent = told.slice(0, 3).map((t) => t.headline);
  const headline = HEADLINES[situation].find((h) => !recent.includes(h)) ?? HEADLINES[situation][0];
  const story: WeekStory = { headline, sentences: [], action: null, rest: null, remark: null, facts: [] };

  if (situation === 'period') {
    const period = data.periods.find((p) => p.start <= week.to && (p.end ?? week.to) >= week.from)!;
    const from = period.start > week.from ? period.start : week.from;
    const to = period.end !== null && period.end < week.to ? period.end : week.to;
    story.sentences = [PROOF.period(settings.periods.labels[period.type], Number(from.slice(8)), Number(to.slice(8)))];
    return story;
  }
  if (situation === 'thin') {
    story.sentences = [PROOF.thin(followed)];
    return story;
  }

  // 2. La preuve.
  let proof: string;
  let proofTopic: Topic = 'load';
  const endurance = sessions.filter((x) => isEndurance(x, settings));
  const longest = endurance.length ? endurance.reduce((a, b) => (b.minutes > a.minutes ? b : a)) : null;
  if (situation === 'load') proof = PROOF.load(Math.round((ratio! - 1) * 100));
  else if (situation === 'recovery') {
    const [first, last] = [weekScores[0], weekScores[weekScores.length - 1]];
    proof =
      first[1] - last[1] >= s.recoveryGap / 2
        ? PROOF.recoveryEnd(Math.round(last[1]), Math.round(first[1]), weekday(first[0]))
        : PROOF.recoveryAverage(Math.round(weekScore!), Math.round(usualScore!));
  } else if (situation === 'lighter' || situation === 'lighter-rested') {
    proof =
      usualCount !== null && Math.round(usualCount) > sessions.length
        ? PROOF.fewer(sessions.length, Math.round(usualCount))
        : PROOF.fewerTime(minutes, usualMinutes!);
  } else if (longest && target > 0 && (longest.zones?.[1] ?? 0) >= target) {
    proof = PROOF.longEnough(weekday(longest.date), longest.minutes);
    proofTopic = 'endurance';
  } else if (longest && sessions.length >= data.user.sessionsPerWeek && sessions.length > 1) {
    proof = PROOF.sessionsWithLong(sessions.length, longest.minutes, weekday(longest.date));
  } else proof = PROOF.sessions(sessions.length);

  // 3. Ce qu'on ne voit pas d'un coup d'œil, du plus net au moins net.
  const candidates: Candidate[] = [];
  const add = (key: string, topic: Topic, value: number, text: string) => candidates.push({ key, topic, value, text });

  const short = weekNights.filter((n) => need - n.asleepMinutes >= s.shortNightMinutes);
  const scoreOn = (day: string) => scores.get(day);
  const shortScores = short.map((n) => scoreOn(n.date)).filter((v): v is number => v !== undefined);
  const otherScores = weekScores.filter(([day]) => !short.some((n) => n.date === day)).map(([, v]) => v);
  if (shortScores.length >= 2 && otherScores.length >= 2) {
    const gap = Math.round(mean(otherScores)! - mean(shortScores)!);
    if (gap >= s.recoveryGap) add('short-nights', 'sleep', gap, REMARK.shortNights(gap));
  }

  // Les mêmes soirs, 3 semaines sur 4 : parmi les deux nuits les plus courtes de la semaine, et courtes.
  const four = Array.from({ length: 4 }, (_, i) => ({ from: addDays(week.from, -7 * i), to: addDays(week.to, -7 * i) }));
  const shortest = four.map((w) =>
    nightsBetween(nights, w.from, w.to)
      .filter((n) => need - n.asleepMinutes >= s.shortNightMinutes / 2)
      .sort((a, b) => a.asleepMinutes - b.asleepMinutes)
      .slice(0, 2)
      .map((n) => eveningOf(n.date)),
  );
  const evenings = [1, 2, 3, 4, 5, 6, 0]
    .map((day) => ({ day, weeks: shortest.filter((list) => list.includes(day)).length }))
    .filter((e) => e.weeks >= s.sameEveningWeeks && shortest[0].includes(e.day))
    .slice(0, 2);
  if (evenings.length) {
    const weeks = Math.min(...evenings.map((e) => e.weeks));
    add('same-evenings', 'sleep', evenings.reduce((sum, e) => sum + e.day * 10 + e.weeks, 0), REMARK.sameEvenings(weeks, evenings.map((e) => e.day)));
  }

  // Couchers : vendredi et samedi soir contre les autres soirs.
  const month = nightsBetween(nights, before.from, week.to);
  const isWeekend = (day: string) => [5, 6].includes(eveningOf(day));
  const bed = (list: typeof month) => median(list.map((n) => afterNoon(n.sleep.start)));
  const [late, weekBed] = [bed(month.filter((n) => isWeekend(n.date))), bed(month.filter((n) => !isWeekend(n.date)))];
  const shift = late !== null && weekBed !== null ? late - weekBed : null;
  const weekendLate = shift !== null && month.length >= 14 && shift >= s.weekendShiftMinutes;
  if (weekendLate) add('weekend', 'sleep', Math.round(shift!), REMARK.weekend(quarter(shift!)));

  // Grosse séance de la semaine : où en est la récupération deux matins plus tard.
  const big = sessions.filter((x) => x.minutes >= 60 && x.date <= addDays(week.to, -2)).sort((a, b) => b.minutes - a.minutes)[0];
  if (big && usualScore !== null) {
    const after = scoreOn(addDays(big.date, 2));
    const outing = isEndurance(big, settings);
    if (after !== undefined && after >= usualScore) add('recovered', 'load', weekday(big.date), REMARK.recovered(weekday(big.date), outing));
    else if (after !== undefined && usualScore - after >= s.recoveryGap - 2)
      add('not-recovered', 'load', Math.round(usualScore - after), REMARK.notRecovered(weekday(big.date), outing, Math.round(usualScore - after)));
  }

  if (lighter && target > 0 && zone2 >= target) add('kept-endurance', 'endurance', 1, REMARK.keptEndurance);

  // Protéines : jours avec et sans séance sur 4 semaines.
  const span = { from: before.from, to: week.to };
  const protein = [...data.nutrition.values()].filter((d) => d.date >= span.from && d.date <= span.to && d.proteinG !== null && !isTaggedDay(d.date, data.periods));
  const trainingDays = new Set(sessionsIn(data, span).map((x) => x.date));
  const withSport = protein.filter((d) => trainingDays.has(d.date));
  const without = protein.filter((d) => !trainingDays.has(d.date));
  const below = (list: typeof protein) => list.filter((d) => { const t = data.proteinTarget(d.date); return t !== null && d.proteinG! < t; }).length;
  let restDaysShort = false;
  if (withSport.length >= 2 && without.length >= 2) {
    const gap = Math.round(mean(withSport.map((d) => d.proteinG!))! - mean(without.map((d) => d.proteinG!))!);
    if (gap >= s.proteinGapG) {
      restDaysShort = below(without) > without.length / 2;
      add('protein-days', 'nutrition', gap, restDaysShort ? REMARK.proteinRestDays : REMARK.proteinTraining(gap));
    }
  }
  const meal = poorestMeal(data, span);
  const weekProtein = protein.filter((d) => d.date >= week.from);
  const proteinShort = weekProtein.length >= 3 && below(weekProtein) > (weekProtein.length * settings.alerts.proteinMaxDaysBelow) / 7;
  if (meal && proteinShort) add('light-meal', 'nutrition', ['first', 'middle', 'last'].indexOf(meal), REMARK.lightMeal(meal));

  // Sommeil sur trois semaines.
  const [w2, w1, w0] = [2, 1, 0].map((i) => averageSleep(data, { from: addDays(week.from, -7 * i), to: addDays(week.to, -7 * i) }, s.minDays));
  if (w0 !== null && w1 !== null && w2 !== null && Math.abs(w0 - w2) >= s.trendTotalMinutes) {
    if (w1 - w2 >= s.trendStepMinutes && w0 - w1 >= s.trendStepMinutes) add('sleep-up', 'sleep', Math.round(w0 - w2), REMARK.sleepUp(Math.round((w0 - w2) / 5) * 5));
    if (w2 - w1 >= s.trendStepMinutes && w1 - w0 >= s.trendStepMinutes) add('sleep-down', 'sleep', Math.round(w2 - w0), REMARK.sleepDown(Math.round((w2 - w0) / 5) * 5));
  }

  const earlier = lastWeeksOf(data, week, settings).map((w) => zone2Of(activitiesIn(data, w)));
  if (zone2 > 0 && earlier.length >= s.bestMinWeeks && zone2 > Math.max(...earlier)) add('best-zone2', 'endurance', Math.round(zone2), REMARK.bestZone2);

  const last = told[0]?.remark ?? null;
  const remark = candidates.find((c) => c.topic !== proofTopic && !(last && last.key === c.key && Math.abs(last.value - c.value) < s.changedBy)) ?? null;
  story.sentences = [proof, ...(remark ? [remark.text] : [])];
  story.remark = remark && { key: remark.key, value: remark.value };

  // La deuxième action : ce qui coince d'abord (sommeil, puis protéines), sauf ce que l'action sport traite déjà.
  const sleepAction =
    weekBed === null || sleep === null
      ? null
      : evenings.length && sleepShort
        ? { problem: true, text: SECOND_ACTION.sameEvenings(evenings.map((e) => e.day)) }
        : weekendLate
          ? { problem: true, text: SECOND_ACTION.weekend(quarter(weekBed + 30)) }
          : sleepShort
            ? { problem: true, text: SECOND_ACTION.earlier(quarter(weekBed - Math.min(need - sleep, 60))) }
            : { problem: false, text: SECOND_ACTION.keepSleep(quarter(weekBed)) };
  const proteinAction =
    weekProtein.length < 3
      ? null
      : proteinShort
        ? { problem: true, text: meal ? SECOND_ACTION.mealProtein(meal) : restDaysShort ? SECOND_ACTION.restDays : SECOND_ACTION.moreProtein }
        : restDaysShort
          ? { problem: true, text: SECOND_ACTION.restDays }
          : { problem: false, text: SECOND_ACTION.keepProtein };
  const options = [
    { rest: 'sleep' as const, action: sleepAction },
    { rest: 'nutrition' as const, action: proteinAction },
  ].filter((o) => o.action !== null && o.rest !== sport?.covers);
  const chosen = options.find((o) => o.action!.problem) ?? options[0];
  if (chosen) [story.action, story.rest] = [chosen.action!.text, chosen.rest];

  story.facts = [
    ...(sleep !== null ? [STORY_FACTS.sleep(sleep)] : []),
    ...(weekScore !== null ? [STORY_FACTS.recovery(Math.round(weekScore))] : []),
    ...(weekProtein.length ? [STORY_FACTS.protein(weekProtein.length - below(weekProtein), weekProtein.length)] : []),
    ...(target > 0 && data.hrMax !== null ? [STORY_FACTS.zone2(zone2, target)] : []),
  ];
  return story;
}

/** Les semaines entières d'avant, hors périodes, sur `bestOfWeeks` semaines. */
function lastWeeksOf(data: ReviewData, week: Range, settings: Settings): Range[] {
  return Array.from({ length: settings.weekStory.bestOfWeeks - 1 }, (_, i) => ({ from: addDays(week.from, -7 * (i + 1)), to: addDays(week.to, -7 * (i + 1)) })).filter(
    (w) => data.historyStart !== null && w.from >= data.historyStart && followedDays(data, w) >= settings.weekStory.minDays && taggedDaysBetween(w.from, w.to, data.periods) < settings.sportReview.taggedDaysPerWeek,
  );
}
