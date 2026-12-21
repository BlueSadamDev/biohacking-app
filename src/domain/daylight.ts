// Durée du jour et lever du soleil (lot 6, étape 4 ; F12 point 5, fiche L13). Calcul pur, sur le téléphone.
// Formules du NOAA (d'après Meeus, « Astronomical Algorithms ») : précision d'environ une minute entre 72°
// de latitude nord et sud. Aucun réseau, aucune localisation : la ville vient de Réglages.

import { SETTINGS, type Settings } from './settings';

export type City = { id: string; name: string; lat: number; lon: number };

const RAD = Math.PI / 180;

/** Ville de la liste (celle par défaut si l'identifiant est inconnu). */
export function cityById(id: string | null | undefined, settings: Settings = SETTINGS): City {
  const list = settings.daylight.cities;
  return list.find((c) => c.id === id) ?? (list.find((c) => c.id === settings.daylight.defaultCity) as City);
}

/** Jour julien de `jd0` (0 h UTC du jour) plus `minutes` ; position du soleil à cet instant. */
function sunPosition(jd: number): { declination: number; equationOfTime: number } {
  const t = (jd - 2451545) / 36525;
  const l0 = (((280.46646 + t * (36000.76983 + t * 0.0003032)) % 360) + 360) % 360;
  const m = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const c =
    Math.sin(m * RAD) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(2 * m * RAD) * (0.019993 - 0.000101 * t) +
    Math.sin(3 * m * RAD) * 0.000289;
  const trueLong = l0 + c;
  const omega = 125.04 - 1934.136 * t;
  const apparent = trueLong - 0.00569 - 0.00478 * Math.sin(omega * RAD);
  const meanObliq = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const obliq = meanObliq + 0.00256 * Math.cos(omega * RAD);
  const declination = Math.asin(Math.sin(obliq * RAD) * Math.sin(apparent * RAD)) / RAD;
  const y = Math.tan((obliq * RAD) / 2) ** 2;
  const equationOfTime =
    4 *
    (y * Math.sin(2 * l0 * RAD) -
      2 * e * Math.sin(m * RAD) +
      4 * e * y * Math.sin(m * RAD) * Math.cos(2 * l0 * RAD) -
      0.5 * y * y * Math.sin(4 * l0 * RAD) -
      1.25 * e * e * Math.sin(2 * m * RAD)) /
    RAD;
  return { declination, equationOfTime };
}

/** Angle horaire (degrés) du lever ; null en jour polaire ou en nuit polaire. */
function hourAngle(latitude: number, declination: number, zenithDeg: number): number | null {
  const cos = Math.cos(zenithDeg * RAD) / (Math.cos(latitude * RAD) * Math.cos(declination * RAD)) - Math.tan(latitude * RAD) * Math.tan(declination * RAD);
  return cos < -1 || cos > 1 ? null : Math.acos(cos) / RAD;
}

export type SunTimes = {
  /** Minutes depuis minuit UTC du jour (peut sortir de 0 à 1440 selon la longitude). */
  riseUtc: number;
  setUtc: number;
  /** Durée du jour en minutes. */
  lengthMinutes: number;
};

/** Lever et coucher du soleil du jour `day` (« 2026-12-21 ») à la ville `city` ; null aux latitudes polaires. */
export function sunTimes(day: string, city: City, settings: Settings = SETTINGS): SunTimes | null {
  const [y, m, d] = day.split('-').map(Number);
  const jd0 = Date.UTC(y, m - 1, d) / 86_400_000 + 2440587.5;
  const zenith = settings.daylight.zenithDeg;
  const at = (minutes: number, sign: 1 | -1): number | null => {
    const pos = sunPosition(jd0 + minutes / 1440);
    const ha = hourAngle(city.lat, pos.declination, zenith);
    return ha === null ? null : 720 - 4 * (city.lon + sign * ha) - pos.equationOfTime;
  };
  // Deux passes : la position du soleil est reprise à l'heure du lever (ou du coucher) trouvée.
  const solve = (sign: 1 | -1): number | null => {
    const first = at(720, sign);
    return first === null ? null : at(first, sign);
  };
  const riseUtc = solve(1);
  const setUtc = solve(-1);
  return riseUtc === null || setUtc === null ? null : { riseUtc, setUtc, lengthMinutes: setUtc - riseUtc };
}

/** Durée du jour en minutes ; null aux latitudes polaires. */
export function dayLengthMinutes(day: string, city: City, settings: Settings = SETTINGS): number | null {
  return sunTimes(day, city, settings)?.lengthMinutes ?? null;
}

/** Décalage du fuseau du téléphone (minutes à ajouter à l'UTC) au milieu du jour `day`, heure d'été comprise. */
export function utcOffsetMinutes(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  return -new Date(y, m - 1, d, 12).getTimezoneOffset();
}

export type Daylight = {
  /** Heures locales, en minutes depuis minuit. */
  sunrise: number;
  sunset: number;
  lengthMinutes: number;
  /** Durée moins celle d'hier, en minutes (décimal). */
  changeMinutes: number;
};

/** Lever, coucher, durée et variation depuis hier, à l'heure locale du téléphone. null aux latitudes polaires. */
export function daylightOn(day: string, city: City, offsetMinutes: number = utcOffsetMinutes(day), settings: Settings = SETTINGS): Daylight | null {
  const today = sunTimes(day, city, settings);
  if (!today) return null;
  const [y, m, d] = day.split('-').map(Number);
  const yesterday = new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
  const before = sunTimes(yesterday, city, settings);
  return {
    sunrise: today.riseUtc + offsetMinutes,
    sunset: today.setUtc + offsetMinutes,
    lengthMinutes: today.lengthMinutes,
    changeMinutes: before ? today.lengthMinutes - before.lengthMinutes : 0,
  };
}
