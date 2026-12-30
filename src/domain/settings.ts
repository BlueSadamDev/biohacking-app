// Réglages de tous les calculs de l'app.
// Aucun seuil ni aucune pondération ne doit être écrit en dur ailleurs :
// pour changer une règle, on change une valeur ici.

/** Règle d'interprétation de la composition corporelle (voir `bodyComposition.rules`). */
export type BodyRule = {
  weight?: readonly ('loss' | 'stable' | 'slow-gain' | 'fast-gain')[];
  strength?: readonly ('up' | 'flat' | 'down')[];
  protein?: readonly ('reached' | 'below')[];
  tone: 'good' | 'mid' | 'neutral';
  text: string;
};

/** Règle du bilan de la semaine (voir `coach.weekly.rules`). */
export type WeeklyRule = {
  section: string;
  field: string;
  op: 'eq' | 'in' | 'gt' | 'lte';
  value: string | number | boolean | readonly (string | number | boolean)[];
  kind: 'worked' | 'stuck';
  text: string;
  /** Action proposée par l'app si le conseil du modèle est refusé (vide pour « ce qui a marché »). */
  action: string;
  /**
   * Décembre 2026 : pourquoi ce point compte, écrit par l'app (sans chiffre), donné au modèle pour qu'il
   * explique sans inventer (« Cela impacte ta récupération » ne disait rien).
   */
  why: string;
  /**
   * Décembre 2026 : question suggérée pour ce point (sinon celle de la rubrique, `coach.questions.bySection`)
   * et relance après une question sur ce sujet ; « Comment alléger ma semaine » était proposé quand la
   * charge baissait.
   */
  question?: string;
  followUp?: string;
};

/**
 * Que faire d'un problème trouvé dans la réponse du coach (voir `coach.guard.policy`) :
 * 'reject' = réponse refusée (nouvel essai puis repli), 'drop' = seule la phrase fautive est retirée,
 * 'accept' = laissé tel quel.
 */
export type GuardPolicy = 'reject' | 'drop' | 'accept';
export type GuardRule =
  | 'number'
  | 'contradiction'
  | 'diagnosis'
  | 'referral'
  | 'formal'
  | 'first-person'
  | 'off-topic'
  | 'unsure'
  | 'meta'
  | 'unmeasured'
  | 'overclaim'
  | 'no-action'
  | 'repeat'
  | 'false'
  | 'hollow';

export const SETTINGS = {
  /** Règle « une valeur par nuit » (cahier des charges, section 3). */
  night: {
    /**
     * Une séance de sommeil qui se termine à partir de cette heure (la veille)
     * compte pour la nuit du lendemain.
     */
    windowStartHour: 18,
    /**
     * Une séance de sommeil qui se termine avant cette heure compte pour la nuit
     * du jour même. Entre `windowEndHour` et `windowStartHour` : sieste, ignorée.
     */
    windowEndHour: 14,
    /**
     * Nuit décalée (décembre 2026) : un jour sans nuit habituelle, un sommeil terminé entre `windowEndHour`
     * et `windowStartHour` compte comme la nuit du jour s'il totalise au moins N minutes endormi
     * (éveils retirés). En dessous : sieste, ignorée.
     */
    lateSleepMinMinutes: 300,
    /** FC au repos de la nuit : centile des mesures retenues (lot 5b : 10e centile, au lieu des 5 plus basses). */
    restingHrPercentile: 0.1,
    /** Nuits coupées (lot 5b) : séances de sommeil d'une même nuit séparées de moins de N minutes réunies. */
    mergeGapMinutes: 60,
    /** Mesures impossibles (lot 5b), écartées avant toute moyenne de la nuit. */
    heartRateMin: 30,
    heartRateMax: 220,
    rmssdMin: 5,
    rmssdMax: 300,
    /**
     * Mesures aberrantes : à plus de N écarts absolus médians de la médiane, à partir de M mesures.
     * L'écart absolu médian est multiplié par `outlierMadScale` (1,4826) pour valoir un écart-type :
     * sans ce facteur, environ 5 % de mesures normales étaient écartées chaque nuit (constaté le 30 novembre).
     */
    outlierMads: 3,
    outlierMadScale: 1.4826,
    outlierMinSamples: 5,
    /**
     * S'il n'y a aucun enregistrement « FC au repos » pendant le sommeil,
     * utiliser à la place les mesures de FC continue prises pendant le sommeil.
     */
    restingHrFallbackToHeartRate: true,
    /** Phases de sommeil (codes Health Connect) qui ne comptent pas comme du sommeil. */
    awakeStageCodes: [1, 3] as readonly number[],
  },

  /** Normes personnelles (cahier des charges, section 5). La nuit du jour n'entre jamais dans sa propre norme. */
  norms: {
    /** HRV : moyenne glissante sur N nuits (nuit du jour comprise). */
    hrvShortWindowDays: 7,
    /** Nombre minimum de nuits pour calculer la moyenne courte. */
    hrvShortWindowMinNights: 3,
    /** HRV : plage normale calculée sur les N nuits précédentes. */
    hrvBaselineDays: 60,
    /** Largeur de la plage normale : moyenne ± k écarts-types. */
    hrvRangeSd: 1,
    /** FC au repos : moyenne des N nuits précédentes. */
    restingHrBaselineDays: 30,
    /** Nombre minimum de nuits pour qu'une norme existe. */
    baselineMinNights: 3,
  },

  /** Calibration : pas de score coloré tant qu'il n'y a pas assez de nuits. */
  calibration: {
    /** Nuits complètes (HRV et FC au repos calculables) nécessaires. */
    requiredNights: 28,
    /** Période sur laquelle on compte ces nuits (jours). */
    windowDays: 60,
  },

  /** Score de récupération 0-100 : somme pondérée de 3 sous-scores. */
  recovery: {
    weights: { hrv: 0.5, restingHr: 0.25, sleep: 0.25 },
    /** Sous-score d'une nuit exactement dans la norme. */
    neutral: 70,
    /** HRV : points gagnés (ou perdus) par écart-type au-dessus (ou au-dessous) de la norme. */
    hrvPointsPerSd: 20,
    /** FC au repos : points perdus par bpm au-dessus de la norme (gagnés en dessous). */
    restingHrPointsPerBpm: 8,
    /** Sommeil : durée dormie qui donne 100 (minutes). */
    sleepTargetMinutes: 7.5 * 60,
    /** Contribution « + » ou « − » si le sous-score s'écarte du neutre de plus de N points. */
    contributionMargin: 5,
  },

  /**
   * Préparation de la nuit (lot 6, étape 1 ; F12 point 2, fiches L6, L7, L8, L19). Dette de sommeil, heure
   * de réveil prévue et heure de coucher conseillée. Un repère, jamais un verdict : aucune alerte.
   */
  sleepPrep: {
    /** Sommeil visé : 7 h 30 par défaut, de 6 h à 10 h, par quarts d'heure (Réglages > Mes cibles). */
    needDefaultMinutes: 7.5 * 60,
    needMinMinutes: 6 * 60,
    needMaxMinutes: 10 * 60,
    needStepMinutes: 15,
    /** Dette : nuits comptées (dernière nuit comprise) et nuits mesurées au minimum. */
    debtNights: 7,
    debtMinNights: 5,
    /** Heure de réveil et coucher habituels : médiane des N dernières nuits du même type de jour. */
    typicalNights: 14,
    typicalMinNights: 5,
    /** Recherche des nuits du même type : au plus N jours en arrière (le week-end n'a que 4 nuits sur 14 jours). */
    lookbackDays: 120,
    /** Jours libres (0 = dimanche) ; les autres jours sont des jours travaillés. */
    freeWeekdays: [0, 6] as readonly number[],
    /** Temps pour s'endormir, retiré de l'heure conseillée. */
    fallAsleepMinutes: 15,
    /** Rattrapage : part de la dette rattrapée chaque soir, au plus N minutes (fiche L19). */
    catchUpShare: 0.25,
    catchUpMaxMinutes: 30,
    /** L'heure conseillée n'est jamais plus de N minutes avant le coucher habituel (fiche L7). */
    maxEarlierThanUsualMinutes: 60,
    /** Lever choisi : le coucher conseillé n'est pas non plus plus de N minutes après le coucher habituel (L7). */
    maxLaterThanUsualMinutes: 60,
    /** Lever choisi (Réglages > Mes cibles et « Ta nuit ») : de 3 h à 14 h, par quarts d'heure, 7 h au départ. */
    wakeMinMinutes: 3 * 60,
    wakeMaxMinutes: 14 * 60,
    wakeStepMinutes: 15,
    wakeDefaultMinutes: 7 * 60,
    /** Arrondi de l'heure conseillée. */
    roundMinutes: 5,
    /** Rappel du coucher : N minutes avant l'heure conseillée. */
    reminderLeadMinutes: 30,
  },

  /**
   * Durée du jour et lever du soleil (lot 6, étape 4 ; F12 point 5, fiche L13). Calcul local (formules du NOAA,
   * d'après Meeus) à partir des coordonnées d'une ville de la liste, arrondies au dixième de degré. Ni réseau,
   * ni localisation du téléphone.
   */
  daylight: {
    defaultCity: 'paris',
    /** Angle du soleil au lever et au coucher : réfraction de l'air et rayon du disque compris. */
    zenithDeg: 90.833,
    /** Villes proposées dans Réglages : latitude et longitude (degrés, est positif), au dixième. */
    cities: [
      { id: 'paris', name: 'Paris', lat: 48.9, lon: 2.4 },
      { id: 'lille', name: 'Lille', lat: 50.6, lon: 3.1 },
      { id: 'strasbourg', name: 'Strasbourg', lat: 48.6, lon: 7.8 },
      { id: 'rennes', name: 'Rennes', lat: 48.1, lon: -1.7 },
      { id: 'brest', name: 'Brest', lat: 48.4, lon: -4.5 },
      { id: 'nantes', name: 'Nantes', lat: 47.2, lon: -1.6 },
      { id: 'lyon', name: 'Lyon', lat: 45.8, lon: 4.8 },
      { id: 'bordeaux', name: 'Bordeaux', lat: 44.8, lon: -0.6 },
      { id: 'toulouse', name: 'Toulouse', lat: 43.6, lon: 1.4 },
      { id: 'montpellier', name: 'Montpellier', lat: 43.6, lon: 3.9 },
      { id: 'marseille', name: 'Marseille', lat: 43.3, lon: 5.4 },
      { id: 'nice', name: 'Nice', lat: 43.7, lon: 7.3 },
      { id: 'bruxelles', name: 'Bruxelles', lat: 50.8, lon: 4.4 },
      { id: 'geneve', name: 'Genève', lat: 46.2, lon: 6.1 },
    ] as readonly { id: string; name: string; lat: number; lon: number }[],
    /** La variation de durée d'un jour à l'autre n'est dite « autant qu'hier » que sous cette valeur (minutes). */
    sameMinutes: 0.5,
  },

  /**
   * Composition corporelle, suite du lot 3 (lot 6, étape 3 ; F12 point 4, fiches M3 et M4). Masse grasse saisie
   * à la main (une estimation : seule la tendance compte), tour de taille mensuel, tri des pesées Zepp.
   * Aucun lien observé sur ces mesures ; jamais de « muscle » ou « gras » conclu d'une seule mesure.
   */
  bodyMeasures: {
    /** Masse grasse acceptée (%), une décimale. */
    fatMinPct: 3,
    fatMaxPct: 60,
    /** Tendance : moyenne sur N jours, au moins N saisies sur ces jours. */
    fatSmoothDays: 14,
    fatMinEntries: 4,
    /** Courbe : moyenne glissante calculée avec au moins N saisies, sur N jours d'historique. */
    fatCurveMinEntries: 2,
    fatChartDays: 56,
    /** Une variation de moins de N points n'est jamais présentée comme un changement. */
    fatChangePoints: 1,
    /** Variation sur N jours : moyenne des N derniers jours moins celle des N jours d'avant. */
    fatChangeDays: 28,
    /** Tour de taille accepté (cm), une décimale. */
    waistMin: 40,
    waistMax: 200,
    /** Un changement de moins de N cm n'est jamais présenté comme un changement (erreur de mesure du même ordre). */
    waistChangeCm: 1,
    /** Variation : mesure la plus proche de N jours avant la dernière, à N jours près. */
    waistChangeDays: 28,
    waistChangeToleranceDays: 10,
    /** Rappel dans le récap du matin quand la dernière mesure date de plus de N jours. */
    waistReminderDays: 30,
    /** Un point par mois, sur N mois. */
    waistChartMonths: 6,
    /** Pesée Zepp gardée dans la tendance : prise au plus N minutes après le réveil et avant le premier repas. */
    weighWakeWindowMinutes: 120,
    /** Légende « N pesées sur 14 jours, M écartées ». */
    weighSummaryDays: 14,
  },

  /** Couleurs d'état (DESIGN.md) : vert ≥ goodMin, corail ≤ lowMax, ambre entre les deux. */
  zones: { goodMin: 67, lowMax: 33 },

  /** Affichage des graphiques de tendance (barres en ambre = valeur défavorable). */
  display: {
    /** FC au repos : barre en ambre si elle dépasse la moyenne 30 j de plus de N bpm. */
    restingHrHighBpm: 3,
    /** Sommeil : barre en ambre en dessous de N minutes. */
    sleepShortMinutes: 6 * 60,
    /** Accueil du soir (heure de coucher d'abord) à partir de cette heure, si une heure est conseillée. */
    eveningFromHour: 18,
    /** Contrôle des données : éléments les plus récents montrés par liste, les autres repliés. */
    diagnosticListShown: 4,
    /**
     * Onglet Tendances (refonte, étape 3) : mot « En hausse / Stable / En baisse » d'une mesure de la nuit, moyenne
     * 7 jours comparée à la moyenne 30 jours. Fenêtres et marges du sommeil et de la FC au repos : celles du coach
     * (`coach.context`), pour que les deux disent la même chose.
     */
    trends: {
      /** Nuits minimum sur 30 jours (avec moins, les deux moyennes seraient presque les mêmes). */
      minLongNights: 14,
      /** HRV « stable » si l'écart est au plus de N % de la moyenne 30 jours. */
      hrvStablePct: 3,
    },
  },

  /** Saisie du matin : poids accepté (kg). */
  entry: { weightMinKg: 30, weightMaxKg: 250 },

  /** Cibles personnelles (écran Réglages) : valeurs par défaut et valeurs acceptées. */
  targets: {
    /** Protéines par kg de poids et par jour. */
    proteinGPerKgDefault: 1.8,
    proteinGPerKgMin: 0.5,
    proteinGPerKgMax: 4,
    /** Calories par jour : pas de valeur par défaut (« à définir »). */
    caloriesMin: 800,
    caloriesMax: 6000,
    sessionsPerWeekDefault: 4,
    sessionsPerWeekMax: 14,
    /** Minutes de zone 2 visées par semaine (lot 3). */
    zone2MinutesDefault: 120,
    zone2MinutesMax: 1500,
    /** Poids moyen utilisé pour la cible de protéines : moyenne sur N jours. */
    weightAverageDays: 7,
  },

  /** Profil cardiaque (calcul de la charge). */
  profile: {
    /** FC max estimée = intercept − slope × âge (formule de Tanaka). */
    hrMaxIntercept: 208,
    hrMaxSlope: 0.7,
    hrMaxMin: 120,
    hrMaxMax: 230,
    /** Âge accepté pour l'année de naissance. */
    ageMin: 10,
    ageMax: 100,
    /** Coefficient du TRIMP de Banister selon le sexe. */
    trimpCoefficient: { male: 1.92, female: 1.67 },
  },

  /** Charge d'entraînement (cahier des charges, section 5) : TRIMP de Banister et ratio aigu / chronique. */
  load: {
    /**
     * Activités et séances (décision du 18 novembre 2026, lot 5b) : toutes les activités comptent dans les
     * zones et la charge ; une séance est une activité d'au moins N minutes, ou de la musculation (types de
     * `strength.sessionTypes`) quelle que soit sa durée. Seules les séances comptent dans le nombre de
     * séances de la semaine, les jours d'entraînement des liens observés et les suggestions.
     */
    sessionMinMinutes: 45,
    /** Activité sans FC (lot 5b) : charge estimée d'après au moins N activités mesurées du même type… */
    estimateMinReferences: 3,
    /** … des N derniers jours. */
    estimateWindowDays: 28,
    /** Ratio en moyennes exponentielles (lot 5b) : jours de mise en route en plus des 28 jours. */
    ewmaWarmupDays: 56,
    /** TRIMP = minutes × FCr × a × e^(k × FCr), FCr = (FC − FC repos) / (FC max − FC repos). */
    trimpA: 0.64,
    /** Une mesure de FC compte au plus pour N secondes (trous de mesure). */
    maxSampleGapSeconds: 120,
    /** Séance sans assez de FC : moins de N mesures ou moins de cette part de la durée couverte. */
    minSamples: 5,
    minCoverage: 0.5,
    /** Charge aiguë et chronique : moyennes par jour sur N jours (aujourd'hui compris). */
    acuteDays: 7,
    chronicDays: 28,
    /**
     * Charge non fiable (ni valeur, ni pastille, ni alerte de charge) quand plus de cette part des minutes
     * d'activité des 28 derniers jours n'a pas assez de fréquence cardiaque (lot 5b ; charge estimée = mesurée).
     */
    maxUnmeasuredShare: 0.25,
    /** Jours d'historique nécessaires avant d'afficher le ratio. */
    calibrationDays: 28,
    /** Seuils du ratio aigu / chronique. */
    underMax: 0.8,
    balancedMax: 1.3,
    highMin: 1.5,
  },

  /**
   * Cible d'effort du jour (lot 5e, F11 point 4, fiche L17 : niveau de preuve faible, coefficients choisis,
   * pas publiés). Base = charge chronique par jour d'hier (moyenne exponentielle sur 28 jours, charge
   * combinée du lot 5d si active). Recalculée à chaque affichage, jamais enregistrée.
   */
  effortTarget: {
    /** Accueil : sous cette part du bas de la cible, « il est temps de bouger » ; au-delà, « tu y es presque ». */
    almostShare: 0.5,
    /** Fourchette = base × [bas, haut] selon la tranche du score : mêmes seuils que les couleurs (`zones`). */
    highScoreFactor: [1.0, 1.5] as readonly [number, number],
    midScoreFactor: [0.6, 1.0] as readonly [number, number],
    /** Tranche basse : fourchette de 0 à base × N. */
    lowScoreFactorMax: 0.5,
    /** Plafond : charge du jour qui porterait le rapport aigu / chronique à N (= `load.balancedMax`). */
    maxRatio: 1.3,
    /** Équivalent en minutes : charge d'une minute à cette part de la réserve cardiaque (effort modéré). */
    moderateHrReserve: 0.6,
    /** Arrondi de la fourchette, du déjà fait et des minutes. */
    roundTo: 5,
    /** Haut de l'échelle de la jauge : haut de la fourchette × N (au moins le déjà fait), arrondi à 10. */
    gaugeHeadroom: 1.25,
  },

  /** Zones cardiaques (lot 3) : temps passé dans chaque zone pendant les séances, FC du Helio Strap. */
  heartZones: {
    /**
     * Bas des zones 2 à 5, en part de la FC max : Z2 dès 60 %, Z3 dès 70 %, Z4 dès 80 %, Z5 dès 90 %.
     * Sous 60 % : zone 1 (échauffement et repos entre les séries compris).
     */
    lowerBounds: [0.6, 0.7, 0.8, 0.9] as readonly number[],
    /** Une mesure de FC compte au plus pour N secondes (trous de mesure). */
    maxSampleGapSeconds: 120,
    /** Séance sans assez de FC : moins de N mesures ou moins de cette part de la durée couverte. */
    minSamples: 5,
    minCoverage: 0.5,
  },

  /** Correction du type d'une activité (lot 7, étape 1). Codes 1001 et 1002 : types propres à Aube. */
  /** « Marche du quotidien » : types regroupés s'ils sont très courts, ou plus courts qu'une séance et calmes. */
  dailyWalk: {
    types: [0, 79] as readonly number[],
    /** En dessous : regroupée quel que soit le cœur (un escalier suffit à le faire monter). */
    alwaysMinutes: 15,
    /** Part du temps en zone 1 au-delà de laquelle le cœur est resté calme. */
    calmShare: 0.5,
    maxMinutesWithoutHr: 20,
  },

  activityCorrection: {
    /** Corrections identiques avant de proposer « Toujours classer ainsi ». */
    rulePromptCount: 2,
    /** Types proposés d'abord : cross training, musculation, escaliers, tapis incliné, randonnée, marche, course. */
    frequentTypes: [1001, 70, 68, 1002, 37, 79, 56] as readonly number[],
    /** Activités où la montée et le poids du sac ont un sens. */
    climbTypes: [37, 79, 68, 1002, 56, 57] as readonly number[],
    elevationMaxM: 5000,
    packMaxKg: 40,
    /** Une activité peut être corrigée pendant N jours. */
    windowDays: 30,
    /** « Ta semaine » : activités des N derniers jours. */
    listDays: 7,
  },

  /** Programme (lot 7, étape 3) : valeurs de départ de docs/PREUVES.md, fiche L20. */
  program: {
    /** Volume : hausse maximale par semaine ; une semaine sur N plus légère ; allègement avant la date. */
    maxWeeklyVolumeRise: 0.1,
    lightWeekEvery: 4,
    lightWeekCut: 0.35,
    taperCuts: [0.4, 0.6] as readonly number[],
    /** Durée des phases, en part du plan ; l'Allègement prend le reste (1 à 2 semaines). */
    phaseShares: { foundation: 1 / 3, development: 1 / 3, specific: 1 / 4 },
    /** En dessous : entretien et allègement seulement. */
    minPhasedWeeks: 6,
    /** Date choisie : au plus tôt et au plus tard, en semaines entières. */
    minWeeks: 2,
    maxWeeks: 104,
    /** Volume de départ : moyenne récente (28 jours, au moins `minBaselineDays` jours hors période), minimum en minutes. */
    baselineDays: 28,
    minBaselineDays: 14,
    startFloorMinutes: 120,
    /** Douleur ou blessure actuelle : départ plus doux. */
    painStartShare: 0.8,
    /** Sortie longue (marche) : hausse maximale par rapport à la plus longue des 30 derniers jours. */
    longSessionMaxRise: 0.2,
    longSessionWindowDays: 30,
    longFloorMinutes: 60,
    /** Sans marche récente : part de la plus longue marche déclarée (12 mois) prise comme départ. */
    declaredLongShare: 0.5,
    /** Sortie longue d'une semaine en ville : part maximale du volume. */
    longShareOfWeek: 0.5,
    /** Sommet : montée visée en une sortie, en part de la plus grosse journée ; montée par heure de sortie (descente comprise). */
    climbTargetShare: 0.8,
    climbPerHour: 200,
    longTargetMinMinutes: 180,
    longTargetMaxMinutes: 420,
    /** Deux jours d'affilée : part de la sortie longue visée chaque jour. */
    twoDaysShare: 0.75,
    /** Étape de contrôle atteinte à partir de cette part de la durée et de la montée. */
    milestoneShare: 0.95,
    /** Types qui comptent comme marche : randonnée, marche, tapis incliné. */
    walkTypes: [37, 79, 1002] as readonly number[],
    /** Sortie en relief : dehors seulement. */
    reliefTypes: [37, 79] as readonly number[],
    /** Week-ends en relief : nombre retenu pour chaque réponse (le bas de la fourchette). */
    reliefWeekends: { none: 0, few: 1, some: 3, many: 6 },
    /** À partir de cette altitude : acclimatation, crampons et piolet. */
    highAltitudeM: 3000,
    /** Douleurs qui excluent la montée et la force des jambes. */
    legPain: ['knee', 'foot', 'hip', 'back'] as readonly string[],
    /** Réponses : bornes, et valeur prudente pour « Je ne sais pas ». */
    hoursMin: 2,
    hoursMax: 12,
    hoursUnknown: 4,
    climbUnknownM: 1000,
    climbMaxM: 3000,
    altitudeMaxM: 8900,
    daysMax: 15,
    walkMaxHours: 24,
    nameMax: 40,
    /** Avis : seuils « Réaliste » puis « Serré » ; le critère le plus faible l'emporte. */
    feasibility: {
      summit: { weeks: [20, 12], hours: [6, 4] },
      '10k': { weeks: [8, 6], hours: [2.5, 2] },
      half: { weeks: [12, 8], hours: [3.5, 2.5] },
      long: { weeks: [18, 14], hours: [5, 3.5] },
      strength: { weeks: [12, 8], hours: [2, 1.5] },
    } as Record<'summit' | '10k' | 'half' | 'long' | 'strength', Record<'weeks' | 'hours', readonly number[]>>,
    reliefFeasibility: [3, 1] as readonly number[],

    /** Course (étape 6 ; fiche L20) : durées visées de la plus longue sortie, choix pratiques. */
    race: {
      distancesKm: { '10k': 10, half: 21.1, marathon: 42.2 },
      longTargetMinutes: { '10k': 75, half: 110, marathon: 180 },
      /** Trail : kilomètres plus un par 100 m de montée, à N minutes chacun ; part de l'épreuve visée en une sortie. */
      trailMinutesPerUnit: 8,
      trailLongShare: 0.6,
      trailLongMinutes: [90, 300] as readonly number[],
      /** À partir de cette taille, le trail suit les seuils du marathon. */
      trailLongUnits: 30,
      trailClimbShare: 0.5,
      trailClimbPerHour: 300,
      trailMaxKm: 170,
      trailMaxClimbM: 10000,
      longSessionMaxRise: 0.1,
      longFloorMinutes: 30,
      types: [56, 57] as readonly number[],
      runsMin: 2,
      runsMax: 5,
      runsUnknown: 3,
      /** Séance intense : une par semaine, à partir de N courses par semaine ; au plus cette part du volume (75 % reste facile). */
      intensityMinRuns: 3,
      intensityMaxShare: 0.25,
      intensityMaxMinutes: 60,
      /** Un temps visé : course plus courte à l'allure de l'épreuve, vérifiée avec la distance de la montre. */
      paceShare: 0.5,
      paceMaxKm: 10,
      paceTolerance: 1.03,
    },

    /** Force (étape 6 ; fiches L20 et L22). */
    strength: {
      sessionsMin: 1,
      sessionsMax: 5,
      sessionsUnknown: 2,
      sessionMaxMinutes: 75,
      /** Avec des jours libres : endurance d'entretien, au plus N séances. */
      enduranceMax: 2,
      /** Séances de la semaine qui contiennent l'exercice visé ; la deuxième est plus légère. */
      liftSessions: 2,
      secondShare: 0.9,
      /** Séries, répétitions et part du 1RM du moment, par phase. */
      sets: {
        foundation: { sets: 3, reps: 8, share: 0.7 },
        development: { sets: 4, reps: 5, share: 0.8 },
        specific: { sets: 4, reps: 3, share: 0.85 },
        maintenance: { sets: 3, reps: 5, share: 0.75 },
        taper: { sets: 2, reps: 3, share: 0.85 },
      },
      stepKg: 2.5,
      maxKg: 600,
      /** Hausse visée du 1RM : « Réaliste » puis « Serré » ; moitié moins après 3 ans de pratique. */
      gain: [0.1, 0.2] as readonly number[],
      experiencedShare: 0.5,
      /** Étape atteinte à partir de cette part de la charge. */
      milestoneShare: 0.98,
      painExcludes: {
        squat: ['knee', 'foot', 'hip', 'back'],
        legpress: ['knee', 'foot', 'hip', 'back'],
        hipthrust: ['knee', 'hip', 'back'],
        deadlift: ['knee', 'hip', 'back', 'shoulder'],
        bench: ['shoulder'],
      } as Record<'squat' | 'bench' | 'deadlift' | 'legpress' | 'hipthrust', readonly string[]>,
    },
  },

  /** Remplacer une séance (lot 9, étape 2 ; F16) : activités proposées d'abord, et efforts d'une séance intense. */
  programReplace: {
    frequentTypes: { climb: [68, 1002, 37, 8, 56, 70], other: [8, 56, 79, 74, 70, 1001] } as Record<'climb' | 'other', readonly number[]>,
    intensity: { effortMinutes: 2, totalMinutes: 15 },
    /** Part du temps d'endurance en intense au-delà de laquelle la semaine est signalée. */
    maxHardShare: 0.25,
  },

  /** Semaine du programme (lot 7, étape 4) : équivalences de docs/PREUVES.md, fiche L21, et choix pratiques. */
  programWeek: {
    /** Séances prévues : durée minimale (sinon, une séance de moins) et maximum de la force des jambes. */
    minSessionMinutes: 30,
    legsMaxMinutes: 60,
    /** Jours entre deux séances exigeantes, quand la récupération par sport n'est pas connue. */
    hardGapDays: 2,
    /** Marche avec sac : une semaine sur N à partir du Développement ; part du poids au début. */
    packEveryWeeks: 2,
    packStartShare: 0.25,
    /** Activité plus courte : ni comparée ni affichée. */
    minActivityMinutes: 20,
    /** Séance prévue la plus proche : au plus N jours d'écart. */
    matchDays: 2,
    /** « Équivalent » et « En partie » : part de la durée (et de la montée) prévue. */
    equivalentShare: 0.8,
    partialShare: 0.4,
    /** Types d'activité qui servent chaque but, tout à fait ou en partie (codes de exerciseTypes.ts). */
    goals: {
      endurance: { full: [56, 57, 37, 79, 1002, 8, 9, 25, 54, 73, 74], partial: [1001, 68, 10, 16, 26, 36, 51] },
      climb: { full: [68, 1002, 37], partial: [8, 9, 56, 57, 25, 79, 73, 74] },
      legs: { full: [70, 81], partial: [1001, 10, 13, 68] },
      long: { full: [79, 37, 56, 57, 1002], partial: [8, 9] },
      // Objectif course : seule la course remplace tout à fait une course.
      longRun: { full: [56, 57], partial: [79, 37, 8, 9, 1002] },
      run: { full: [56, 57], partial: [8, 9, 25, 54, 73, 74, 37, 79, 68, 1002, 1001] },
      intensity: { full: [56, 57], partial: [36, 8, 9, 25, 54, 68, 1001] },
      strength: { full: [70, 81], partial: [13, 10, 1001] },
    } as Record<'endurance' | 'climb' | 'legs' | 'long' | 'longRun' | 'run' | 'intensity' | 'strength', { full: readonly number[]; partial: readonly number[] }>,
    /** Endurance douce : au-delà de cette part en zones 3 à 5, trop intense ; sinon, note d'effort au plus. */
    maxHardShare: 0.4,
    easyMaxRpe: 4,
    /** Séance intense : part en zones 4 et 5, sinon note d'effort ; en dessous de la moitié, séance douce. */
    intenseShare: 0.15,
    intenseMinRpe: 7,
    moderateMinRpe: 5,
    /** Marche classée « montée » à partir de N mètres par heure. */
    walkClimbPerHour: 150,
    /** Semaine régulière : part des séances prévues servies. */
    regularShare: 0.75,
    /** Verdict : dernières semaines comptées, et part servie sous laquelle le plan est à revoir. */
    verdictWeeks: 4,
    reviewShare: 0.5,
    /** Étapes de contrôle manquées à partir desquelles le plan est à revoir. */
    reviewMilestones: 2,
  },

  /** Ajustements proposés (lot 7, étape 5) : choix pratiques, jamais appliqués sans accord. */
  programAdjust: {
    /** Semaine plus légère : une de ces alertes dans les N derniers jours. */
    lightenRules: ['overload', 'illness-or-stress', 'load-high', 'hrv-low', 'resting-hr-high'] as readonly string[],
    alertDays: 3,
    /** Reprise : période finie depuis N jours au plus ; volume repris selon sa durée en jours (la plus longue atteinte). */
    resumeWithinDays: 7,
    resumeShares: [
      { days: 7, share: 0.8 },
      { days: 14, share: 0.7 },
      { days: 28, share: 0.5 },
    ] as readonly { days: number; share: number }[],
    /** Heures en plus : après N semaines finies dans les temps, au maximum prévu ; pas reproposé avant N jours. */
    moreHoursMinWeeks: 4,
    atLimitShare: 0.98,
    moreHoursEveryDays: 28,
  },

  /** Séances de la montre Suunto, importées par fichier FIT (lot 7, étape 2). */
  watch: {
    /** Réunion avec le bracelet : part du plus court des deux enregistrements recouverte par l'autre. */
    joinMinOverlap: 0.5,
    /** Mention « montée manquante » : randonnée. */
    elevationExpectedTypes: [37] as readonly number[],
    /** Taille maximale d'un fichier FIT (Mo). */
    maxFileMb: 20,
    /** Dernières séances affichées dans l'écran d'import. */
    listCount: 10,
  },

  /** Zone travaillée (lot 9, F16) : musculation, haltérophilie, poids du corps et cross training. */
  workZone: { types: [70, 81, 13, 1001] as readonly number[], reviewMinSessions: 4 },

  /** Musculation (lot 3) : saisie de la meilleure série des 3 exercices clés, 1RM estimé (Epley). */
  strength: {
    /**
     * Types de séance Health Connect qui déclenchent la saisie : musculation (70),
     * haltérophilie (81), poids du corps (13), fractionné intense (36).
     */
    sessionTypes: [70, 81, 13, 36] as readonly number[],
    /** Sélecteurs de la saisie : charge (kg) et répétitions. */
    loadStepKg: 2.5,
    loadMinKg: 2.5,
    loadMaxKg: 600,
    /** Charge proposée la première fois (barre olympique vide ; machine ou barre déjà chargée ensuite). */
    loadDefaultKg: { squat: 20, bench: 20, deadlift: 20, legpress: 60, hipthrust: 40 },
    /** Séries au plus par exercice. */
    maxSets: 10,
    repsMin: 1,
    repsMax: 12,
    repsDefault: 5,
    /** Historique affiché (mini-barres) : N semaines. */
    historyWeeks: 12,
    /** « En hausse » : meilleur 1RM des N derniers jours ≥ celui des N jours d'avant × (1 + fraction). */
    recentDays: 21,
    risingFraction: 0.025,
    /** « En baisse » : meilleur 1RM récent < celui d'avant × (1 − fraction). */
    fallingFraction: 0.03,
    /**
     * Stagnation (cahier des charges, section 5) : pas de nouveau record (à `stagnationFraction` près)
     * depuis N jours, avec au moins M saisies sur cette période et un historique plus ancien.
     */
    stagnationFraction: 0.01,
    stagnationDays: 42,
    stagnationMinEntries: 3,
    /** Saisies nécessaires avant d'afficher une tendance. */
    trendMinEntries: 3,
    /** L'alerte de stagnation n'est pas répétée pendant N jours. */
    alertRepeatDays: 14,
  },

  /**
   * Composition corporelle (lot 3) : poids lissé 7 j, tendance sur 28 jours,
   * phrase d'interprétation croisant poids, force et protéines.
   */
  bodyComposition: {
    /** Tendance : pente (droite des moindres carrés) du poids lissé sur N jours, en kg par semaine. */
    trendDays: 28,
    /** Pesées nécessaires sur ces N jours pour calculer la tendance. */
    trendMinWeighings: 14,
    /** Poids « stable » : pente entre −N et +N kg par semaine. */
    stableKgPerWeek: 0.1,
    /** Prise « rapide » au-delà de N kg par semaine (même seuil que l'alerte poids du lot 2). */
    fastGainKgPerWeek: 0.35,
    /** Protéines : moyenne sur N jours avec repas, « atteintes » à 90 % de la cible (nutrition.reachedFraction). */
    proteinDays: 28,
    proteinMinDays: 10,
    /** Cible de poids « atteinte » à ± N kg. */
    targetToleranceKg: 0.5,
    /** Courbe du poids lissé sur la carte : N jours. */
    chartDays: 56,
    /**
     * Règles d'interprétation, dans l'ordre : la première qui correspond donne la phrase.
     * weight : tendance du poids ; strength : tendance de la force (null = inconnue) ;
     * protein : 'reached' | 'below' | null (inconnu). Un critère absent accepte tout.
     * tone : 'good' (vert), 'mid' (ambre) ou 'neutral' (gris).
     */
    rules: [
      { weight: ['slow-gain'], strength: ['up'], protein: ['reached'], tone: 'good', text: 'Profil de prise de muscle : poids en hausse lente, force en hausse et protéines au rendez-vous.' },
      { weight: ['slow-gain'], strength: ['up'], tone: 'mid', text: 'Prise lente et force en hausse : monte tes protéines pour que la prise soit surtout du muscle.' },
      { weight: ['fast-gain'], strength: ['flat', 'down'], tone: 'mid', text: 'Prise plus rapide que ta force : surveille les calories.' },
      { weight: ['fast-gain'], strength: ['up'], tone: 'mid', text: 'Ta force suit, mais la prise est rapide : retire environ 200 kcal par jour pour limiter le gras.' },
      { weight: ['fast-gain'], tone: 'mid', text: 'Prise rapide : surveille les calories et saisis tes séances pour suivre ta force.' },
      { weight: ['slow-gain'], strength: ['flat', 'down'], tone: 'mid', text: 'Poids en hausse sans progrès de force : vérifie ton programme et tes calories.' },
      { weight: ['stable'], strength: ['up'], tone: 'good', text: 'Poids stable et force en hausse : tu gagnes en force sans prendre de gras.' },
      { weight: ['stable'], strength: ['flat', 'down'], tone: 'neutral', text: 'Poids et force stables : pour prendre du muscle, ajoute environ 200 kcal par jour et vise la progression des charges.' },
      { weight: ['loss'], strength: ['up', 'flat'], protein: ['reached'], tone: 'good', text: 'Poids en baisse en gardant ta force : tu perds surtout du gras.' },
      { weight: ['loss'], strength: ['down'], tone: 'mid', text: 'Poids et force en baisse : remonte un peu les calories et garde tes protéines.' },
      { weight: ['loss'], tone: 'neutral', text: 'Poids en baisse : garde tes protéines à la cible pour préserver ton muscle.' },
      { weight: ['slow-gain'], tone: 'neutral', text: 'Prise lente : saisis tes séances de musculation pour savoir si ta force suit.' },
      { weight: ['stable'], tone: 'neutral', text: 'Poids stable : saisis tes séances de musculation pour suivre ta force.' },
    ] as readonly BodyRule[],
  },

  /** Suggestions d'autres sports (lot 3) : combler les manques, avec des activités faciles à Paris. */
  suggestions: {
    /** Endurance douce : minutes de zone 2 sur les N derniers jours (aujourd'hui compris), comparées à la cible hebdomadaire. */
    zone2WindowDays: 7,
    /** Mobilité : aucune séance de ces types (yoga 83, étirements 71, pilates 48) depuis N jours. */
    mobilityTypes: [83, 71, 48] as readonly number[],
    mobilityWindowDays: 21,
    /** Quand plusieurs manques : ordre de priorité (le premier donne la suggestion principale). */
    gapPriority: ['endurance', 'mobility'] as readonly ('endurance' | 'mobility')[],
  },

  /**
   * Liens observés (lot 3, onglet Tendances) : pour chaque paire, on compare deux groupes de jours
   * (situation étudiée / situation de référence) sur le résultat qui suit.
   * Force du lien = écart des moyennes ÷ écart-type commun (« d de Cohen »).
   */
  /**
   * Référentiel des preuves (docs/PREUVES.md, section 4) : valeurs de départ des liens, mises à jour par
   * mes données (mise à jour bayésienne). Effets exprimés « jour avec » moins « jour sans », sur ma propre
   * échelle. { mean, sd } : moyenne et écart-type de la valeur de départ.
   */
  evidence: {
    /** §1 : la valeur de départ compte comme environ N jours de données (jamais plus). */
    priorWeightDays: 10,
    /** M2 : plus petit changement de VFC qui compte = facteur × écart-type de la moyenne 7 nuits (norme 60 j)… */
    hrvSwcFactor: 0.5,
    /** … à défaut, 3 % (M2). */
    hrvSwcFallbackPct: 3,
    /** M2 : moyenne de la semaine seulement avec au moins N nuits mesurées sur 7. */
    hrvMinNightsPerWeek: 3,
    /** L1 : modèle forme / fatigue (durées de départ, grilles de recherche, activation). */
    fitnessFatigue: {
      fatigueDays: 7,
      fatigueGrid: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as readonly number[],
      fitnessDays: 42,
      fitnessGrid: [20, 25, 30, 35, 40, 45, 50, 55, 60] as readonly number[],
      minDays: 60,
      /** Part des jours les plus récents gardée pour la vérification (non utilisée pour le réglage). */
      holdoutShare: 0.2,
    },
    /** L2 : note d'effort demandée N minutes après la séance (lot 5d). */
    sessionRpeDelayMin: 30,
    /** L2 : note d'effort encore demandée par notification jusqu'à N heures après la fin de la séance. */
    sessionRpeMaxDelayHours: 6,
    /** L2 : séances sans note proposées dans l'onglet Sport sur les N derniers jours. */
    sessionRpeListDays: 7,
    /**
     * L9 : temps d'écran du soir (lot 5d). Écran allumé entre `eveningStartHour` h et le début du sommeil
     * principal ; réponses du journal enregistrées en minutes (`choices`) ; moins de `noneBelowMinutes`
     * minutes mesurées comptent pour « Rien » ; au-delà, pastille choisie par les bornes `upperMinutes`
     * (moins d'1 h, 1 à 2 h, plus de 2 h). Mesure tentée pour les N derniers soirs à chaque synchro.
     */
    /**
     * L2 : charge combinant fréquence cardiaque et note d'effort (lot 5d, étape 4). Vérification sur les
     * séances d'endurance (`enduranceTypes`) qui ont les deux charges : au moins `minSessions`, lien
     * (corrélation) d'au moins `minCorrelation` pour activer la règle. Musculation (`strength.sessionTypes`)
     * et escalade (`climbingTypes`) : charge perçue × facteur. Comparaison avant / après affichée
     * `comparisonDays` jours après l'activation.
     */
    effortLoad: {
      enduranceTypes: [8, 9, 25, 37, 54, 56, 57, 68, 73, 74, 1002] as readonly number[],
      climbingTypes: [51] as readonly number[],
      minSessions: 10,
      minCorrelation: 0.5,
      comparisonDays: 14,
    },
    screenTime: {
      eveningStartHour: 21,
      choices: [0, 30, 90, 150] as readonly number[],
      noneBelowMinutes: 5,
      upperMinutes: [60, 120] as readonly number[],
      captureDays: 7,
    },
    /** L3 : séance intense finie moins d'une heure avant le coucher. */
    lateIntenseSession: {
      sleepMin: { mean: -15, sd: 20 },
      hrvMs: { mean: -2, sd: 5 },
      minutesBeforeBed: 60,
      /** « Intense » (décision du 1er décembre 2026) : FC moyenne d'au moins 70 % de la FC max (zone 3 ou plus). */
      intenseHrMaxShare: 0.7,
    },
    /** L4 : alcool (journal oui / non). Par verre (si le journal note un jour le nombre de verres) : −2 ± 1,5 ms, +1,5 ± 1 bpm. */
    alcohol: {
      hrvMs: { mean: -5, sd: 5 },
      nightHrBpm: { mean: 3, sd: 2.5 },
      sleepMin: { mean: -10, sd: 20 },
      hrvMsDay2: { mean: 0, sd: 3 },
    },
    /** L5 : caféine tardive. */
    caffeineLate: {
      sleepMin: { mean: -30, sd: 25 },
      hrvMs: { mean: 0, sd: 5 },
    },
    /** L6 : heure du coucher → durée du sommeil (minutes par heure de coucher plus tardive). */
    bedtime: {
      workdaySleepMinPerHour: { mean: -45, sd: 15 },
      freedaySleepMinPerHour: { mean: -15, sd: 20 },
    },
    /** L7 : régularité du coucher (ms par 30 min d'écart-type de l'heure du coucher). */
    bedtimeRegularity: { hrvMs: { mean: 0, sd: 5 } },
    /** L8 : nuit courte → force (% de 1RM) et énergie (points sur 5). */
    shortNight: {
      strengthPct: { mean: -3, sd: 3 },
      energyPts: { mean: -0.5, sd: 0.5 },
    },
    /** L9 : temps d'écran du soir (minutes par heure d'écran après 21 h). */
    screen: {
      bedtimeMinPerHour: { mean: 13, sd: 10 },
      directSleepMin: { mean: 0, sd: 10 },
      /** Soirs avec une réponse nécessaires avant un résultat (lot 6, étape 4). */
      minDays: 20,
    },
    /** L10 : dernier repas moins de N heures avant le coucher. */
    lateMeal: {
      nightHrBpm: { mean: 2, sd: 2 },
      hrvMs: { mean: -2, sd: 5 },
      hoursBeforeBed: 3,
    },
    /** L11 : repère de protéines (moyenne de la semaine). */
    protein: { referenceGPerKg: 1.6 },
    /** L12 : calories de maintien (fenêtre glissante, énergie d'un kg et sa fourchette). */
    maintenance: {
      windowDaysMin: 21,
      windowDays: 28,
      kcalPerKg: 7700,
      kcalPerKgLow: 1800,
      kcalPerKgHigh: 9400,
    },
    /** L13 : durée du jour (minutes de sommeil par heure de jour en plus). */
    daylength: {
      sleepMinPerHour: { mean: 0, sd: 10 },
      /** Nuits nécessaires, et écart de durée du jour (heures) qu'elles doivent couvrir (lot 6, étape 4). */
      minDays: 120,
      minRangeHours: 3,
    },
    /** L14 : signal de récupération (jamais un diagnostic). */
    illness: { consecutiveNights: 2, respRateRise: 3 },
    /** L15 : sur 12 semaines, +60 min par semaine en zone 2 (bpm de FC au repos). */
    zone2: { restingHrBpmPer12Weeks: { mean: -1, sd: 1.5 } },
  },

  /**
   * Analyses calculées en silence (lot 5b, étape 4) : visibles seulement dans Contrôle des données
   * jusqu'au lot 5c. Calculées au plus une fois par jour.
   */
  analyses: {
    /** Jours nécessaires (avec la donnée étudiée et l'issue) avant un résultat. */
    behaviorMinDays: 30,
    /** Jours « oui » nécessaires pour un comportement (alcool, caféine, repas tardif, séance tardive). */
    behaviorMinYes: 5,
    /**
     * Lot 6b (F13) : habitudes analysées ensemble. Deux habitudes présentes ensemble plus de `linkedShare`
     * du temps (jours « oui » aux deux ÷ jours « oui » à l'une au moins) ne peuvent pas être séparées. La
     * carte dit que l'effet a changé à partir de `adjustedChangeShare` d'écart avec l'effet sans les autres.
     */
    linkedShare: 0.7,
    adjustedChangeShare: 0.25,
    /**
     * Lot 6b (F13) : récupération par sport. Au moins `minSessions` séances sur `windowDays` jours, et
     * `minNights` nuits utilisables pour chacun des `maxDays` jours qui suivent. La HRV est revenue dans la
     * norme quand l'écart moyen n'est pas plus bas que −`backWithinSd` écart-type (valeur de départ).
     */
    sportRecovery: { windowDays: 180, minSessions: 6, minNights: 4, maxDays: 3, backWithinSd: 0.5 },
    /** L12 : pesées minimales dans la fenêtre de 28 jours pour tracer la tendance du poids. */
    maintenanceMinWeighings: 8,
    scoreEnergyMinDays: 30,
    scoreStrengthMinSessions: 10,
    /** Pénalité ridge des régressions à conditions égales (heure du coucher, charge, week-end). */
    ridgeLambda: 1,
    bootstrapResamples: 300,
    /** Certitude en mots : écart à zéro en écarts-types de l'estimation (forte ≥ 2,58 ; moyenne ≥ 1,96). */
    strongZ: 2.58,
    moderateZ: 1.96,
    /** Calories de maintien : largeur de la fourchette (kcal) pour une certitude forte, moyenne. */
    maintenanceStrongWidth: 300,
    maintenanceModerateWidth: 600,
    /** Forme / fatigue : gain de prévision sur les jours de vérification pour une certitude forte, moyenne. */
    fitnessStrongGain: 0.15,
    fitnessModerateGain: 0.05,
    /**
     * Forme / fatigue (lot 5c) : certitude plafonnée à « faible » si la fourchette de la durée de fatigue est
     * plus large que N jours, ou si l'estimation tombe au bord des durées testées (données qui ne départagent
     * pas les durées).
     */
    fitnessMaxRangeDays: 4,
    /** Validation du score : valeurs de départ des corrélations (L16 : faible à modérée). */
    scoreEnergyPrior: { mean: 0.2, sd: 0.1 },
    scoreStrengthPrior: { mean: 0.1, sd: 0.15 },
    /** Force : écart à la tendance des N dernières séances du même exercice. */
    strengthTrendSessions: 4,
    /** Garde-fou de plausibilité (docs/PREUVES.md, section 5) : un sens inattendu demande N fois plus de jours. */
    unexpectedFactor: 2,
    /** Historique des découvertes : « confirmé » après N jours d'affilée avec une certitude forte. */
    confirmedAfterDays: 14,
    /** Calcul du jour : après l'arrivée de la nuit, ou à partir de N heures si la nuit manque. */
    runWithoutNightHour: 12,
  },

  /** Affichage des analyses dans Tendances (lot 5c, étape 2). */
  insights: {
    /** Validation du score : à partir de cette corrélation, le score suit « bien » (sinon « peu ») l'énergie ou la force. */
    scoreGoodR: 0.3,
  },

  correlations: {
    windowDays: 90,
    /** Jours comparables nécessaires (tous groupes confondus), et minimum par groupe. */
    minDays: 20,
    minPerGroup: 5,
    /** Régularité : même sens dans la 1re et la 2e moitié de la période, avec au moins N jours par groupe dans chaque moitié. */
    minPerGroupPerHalf: 2,
    /** Seuils de force (valeur absolue du d de Cohen). Sous `weak`, le lien n'est pas affiché. */
    weak: 0.3,
    moderate: 0.5,
    strong: 0.8,
    /** Au plus N liens affichés, du plus fort au plus faible. */
    maxShown: 3,
    /** Séance « du soir » : commencée à partir de cette heure. */
    lateSessionHour: 20,
    /**
     * Comportements du journal (lot 5a) : beaucoup plus de paires testées, donc règles plus strictes
     * contre les faux liens : lien au moins « modéré » (d ≥ `moderate`) et au moins N jours « oui »
     * et N jours « non » dans chaque moitié de la période.
     */
    behaviorMinEffect: 0.5,
    behaviorMinPerGroupPerHalf: 3,
    /** Lot 5b : écart de chaque nuit à la moyenne des N nuits précédentes (au moins M nuits). */
    normDays: 30,
    normMinNights: 7,
    /** Lot 5b : correction de Benjamini–Hochberg sur toutes les paires testées (taux de fausses découvertes). */
    fdrQ: 0.1,
    /** Lot 5b : test de permutation de chaque paire (nombre de redistributions au hasard). */
    permutations: 500,
    /**
     * Lot 5b, liste fermée du référentiel (docs/PREUVES.md) : seuls ces comportements du journal sont testés
     * (alcool L4, caféine L5, écran L9, repas tardif L10). Les autres restent dans le journal, sans lien testé.
     */
    evidenceBehaviors: ['alcohol', 'caffeine', 'screen', 'late-meal'] as readonly string[],
  },

  /**
   * Nutrition : la cible de protéines est « atteinte » à partir de cette part (DESIGN.md : 90 %).
   * Les calories sont un plafond : respectées à la cible ou en dessous (pas de marge).
   */
  nutrition: {
    /**
     * Apps d'origine des repas comptés (lot 5b) : Suivi macro seulement. D'autres apps (Zepp…) écrivent
     * aussi des repas dans Health Connect : ils sont gardés en base mais ne comptent pas (double comptage).
     */
    mealOrigins: ['com.lebilab.suivimacros'] as readonly string[],
    reachedFraction: 0.9,
    /** Fenêtre du compteur « Sous la cible · n jours sur 7 ». */
    weekDays: 7,
    /**
     * Enregistrements écrits à moins de N minutes d'écart = un seul repas (F12, avancé le 16 décembre 2026) :
     * Suivi macro écrit un enregistrement par aliment.
     */
    mealGapMinutes: 45,
    /**
     * Repas protéiné (lot 6, étape 2 ; fiche L18) : au moins N g de protéines par kg de poids (poids moyen
     * 7 jours), repère de N repas protéinés par jour. L'action arrondit ce qui manque au repas le plus pauvre.
     * Un repère, pas un verdict : aucune alerte, aucun effet sur le score.
     */
    proteinMealGPerKg: 0.4,
    proteinMealsPerDay: 3,
    proteinMealRoundG: 5,
  },

  /** Alertes (cahier des charges, sections 4 F2 et 5). */
  alerts: {
    /**
     * Écran Alertes (lot 5b) : alertes des N derniers jours (aujourd'hui compris) ; au-delà, ou dès l'avis
     * « Fausse alerte », elles passent dans l'historique (rien n'est supprimé).
     */
    recentDays: 7,
    /** Au plus N alertes par jour. */
    maxPerDay: 2,
    /** Une même alerte n'est pas répétée pendant N jours, sauf si elle s'aggrave (niveau supérieur). */
    repeatDays: 3,
    /** Alerte « qui persiste » : N fois sur les M derniers jours → rappel « avis médical ». */
    persistentCount: 3,
    persistentWindowDays: 14,
    /** HRV : N nuits d'affilée sous la plage normale. */
    hrvConsecutiveNights: 3,
    /**
     * Seuil propre à l'alerte HRV basse (lot 5c, F9) : moyenne − k écarts-types. Même valeur de départ que
     * `norms.hrvRangeSd`, mais l'ajuster ne change ni la norme affichée ni le score.
     */
    hrvLowSd: 1,
    /** FC au repos : plus de N bpm au-dessus de la moyenne 30 j, pendant M jours d'affilée. */
    restingHrDeltaBpm: 5,
    restingHrDays: 2,
    /** Sommeil court : moins de N minutes, au moins `shortNights` nuits sur les `windowNights` dernières. */
    sleepShortMinutes: 6 * 60,
    sleepShortNights: 3,
    sleepWindowNights: 4,
    /** Heure de coucher : écart entre le plus tôt et le plus tard sur N nuits (au moins `bedtimeMinNights`). */
    bedtimeWindowNights: 7,
    bedtimeMinNights: 5,
    bedtimeSpreadMinutes: 90,
    /** Charge : sous-charge pendant N jours d'affilée. Combinaison « surcharge » au-dessus de `overloadRatio`. */
    underloadDays: 14,
    overloadRatio: 1.3,
    /** Poids : tendance de la moyenne 7 j sur N semaines, en kg par semaine. */
    weightWeeks: 3,
    weightGainMaxKgPerWeek: 0.35,
    weightLossMaxKgPerWeek: 0.75,
    /** Protéines : sous la cible plus de N jours sur les M derniers jours complets (avec repas). */
    proteinWindowDays: 7,
    proteinMaxDaysBelow: 3,
  },

  /**
   * Ajustement des seuils d'alerte d'après les avis (lot 5c, F9 ; valeurs du 7 décembre 2026, confirmées le 8 décembre 2026).
   * Pour un type d'alerte : au moins `minFeedback` avis sur les `windowDays` derniers jours, dont au moins
   * `falseShare` et au moins `minFalse` « Fausse alerte » → proposition d'assouplir d'un cran. Au plus
   * `maxSteps` crans au-dessus du seuil d'origine, un ajustement tous les `cooldownDays` jours.
   */
  alertTuning: {
    windowDays: 60,
    minFeedback: 5,
    falseShare: 0.4,
    minFalse: 3,
    maxSteps: 2,
    cooldownDays: 30,
    /**
     * Alertes qu'on peut assouplir : réglage de `alerts` modifié et valeur d'un cran (signe = sens de
     * l'assouplissement). Les autres alertes, dont « fatigue ou stress », ne sont jamais assouplies.
     */
    steps: {
      'hrv-low': { setting: 'hrvLowSd', step: 0.25 },
      'resting-hr-high': { setting: 'restingHrDeltaBpm', step: 1 },
      'sleep-short': { setting: 'sleepShortMinutes', step: -15 },
      'bedtime-irregular': { setting: 'bedtimeSpreadMinutes', step: 15 },
      'protein-low': { setting: 'proteinMaxDaysBelow', step: 1 },
    },
  },

  /** Plage silencieuse par défaut : aucune notification d'alerte entre ces heures. */
  quietHours: {
    defaultStart: { hour: 22, minute: 0 },
    defaultEnd: { hour: 7, minute: 0 },
    /** Pas de réglage des heures de la plage (minutes). */
    stepMinutes: 30,
  },

  /** Sauvegarde automatique et son rappel (lot 10, F17). */
  backup: {
    /** Au plus une sauvegarde tous les N jours. */
    everyDays: 7,
    /** Sauvegardes automatiques gardées dans le dossier. */
    keep: 4,
    /** Notification quand la sauvegarde automatique échoue depuis N jours. */
    failingDays: 14,
    /** Notification quand aucune sauvegarde (automatique ou manuelle) depuis N jours. */
    staleDays: 30,
    /** Au plus une notification de sauvegarde tous les N jours. */
    remindEveryDays: 7,
    folderPrefix: 'Aube-sauvegarde-',
  },

  /** Notifications du lot 10 (F17). */
  reminders: {
    /** Appli qui écrit les données du bracelet dans Health Connect. */
    braceletOrigin: 'com.huami.watch.hmwatchmanager',
    /** Bracelet silencieux : rien reçu depuis N heures, puis un nouveau rappel tous les M jours. */
    silentHours: 24,
    silentRepeatDays: 3,
    /** La dernière synchro doit dater de moins de N heures (sinon on ne sait pas si le bracelet se tait). */
    syncFreshHours: 2,
    /** Une notification dont l'heure est passée de plus de N minutes n'est pas envoyée. */
    maxLateMinutes: 180,
    proteinTime: { hour: 19, minute: 0 },
    proteinMinMissingG: 30,
    proteinRoundG: 5,
    /** Séances restantes : vendredi (0 = dimanche). */
    sessionsWeekday: 5,
    sessionsTime: { hour: 12, minute: 30 },
    reviewWeekday: 0,
    reviewTime: { hour: 18, minute: 0 },
    /** Fatigue légère : FC au repos au moins N bpm au-dessus de la moyenne 30 j, la nuit d'une HRV sous la norme. */
    fatigueRestingHrDeltaBpm: 3,
    /** Alertes qui disent déjà la même chose : la phrase de fatigue se tait. */
    fatigueAlerts: ['overload', 'illness-or-stress', 'hrv-low', 'resting-hr-high'],
    /** Record de force : au moins N saisies du même exercice avant. */
    recordMinPrevious: 2,
  },

  /** Suivi d'une gêne (lot 11, F18). */
  pain: {
    /** Sans confirmation pendant N jours, la gêne est considérée comme terminée. */
    lapseDays: 3,
    /** Proposer de remplacer les séances : gêne forte, ou présente depuis N jours ; au-delà, un professionnel. */
    replaceDays: 3,
    professionalDays: 14,
    /** Séances du programme qui sollicitent la zone (la force suit `program.strength.painExcludes`). */
    sessions: {
      knee: ['climb', 'legs', 'long', 'run', 'intensity'],
      foot: ['climb', 'legs', 'long', 'run', 'intensity'],
      hip: ['climb', 'legs', 'long', 'run', 'intensity'],
      back: ['climb', 'legs', 'long'],
      shoulder: [],
      other: [],
    } as Record<'knee' | 'foot' | 'hip' | 'back' | 'shoulder' | 'other', readonly string[]>,
    /** Endurance sans impact : vélo, vélo d'appartement, elliptique, natation. */
    noImpactTypes: [8, 9, 25, 73, 74] as readonly number[],
    /** Type proposé d'avance sur l'écran « Remplacer la séance ». */
    suggestedType: 8,
  },

  /** Carte « Les prochains jours » (lot 11, F18) : repère de charge, jamais une prévision de forme. */
  nextDays: {
    /** La charge est regardée N jours après aujourd'hui (demain : le choix ; ensuite : mon rythme moyen). */
    horizonDays: 3,
    /** Au moins N séances mesurées sur les 28 derniers jours. */
    minSessions: 4,
    /** Séances du programme estimées avec la moitié la moins chargée de mes séances. */
    easyKinds: ['endurance', 'climb', 'long'] as readonly string[],
  },

  /** Séance ajoutée à la semaine (lot 12, F19) : durée proposée et bornes (minutes). */
  programExtra: { defaultMinutes: 45, minMinutes: 15, maxMinutes: 300, stepMinutes: 5 },

  /** Export CSV : séparateur adapté à Excel en français. */
  csv: { separator: ';', decimalComma: true },

  /** Notification du récap du matin. */
  notification: {
    /** Heure par défaut (modifiable dans Réglages). */
    defaultHour: 7,
    defaultMinute: 30,
    /** Pas de réglage de l'heure (minutes). */
    stepMinutes: 15,
    /**
     * Notifications programmées à l'avance (jours). Si la tâche de fond ne tourne pas
     * pendant quelques jours, le rappel arrive quand même (avec un texte générique).
     */
    daysAhead: 7,
  },

  /** Coach IA local (lot 4) : modèle attendu, choisi au test de faisabilité (docs/RAPPORT_LOT_4_MODELE.md). */
  coach: {
    model: {
      label: 'LFM2.5 1.2B Instruct (Q4_K_M)',
      fileName: 'LFM2.5-1.2B-Instruct-Q4_K_M.gguf',
      /** Taille exacte du fichier (octets) : premier contrôle, instantané. */
      sizeBytes: 730_895_168,
      /** Empreinte SHA-256 du fichier : second contrôle (fichier exact et intact). */
      sha256: 'b1b3de114215d9507409a662a501a631095a479a419584e8a2ded6304b19b4f5',
      /** Adresse figée (version précise), affichée pour le téléchargement depuis l'ordinateur. */
      downloadUrl:
        'https://huggingface.co/LiquidAI/LFM2.5-1.2B-Instruct-GGUF/resolve/8ed288026e23958ad9dfa92d53ed773a8eee7125/LFM2.5-1.2B-Instruct-Q4_K_M.gguf',
    },
    /**
     * Autres modèles acceptés à l'import (un seul installé à la fois ; on change depuis l'écran Modèle du coach).
     * Luth-LFM2 1.2B : version de LFM2 entraînée en français (quantification Q4_K_M de mradermacher).
     * Essai de décembre 2026 (Pixel 11, 12 Go de mémoire vive) : deux modèles plus gros, écartés au lot 4
     * seulement pour leur taille sur le S21. Gemma 4 E2B (Google, conversion Q4_0 de ggml-org, l'équipe
     * de llama.cpp) et Qwen 3.5 2B (Alibaba, quantification Q4_K_M d'Unsloth), licence Apache 2.0 tous deux.
     */
    alternativeModels: [
      {
        label: 'Luth-LFM2 1.2B (Q4_K_M)',
        fileName: 'Luth-LFM2-1.2B.Q4_K_M.gguf',
        sizeBytes: 730_895_296,
        sha256: '9ca9c9a4f53ec05855434061a65f541e1336a47fa7fdc38a2215b6a6e4e7d18d',
        downloadUrl:
          'https://huggingface.co/mradermacher/Luth-LFM2-1.2B-GGUF/resolve/5f91c560983cf8874def628fd4a3fb5ef7333a16/Luth-LFM2-1.2B.Q4_K_M.gguf',
      },
      {
        label: 'Gemma 4 E2B (Q4_0)',
        fileName: 'gemma-4-E2B-it-Q4_0.gguf',
        sizeBytes: 2_841_481_184,
        sha256: '8e30dff3ac4c8434c49a7036fa15564bdbb6044e42bf04550bf1a096ad7e6a52',
        downloadUrl:
          'https://huggingface.co/ggml-org/gemma-4-E2B-it-GGUF/resolve/2a8538c2e2d4687953a86c422c7c623cfd022880/gemma-4-E2B-it-Q4_0.gguf',
      },
      {
        label: 'Qwen 3.5 2B (Q4_K_M)',
        fileName: 'Qwen3.5-2B-Q4_K_M.gguf',
        sizeBytes: 1_280_835_840,
        sha256: 'aaf42c8b7c3cab2bf3d69c355048d4a0ee9973d48f16c731c0520ee914699223',
        downloadUrl:
          'https://huggingface.co/unsloth/Qwen3.5-2B-GGUF/resolve/f6d5376be1edb4d416d56da11e5397a961aca8ae/Qwen3.5-2B-Q4_K_M.gguf',
      },
    ] as readonly { label: string; fileName: string; sizeBytes: number; sha256: string; downloadUrl: string }[],
    /**
     * Espace libre demandé avant l'import : le sélecteur copie d'abord le fichier,
     * puis il est déplacé dans l'espace privé de l'app. Marge en plus de la taille du fichier (octets).
     */
    freeSpaceMarginBytes: 300 * 1024 * 1024,
    /**
     * Essais du coach (décembre 2026, comparaison des modèles) : dernières rédactions gardées, avec le modèle,
     * le nombre d'essais, l'issue et la durée (jamais le texte). Visibles dans Contrôle des données.
     */
    runsKept: 100,
    /**
     * Résumé chiffré donné au coach (étape C2) : seule source de chiffres du coach.
     * Fenêtres courte et longue (jours, aujourd'hui compris) et nuits minimum pour une moyenne.
     */
    context: {
      shortDays: 7,
      longDays: 30,
      minNights: 3,
      /** Alertes reprises dans le résumé : celles des N derniers jours. */
      alertDays: 7,
      /** Tendance 7 j / 30 j : « en hausse » ou « en baisse » au-delà de cet écart, sinon « stable ». */
      recoveryTrendPoints: 3,
      sleepTrendMinutes: 20,
      /** FC au repos « comme d'habitude » si l'écart à la moyenne 30 j est sous N bpm. */
      restingHrUsualBpm: 1,
      /** Protéines : verdict sur 7 jours seulement avec au moins N jours de repas enregistrés. */
      minNutritionDays: 4,
      /** Lot 5e : résultats d'expériences terminées repris dans le résumé (les plus récents, avec une conclusion). */
      maxExperimentResults: 3,
      /** « Pourquoi ? » d'un résultat de sens contraire à la recherche (destiné au modèle, sans chiffre). */
      experimentUnexpected:
        'Un résultat de sens contraire à la recherche est souvent un hasard du calendrier : il reste à confirmer par une nouvelle expérience.',
    },
    /**
     * Génération (étape C3). Partage des rôles : l'app écrit le constat chiffré (« Chiffres utilisés »),
     * le modèle n'écrit que l'explication et l'action, SANS aucun chiffre. Longueur limitée,
     * une seconde chance, puis un conseil de repli.
     */
    /** Réponses écrites par l'app (22 décembre 2026, coachAnswers.ts et texts/coachAnswers.ts). */
    answers: {
      /** Question tapée plus longue que N mots : trop précise pour une réponse écrite, le modèle répond. */
      maxWords: 14,
      /** « Comment améliorer mon sommeil ? » : alcool ou caféine cités s'ils sont notés au moins N jours sur 7. */
      behaviorMinDays: 2,
      /** Zone 2 manquante : deux sorties au-delà de N minutes ; une sortie dure au moins N minutes. */
      zone2SplitMinutes: 60,
      zone2MinOuting: 20,
    },
    generation: {
      maxTokens: 200,
      /** Fiches « À savoir » données au modèle pour une question tapée (au plus N sujets). */
      topicNotes: 2,
      maxAttempts: 2,
      /** Rubriques du constat pour une question ou un « Pourquoi ? » (au plus N). */
      factSections: 3,
      /** Rubriques du constat du bilan de la semaine (celles qui sont disponibles). */
      weeklySections: ['recovery', 'sleep', 'hrv', 'restingHr', 'load', 'zone2', 'nutrition', 'strength', 'weight', 'discoveries', 'experiments', 'program'] as readonly string[],
      /** Actions numérotées dans le bilan de la semaine (exactement). */
      weeklyMaxActions: 2,
      /** Bilan : essais du modèle avant le repli de l'app, et phrases gardées pour la synthèse. */
      weeklyMaxAttempts: 3,
      /** Phrases de la synthèse, une par point (au plus N, décembre 2026 : 2 était trop court). */
      weeklySynthesisSentences: 4,
    },
    /**
     * Sujets d'une question libre : mots-clés (expressions régulières, sans majuscules) → rubriques
     * du résumé mises en tête. Sans mot-clé reconnu : tout le résumé, dans l'ordre habituel.
     */
    focus: [
      // Lot 7 : programme en cours (en tête : « ma prochaine séance » parle du programme).
      { pattern: '\\bprogramme|mon objectif|sommet|ascension|prochaine s[ée]ance|s[ée]ances? pr[ée]vue|sortie longue', sections: ['program', 'load'] },
      // Lot 5e : expériences et cible d'effort du jour (en tête : sujet principal même si la question parle aussi de charge ou de caféine).
      { pattern: 'expérience|experience|tirage|tiré au sort|tire au sort|consigne', sections: ['experiments', 'proposal'] },
      // Lot 6b : récupération par sport (espacement des séances).
      { pattern: '(r[ée]cup|apr[èe]s).{0,30}(course|courir|s[ée]ance|muscu|v[ée]lo|natation|rando)|entre (deux|mes) (courses|s[ée]ances|sorties)|espacer', sections: ['sportRecovery', 'load'] },
      { pattern: 'cible d.effort|effort du jour|repère|repere|fourchette|combien.{0,20}(entra[iî]n|effort)', sections: ['effortTarget', 'load'] },
      { pattern: 'prot[ée]ine|manger|mange|nutrition|calorie|repas|alimentation', sections: ['nutrition', 'weight'] },
      // Lot 6 : dette de sommeil et heure de coucher conseillée (en tête : sujet principal).
      { pattern: '\\bdette|heure.{0,15}(coucher|dormir)|(me|se|te) couch|quand.{0,20}(me )?couch|coucher conseill|sommeil en retard|rattrap[^?]{0,30}sommeil', sections: ['sleepPrep', 'sleep'] },
      // Lot 6, étape 4 : durée du jour et heures du soleil (rattachées à la préparation de la nuit).
      { pattern: 'soleil|lumi[èe]re|dur[ée]e du jour|jours? (court|long)|hiver|[ée]t[ée]\\b', sections: ['sleepPrep', 'sleep'] },
      { pattern: 'sommeil|dormi|dormir|\\bdor[st]\\b|nuit|coucher|sieste|réveil|reveil', sections: ['sleep', 'recovery'] },
      { pattern: 'hrv|variabilit', sections: ['hrv', 'recovery'] },
      { pattern: 'fc au repos|fréquence cardiaque|pouls|bpm|\\bfc\\b', sections: ['restingHr', 'recovery'] },
      { pattern: 'charge|entra[iî]nement|séance|seance|surcharge', sections: ['load', 'zone2'] },
      { pattern: 'zone 2|endurance|cardio|course|courir', sections: ['zone2', 'load'] },
      { pattern: 'force|exercice|stagn|record|squat|développé|developpe|soulevé|souleve|1rm|muscu', sections: ['strength', 'nutrition'] },
      { pattern: 'poids|gras|muscle|maigrir|grossir|kilo', sections: ['weight', 'nutrition', 'strength'] },
      { pattern: 'récup|recup|forme|fatigu|énergie', sections: ['recovery', 'hrv', 'restingHr', 'sleep'] },
      // Lot 5c : découvertes des analyses (alcool, caféine, résultats « à conditions égales »).
      { pattern: 'alcool|caf[ée]ine|café|découverte|decouverte|analyse', sections: ['discoveries'] },
    ] as readonly { pattern: string; sections: readonly string[] }[],
    /**
     * Bilan de la semaine (étape C4) : l'app décide elle-même ce qui a marché et ce qui coince,
     * d'après les verdicts du résumé. Une règle s'applique si la valeur `field` de la rubrique
     * `section` vérifie `op` / `value`. `action` : action proposée par l'app si le conseil du modèle est
     * refusé (pour « ce qui coince » : corriger ; pour « ce qui a marché » : garder).
     * Les règles d'une même rubrique sont testées dans l'ordre ; la première qui s'applique compte.
     */
    weekly: {
      // Ordre = priorité d'affichage (au plus `maxItems`) : d'abord ce sur quoi on agit directement
      // (charge, sommeil, protéines), puis leurs conséquences (HRV, récupération).
      rules: [
        { section: 'load', field: 'status', op: 'in', value: ['rising', 'high'], kind: 'stuck', text: 'ta charge d’entraînement augmente', action: 'Remplace une séance intense par une séance légère ou de mobilité.', why: 'une hausse rapide de la charge accumule de la fatigue plus vite que le corps ne récupère', question: 'Ma charge d’entraînement est-elle trop élevée ?', followUp: 'Comment alléger ma semaine sans perdre en forme ?' },
        { section: 'load', field: 'status', op: 'eq', value: 'under', kind: 'stuck', text: 'ta charge d’entraînement baisse', action: 'Ajoute une séance modérée cette semaine.', why: 'une charge plus basse que d’habitude laisse retomber la forme construite les semaines précédentes', question: 'Comment reprendre l’entraînement progressivement ?', followUp: 'Comment garder ma forme quand je m’entraîne moins ?' },
        { section: 'load', field: 'status', op: 'eq', value: 'balanced', kind: 'worked', text: 'ta charge d’entraînement suit ton rythme habituel', action: 'Garde le même volume d’entraînement la semaine prochaine.', why: 'une charge régulière permet de progresser sans accumuler de fatigue' },
        { section: 'sleep', field: 'belowTarget', op: 'eq', value: true, kind: 'stuck', text: 'ton sommeil reste sous la durée visée', action: 'Couche-toi 30 minutes plus tôt les soirs de semaine.', why: 'c’est pendant le sommeil que le corps récupère des séances et consolide les progrès' },
        { section: 'sleep', field: 'belowTarget', op: 'eq', value: false, kind: 'worked', text: 'ton sommeil atteint la durée visée', action: 'Garde tes horaires de coucher actuels.', why: 'un sommeil suffisant permet de récupérer des séances et de consolider les progrès' },
        // Seuil identique à l'alerte protéines (alerts.proteinMaxDaysBelow).
        { section: 'nutrition', field: 'proteinDaysBelow7d', op: 'gt', value: 3, kind: 'stuck', text: 'tes protéines restent souvent sous ta cible', action: 'Ajoute une portion de protéines à un repas chaque jour.', why: 'les protéines servent à réparer et à construire le muscle après les séances' },
        { section: 'nutrition', field: 'proteinDaysBelow7d', op: 'lte', value: 3, kind: 'worked', text: 'tes protéines atteignent le plus souvent ta cible', action: 'Garde tes apports en protéines au même niveau.', why: 'des protéines suffisantes aident le muscle à se réparer et à se construire' },
        { section: 'zone2', field: 'zone2Reached', op: 'eq', value: false, kind: 'stuck', text: 'l’endurance douce (zone 2) manque', action: 'Ajoute une sortie d’endurance douce en zone 2.', why: 'l’endurance douce développe le fond et aide à mieux récupérer entre les séances intenses' },
        { section: 'zone2', field: 'zone2Reached', op: 'eq', value: true, kind: 'worked', text: 'ta cible d’endurance douce (zone 2) est atteinte', action: 'Garde ta séance d’endurance douce en zone 2.', why: 'l’endurance douce développe le fond et aide à récupérer entre les séances intenses' },
        { section: 'hrv', field: 'position', op: 'eq', value: 'below', kind: 'stuck', text: 'ta HRV est sous ta norme', action: 'Garde une journée légère ou de mobilité après chaque grosse séance.', why: 'une HRV sous ta norme signale souvent une fatigue accumulée' },
        { section: 'hrv', field: 'position', op: 'in', value: ['within', 'above'], kind: 'worked', text: 'ta HRV reste dans ta norme', action: 'Garde l’alternance entre séances intenses et journées plus légères.', why: 'une HRV dans ta norme montre que ton corps encaisse bien l’entraînement' },
        { section: 'recovery', field: 'trend', op: 'eq', value: 'en baisse', kind: 'stuck', text: 'ta récupération baisse', action: 'Allège une séance cette semaine.', why: 'la fatigue s’accumule plus vite qu’elle ne se dissipe' },
        { section: 'recovery', field: 'trend', op: 'eq', value: 'en hausse', kind: 'worked', text: 'ta récupération progresse', action: 'Garde le même rythme de séances et de repos.', why: 'ton corps récupère mieux de tes séances' },
        { section: 'strength', field: 'squatTrend', op: 'eq', value: 'rising', kind: 'worked', text: 'ton squat progresse', action: 'Continue ton programme de squat tel quel.', why: 'ton programme actuel porte ses fruits' },
        { section: 'strength', field: 'benchTrend', op: 'eq', value: 'rising', kind: 'worked', text: 'ton développé couché progresse', action: 'Continue ton programme de développé couché tel quel.', why: 'ton programme actuel porte ses fruits' },
        { section: 'strength', field: 'deadliftTrend', op: 'eq', value: 'rising', kind: 'worked', text: 'ton soulevé de terre progresse', action: 'Continue ton programme de soulevé de terre tel quel.', why: 'ton programme actuel porte ses fruits' },
        { section: 'strength', field: 'squatTrend', op: 'eq', value: 'stagnant', kind: 'stuck', text: 'ton squat stagne', action: 'Change de programme de squat (séries, répétitions ou variante).', why: 'le corps s’est habitué au programme actuel et ne reçoit plus de nouveau stimulus' },
        { section: 'strength', field: 'benchTrend', op: 'eq', value: 'stagnant', kind: 'stuck', text: 'ton développé couché stagne', action: 'Change de programme de développé couché (séries, répétitions ou variante).', why: 'le corps s’est habitué au programme actuel et ne reçoit plus de nouveau stimulus' },
        { section: 'strength', field: 'deadliftTrend', op: 'eq', value: 'stagnant', kind: 'stuck', text: 'ton soulevé de terre stagne', action: 'Change de programme de soulevé de terre (séries, répétitions ou variante).', why: 'le corps s’est habitué au programme actuel et ne reçoit plus de nouveau stimulus' },
      ] as readonly WeeklyRule[],
      /** Points affichés au plus dans « Ce qui a marché » et « Ce qui coince ». */
      maxItems: 3,
      /**
       * Lot 8 : l'action sport est écrite par l'app ; celle du modèle porte sur l'une de ces rubriques, et elle est
       * remplacée par celle de l'app si elle parle de sport (deux conseils sportifs pourraient se contredire).
       */
      restSections: ['sleep', 'nutrition'] as readonly string[],
      sportWords:
        'séance|entra[iî]n|sortie|musculation|\\bcour(s|se|ir)\\b|squat|développé|soulevé|endurance|zone 2|\\bmarche|cardio|effort|sport|\\bvélo|randonn',
    },
    /**
     * Questions libres (étape C6). Questions suggérées : une par rubrique qui coince (même règles que
     * le bilan de la semaine), complétées par des questions générales, au plus `maxSuggestions`.
     */
    questions: {
      maxLength: 200,
      /** Lot 8 : jours relus pour répondre (« Je dors mieux qu’en novembre ? »). */
      historyDays: 130,
      /** Lot 8 : longueur laissée au modèle pour choisir un sujet (un numéro). */
      classifierTokens: 8,
      /** Lot 8 : questions sans réponse montrées dans « Contrôle des données ». */
      unknownShown: 20,
      /** Échanges lus pour l'onglet Coach (les plus récents) ; au plus ceux du jour y sont affichés. */
      historyShown: 20,
      maxSuggestions: 3,
      /**
       * Décembre 2026 : question ouverte (« Comment… ? ») si elle commence par l'un de ces mots ; la réponse
       * directe n'est alors pas « oui », « non » ou « en partie » (« Oui. » répondait à « Comment alléger… ? »).
       */
      openWords: ['comment', 'pourquoi', 'que', 'qu', 'quoi', 'quel', 'quelle', 'quels', 'quelles', 'quand', 'où', 'combien', 'd’où'] as readonly string[],
      bySection: {
        load: 'Ma charge d’entraînement est-elle trop élevée ?',
        sleep: 'Comment améliorer mon sommeil ?',
        nutrition: 'Est-ce que je mange assez de protéines ?',
        zone2: 'Comment ajouter de la zone 2 dans ma semaine ?',
        hrv: 'Pourquoi ma HRV est-elle basse ?',
        recovery: 'Pourquoi ma récupération baisse-t-elle ?',
        strength: 'Comment relancer un exercice qui stagne ?',
      } as Readonly<Record<string, string>>,
      /**
       * Questions générales sur la forme (sans sujet précis) : le modèle répond avec les chiffres
       * principaux. Une question sans sujet reconnu ni mot de cette liste reçoit `outOfScope`.
       */
      generalPatterns: [
        'semaine',
        'demain',
        "aujourd",
        'bilan',
        'global',
        'en ce moment',
        'comment (je|ça|ca|tu) (vais|va)',
        'état',
        'alerte',
        'conseil',
        'priorit',
        'que (dois|faire|faut)',
        'quoi faire',
        'améliorer',
        'progress',
        'santé',
        'sport',
      ] as readonly string[],
      /** Question qui demande une valeur (« combien », « quelle est ») : chiffres utilisés affichés ouverts. */
      valuePatterns: ['combien', "\\bquel(le)?s? (est|sont|était)", '\\b(à|a) quel'] as readonly string[],
      /**
       * Question ouverte (qui n'attend ni oui ni non) : un « Oui, » ou « Non, » en tête de la réponse du
       * modèle est retiré.
       */
      openPatterns: ['combien', '\\bquel', '\\bcomment\\b', '\\bpourquoi\\b', '\\bquand\\b', '\\boù\\b', 'qu.est-ce'] as readonly string[],
      outOfScope:
        'Je ne peux pas répondre à cette question : je ne connais que les chiffres suivis par l’app (sommeil, récupération, HRV, fréquence cardiaque au repos, entraînement, nutrition, force, poids, expériences, cible d’effort, programme).',
      /** Rubrique sans chiffres : ce qui manque, dit par l'app (« Je ne peux pas encore te répondre : … »). */
      missing: {
        recovery: 'pas encore assez de nuits enregistrées par le bracelet pour calculer ta récupération',
        sleep: 'aucune nuit récente enregistrée par le bracelet',
        hrv: 'pas encore assez de mesures de HRV',
        restingHr: 'pas encore assez de mesures de fréquence cardiaque au repos',
        load: 'pas encore assez de séances enregistrées pour calculer ta charge',
        zone2: 'pas encore de séance avec fréquence cardiaque cette semaine',
        nutrition: 'aucun repas récent enregistré dans Suivi macro',
        strength: 'aucune série enregistrée, saisis ta meilleure série dans l’onglet Sport',
        weight: 'aucune pesée récente',
        discoveries: 'aucune découverte assez sûre dans tes analyses pour l’instant',
        experiments: 'aucune expérience en cours ni terminée avec une conclusion, tu peux en lancer une depuis Tendances, Mes expériences',
        effortTarget: 'pas de cible d’effort calculée aujourd’hui',
        sleepPrep: 'la préparation de la nuit n’est pas calculée pour l’instant',
        program: 'aucun programme en cours, tu peux en créer un dans l’onglet Programme',
      } as Readonly<Record<string, string>>,
      general: [
        'Est-ce que je récupère bien ?',
        'Comment progresser en force ?',
        'Est-ce que je dors assez ?',
      ] as readonly string[],
      /**
       * Questions de relance, proposées après une réponse selon le sujet de la dernière question
       * (rubriques mises en avant). Une question déjà posée n'est pas reproposée.
       */
      followUps: {
        sleep: ['Comment mieux dormir les jours d’entraînement ?', 'Mon sommeil joue-t-il sur ma récupération ?', 'Mon coucher est-il régulier ?'],
        recovery: ['Comment mieux récupérer entre deux séances ?', 'Ma charge d’entraînement pèse-t-elle sur ma récupération ?'],
        hrv: ['Qu’est-ce qui fait baisser ma HRV ?', 'Comment faire remonter ma HRV ?'],
        restingHr: ['Que veut dire ma FC au repos ?'],
        // La relance qui dépend du verdict (alléger, reprendre) vient de la règle du bilan (`followUp`).
        load: ['Ma charge d’entraînement pèse-t-elle sur ma récupération ?'],
        zone2: ['Quelles activités comptent en zone 2 ?', 'Pourquoi la zone 2 est-elle utile pour moi ?'],
        nutrition: ['Comment répartir mes protéines dans la journée ?', 'Mes protéines suffisent-elles pour progresser en force ?'],
        strength: ['Comment relancer un exercice qui stagne ?', 'Mes protéines suffisent-elles pour progresser en force ?'],
        weight: ['Est-ce que je prends du muscle ou du gras ?', 'Mon poids va-t-il dans le bon sens ?', 'Ma masse grasse change-t-elle vraiment ?'],
        experiments: ['Que veut dire le résultat de mon expérience ?', 'Pourquoi le résultat de mon expérience n’est-il pas affiché en cours de route ?'],
        effortTarget: ['D’où vient ma cible d’effort ?', 'Que faire si j’ai déjà dépassé ma cible d’effort ?'],
        program: ['Où en est mon programme ?', 'Quelle est ma prochaine séance ?'],
        sleepPrep: ['Pourquoi cette heure de coucher ?', 'Comment rattraper ma dette de sommeil ?', 'Mon téléphone le soir retarde-t-il mon coucher ?'],
      } as Readonly<Record<string, readonly string[]>>,
    },
    /** Rubriques liées au thème d'une alerte (« Pourquoi ? »). */
    alertFocus: {
      recovery: ['recovery', 'hrv', 'restingHr', 'sleep'],
      load: ['load', 'zone2', 'recovery'],
      nutrition: ['nutrition', 'weight'],
    } as Readonly<Record<string, readonly string[]>>,
    /**
     * Contrôle des réponses (expressions régulières, sans majuscules). Ce que fait chaque contrôle
     * (refus, phrase retirée, accepté) est réglé dans `policy`, en bas de ce bloc.
     */
    guard: {
      /**
       * Mots de diagnostic médical, sauf si le mot figure déjà dans le résumé
       * (le coach reprend alors un texte de l'app, par exemple une alerte « maladie ou stress »).
       */
      diagnosis: [
        'maladi',
        'malade',
        'patholog',
        'diagnosti',
        'syndrome',
        'infection',
        'd[ée]pression',
        'burn-?out',
        'insomnie',
        'apn[ée]e',
        'trouble[s]? du sommeil',
      ] as readonly string[],
      /** Renvoi vers un professionnel : toujours accepté si une alerte revient souvent. */
      referral: [
        'consult\\w* (un|une|ton|ta|le) (professionnel|médecin|medecin|docteur|spécialiste|specialiste)',
        'avis médical',
        'voir un médecin',
      ] as readonly string[],
      /**
       * Commentaires sur le résumé au lieu d'une réponse (« ce constat montre… », « le tableau semble… »).
       */
      meta: [
        '\\btableau\\b',
        '\\bconstat\\b',
        '\\bdonnées\\b',
        'résumé',
        // Décembre 2026 (banc d'essai LFM2.5) : bouts de consigne recopiés (« Elles visent ce qui coince »).
        'impératif',
        'visent ce qui coince',
        '\\b(chaque|les) actions?\\b',
      ] as readonly string[],
      /**
       * Notions que l'app ne mesure pas (« la qualité reste bonne »), sauf si le mot
       * figure déjà dans le résumé.
       */
      unmeasured: ['qualit', 'hydrat', '\\bstress'] as readonly string[],
      /**
       * Lot 5e (F11, fiche L17) : résultat présenté comme une preuve (« c'est prouvé », sauf s'il est nié :
       * « ce n'est pas prouvé ») et mention de blessure (même niée : la cible d'effort ne promet rien), sauf
       * si le résumé en parle déjà (période « Blessure »).
       */
      overclaim: [
        'prouv\\w*',
        'démontr\\w*',
        'demontr\\w*',
        'preuve que',
        // Lot 6, étape 2 (fiche L18) : aucune promesse de muscle grâce à la répartition des protéines.
        'r[ée]part\\w*[^.!?]{0,60}(muscle|musculaire|gain|gagner|prise de masse)',
        // Lot 6, étape 3 (fiches M3 et M4) : jamais « muscle » ou « graisse » conclu d'une mesure de masse grasse ou de tour de taille.
        '(masse grasse|tour de taille)[^.!?]{0,80}(muscle|musculaire|graisse)',
        '(muscle|musculaire|graisse)[^.!?]{0,80}(masse grasse|tour de taille)',
      ] as readonly string[],
      injury: ['bless\\w*'] as readonly string[],
      /**
       * Affirmations fausses (réponses vues sur le téléphone, 22 décembre 2026) : refusées. `topics` : seulement
       * si la question porte d'abord sur l'une de ces rubriques.
       */
      falseClaims: [
        { pattern: '(zone 2|endurance douce)[^.!?]{0,80}(m[ée]dit|mental|relax|respiration)' },
        { pattern: '(m[ée]dit(e|er|ation)\\b|mental|relax)', topics: ['zone2'] },
        { pattern: '\\b(augmente|ajoute|intensifie)\\b(?! pas)[^.!?]{0,60}(intensit|intense)', topics: ['hrv', 'recovery', 'restingHr'] },
      ] as readonly { pattern: string; topics?: readonly string[] }[],
      /** Phrases creuses, qui ne disent pas quoi faire : retirées. */
      hollow: [
        "(suis|suivre|suivant|respecte|respectant|applique)[^.!?]{0,20}(recommandations|conseils|consignes)[^.!?]{0,15}(app|coach)",
        '[ée]coute(r)? ton corps',
        "^\\s*d['’]accord",
      ] as readonly string[],
      /**
       * Phrase qui redit presque la précédente (« tu te coucheras plus tôt… Tu te coucheras également plus
       * tôt… », décembre 2026) : retirée. Comparée aux phrases gardées de la même partie (explication ou
       * actions) : mots d'au moins `minLength` lettres, hors `ignored`, réduits à leurs `stem` premières
       * lettres (« coucheras » et « couche-toi » se ressemblent). Répétition si au moins `minShared` mots
       * communs et s'ils font au moins `minOverlap` des mots de la plus courte des deux phrases.
       */
      repeat: {
        minLength: 4,
        stem: 5,
        minShared: 2,
        minOverlap: 0.4,
        ignored: ['pour', 'plus', 'avec', 'dans', 'cette', 'mais', 'aussi', 'encore', 'très', 'bien', 'être', 'avoir', 'fait', 'faire', 'semaine', 'prochaine', 'tout', 'toute', 'tous', 'comme', 'sans', 'sous', 'peut', 'tes', 'chaque', 'jour', 'jours'] as readonly string[],
      },
      /**
       * Réponse écrite à la première personne (« je dors », « ma récupération »).
       * « Je ne sais pas » et « Je ne peux pas encore le dire » ne sont pas concernés.
       */
      firstPerson: [
        "\\bje (dors|mange|récup|recup|m'entra|m’entra|progress|suis|dois|cours)",
        '\\b(ma|mon|mes) (récup|recup|sommeil|progr|forme|séance|seance|charge|prot|alimentation|nutrition|poids|nuit|heure|repas)',
      ] as readonly string[],
      /** Vouvoiement (l'app demande le tutoiement). */
      formalYou: ['\\bvous\\b', '\\bvotre\\b', '\\bvos\\b'] as readonly string[],
      /** Noms qui contiennent un chiffre sans en être un (« zone 2 », « 1RM ») : acceptés dans le conseil. */
      numberNames: ['zone\\s*[1-5]', '\\b1\\s?rm\\b', 'n°\\s*\\d'] as readonly string[],
      /** Négation juste avant une expression (« pas assez de protéines ») : ne contredit pas le verdict. */
      // Décembre 2026 : aussi un objectif (« Priorise un sommeil suffisant », « vise un sommeil suffisant »),
      // qui ne dit pas que le verdict est atteint.
      negation: "\\b(pas|plus|jamais|manque|manques|ne|n'|priorise|vise|viser|retrouve|retrouver|atteins|atteindre|assure|assurer|pour)\\b[^.!?]{0,20}$",
      /**
       * Verdicts du résumé à ne pas contredire : si la valeur `field` de la rubrique `section`
       * vaut l'une des valeurs `when`, aucune expression `forbidden` ne doit apparaître.
       */
      contradictions: [
        {
          section: 'nutrition',
          field: 'proteinReached',
          when: [false],
          forbidden: [
            '(assez|suffisamment) de prot[ée]ines',
            'prot[ée]ines (sont |est )?(suffisante|bonne|solide)',
            'bonne (base )?nutrition',
            'apport (en prot[ée]ines )?(est )?(solide|suffisant|bon)',
            "(cible|objectif) (de prot[ée]ines )?(est )?atteint",
            'tu manges assez',
            'proche de (ta |la )?cible',
            'dans (ta |la )?cible',
            'bonne base',
          ],
        },
        {
          section: 'sleep',
          field: 'belowTarget',
          when: [true],
          forbidden: [
            '(bien|assez) dormi',
            'sommeil (est |a été |reste )?(bon|suffisant|correct|excellent)',
            'bonne gestion du sommeil',
            'bon sommeil',
            // Correction du 18 décembre 2026 (réponses vues sur le téléphone).
            'sommeil (est |reste )?(stable|régulier|regulier)',
            "dette[^.!?]{0,30}(n'est pas|n’est pas|pas|peu) (élevée|elevee|importante|grande)",
            "(n'as |n’as )?(pas|aucune) (de )?dette",
          ],
        },
        // Lot 6 : la dette de sommeil calculée par l'app ne se contredit pas.
        {
          section: 'sleepPrep',
          field: 'hasDebt',
          when: [true],
          forbidden: [
            "(n'as |n’as )?(pas|aucune|plus) (de )?dette",
            'dette[^.!?]{0,30}(nulle|rattrapée|rattrapee|remboursée|remboursee|comblée|comblee|effacée|effacee)',
            "dette[^.!?]{0,30}(n'est pas|n’est pas|pas|peu) (élevée|elevee|importante|grande)",
          ],
        },
        {
          section: 'sleepPrep',
          field: 'hasDebt',
          when: [false],
          forbidden: ['dette[^.!?]{0,30}(élevée|elevee|importante|se creuse|s’accumule|s\'accumule)', "(as|a) (une )?dette"],
        },
        {
          section: 'hrv',
          field: 'position',
          when: ['below'],
          forbidden: ['hrv (est |reste )?(bonne|normale|stable|en hausse)', 'hrv dans (ta|la) (plage|norme)'],
        },
        {
          // 22 décembre 2026 : « HRV est en baisse » alors qu'elle est dans la norme.
          section: 'hrv',
          field: 'position',
          when: ['within', 'above'],
          forbidden: ['hrv (est |reste |semble )(trop |plut[ôo]t |un peu )?(en baisse|basse|faible)', '(ta |^)hrv (en baisse|baisse|diminue|chute)', 'hrv (est |reste )?(sous|en dessous de) (ta|la) norme'],
        },
        {
          section: 'load',
          field: 'status',
          when: ['rising', 'high'],
          forbidden: [
            'charge (est |reste )?(normale|équilibrée|equilibree|faible|légère|legere)',
            'charge[^.!?]{0,60}(positi|bonne nouvelle|encourageant)',
          ],
        },
        {
          // Décembre 2026 (banc d'essai Gemma 4 E2B) : « tu as maintenu une charge équilibrée » alors qu'elle baisse.
          section: 'load',
          field: 'status',
          when: ['under'],
          forbidden: [
            'charge[^.!?]{0,40}(normale?|équilibrée|equilibree|stable|régulière|reguliere|maintenue|en hausse)',
            '(maintenu|gardé|garde)[^.!?]{0,30}charge',
            'charge[^.!?]{0,60}(positi|bonne nouvelle|encourageant)',
          ],
        },
        {
          section: 'zone2',
          field: 'zone2Reached',
          when: [false],
          forbidden: ['(cible de )?zone 2 (est )?(atteinte|suffisante)'],
        },
        {
          section: 'recovery',
          field: 'trend',
          when: ['en baisse'],
          forbidden: ['récupération (est |reste )?(bonne|excellente|en hausse|stable)', 'progression en récupération'],
        },
      ] as readonly { section: string; field: string; when: readonly (string | number | boolean)[]; forbidden: readonly string[] }[],
      /**
       * Sévérité de chaque contrôle. Refus seulement pour ce qui serait faux (verdict contredit) ;
       * phrase retirée pour un chiffre, un diagnostic, un jugement inventé ou une maladresse ;
       * style toléré. Une réponse réparée reste refusée s'il n'y reste plus d'explication ou plus
       * d'action alors qu'il y en avait (et, pour le bilan, moins d'actions que demandé).
       */
      policy: {
        contradiction: 'reject',
        number: 'drop',
        diagnosis: 'drop',
        unmeasured: 'drop',
        referral: 'drop',
        'first-person': 'drop',
        unsure: 'drop',
        meta: 'drop',
        overclaim: 'drop',
        // Réponse (question, « Pourquoi ? ») sans ligne « Action : » : refusée (correction du 18 décembre 2026).
        'no-action': 'reject',
        repeat: 'drop',
        // 22 décembre 2026 : définition fausse ou conseil contraire à la recherche ; conseil vide.
        false: 'reject',
        hollow: 'drop',
        formal: 'accept',
        'off-topic': 'accept',
      } as Readonly<Record<GuardRule, GuardPolicy>>,
    },
  },

  /** Synchronisation Health Connect. */
  sync: {
    /** Synchro en arrière-plan : au plus une fois par N minutes (Android impose 15 minimum). */
    backgroundIntervalMinutes: 60,
    /** Profondeur de la toute première synchronisation (jours). */
    firstSyncDays: 90,
    /** Recouvrement à chaque synchro, pour rattraper les données arrivées en retard (jours). */
    overlapDays: 2,
    /**
     * Rattrapage de la FC des séances : une séance comptée des N derniers jours sans aucune mesure
     * de FC dans la base est relue dans Health Connect (au plus `heartRateBackfillMax` par synchro).
     */
    heartRateBackfillDays: 28,
    heartRateBackfillMax: 40,
    /** Lot 5b : une séance est relue au plus N fois ; le rattrapage ne se fait qu'avec l'app ouverte. */
    heartRateBackfillMaxAttempts: 3,
    /** Écran Aube du lancement : affiché au plus N secondes, même si la synchro continue. */
    launchScreenMaxSeconds: 10,
    /** Mesure de la synchro (lot 5b) : nombre de synchros gardées en base (comptages et durées seulement). */
    runsKept: 10,
    /**
     * Fin du relevé : la notification du matin, programmée après l'accueil, est attendue au plus
     * N secondes ; au-delà, le relevé est enregistré sans attendre (elle continue de son côté).
     */
    runFinishWaitSeconds: 20,
    /** Un relevé encore ouvert après N minutes est considéré comme abandonné : il est enregistré tel quel. */
    staleRunMinutes: 10,
    /** Autorisations Health Connect relues au plus une fois par N secondes (une lecture par synchro). */
    permissionsCacheSeconds: 30,
    /** Fréquence cardiaque lue sur les plages de sommeil et de séance ; plages séparées de moins de N min réunies. */
    heartRateMergeGapMinutes: 30,
    /** Ouverture de l'app : « dernière nuit » = sommeils terminés depuis moins de N heures. */
    lastNightHours: 18,
    /** Rattrapage de l'historique (Contrôle des données) : jusqu'à N jours en arrière, par tranches. */
    historyDays: 365,
    historyChunkDays: 30,
  },

  /**
   * Étiquettes de période (lot 5a, F7) : les jours étiquetés sont exclus des normes, de la calibration,
   * des liens observés et des suggestions ; les alertes sont en pause (cahier des charges, section 5).
   */
  periods: {
    /** Ordre d'affichage des types (panneau « Signaler une période »). */
    types: ['sick', 'injury', 'travel', 'holiday', 'other'] as readonly ('sick' | 'injury' | 'travel' | 'holiday' | 'other')[],
    labels: { sick: 'Malade', injury: 'Blessure', travel: 'Voyage', holiday: 'Vacances', other: 'Autre' },
    /** Phrase du jour pendant une période (remplace la recommandation). Jamais de vocabulaire médical. */
    advice: {
      sick: 'Priorité au repos : pas de séance tant que tu ne te sens pas mieux.',
      injury: 'Évite les séances qui sollicitent la zone blessée.',
      travel: 'Garde des heures de coucher et de lever régulières.',
      holiday: 'Profite : tes normes t’attendront au retour.',
      other: 'Écoute tes sensations aujourd’hui.',
    },
    /** Date de début : au plus N jours en arrière à la création. */
    maxStartDaysBack: 14,
    /** Rappel « Ta période est-elle terminée ? » quand elle est ouverte depuis N jours (une seule fois). */
    reminderAfterDays: 14,
    /** Fenêtres des suggestions : on remonte au plus N jours pour trouver assez de jours non étiquetés. */
    maxLookbackDays: 120,
  },

  /** Journal du matin (lot 5a, F8) : comportements de la veille. */
  journal: {
    /** Liste par défaut (créée au premier usage, et après un effacement des données). */
    defaultBehaviors: [
      { id: 'magnesium', name: 'Magnésium le soir' },
      { id: 'alcohol', name: 'Alcool' },
      { id: 'caffeine', name: 'Caféine après 14 h' },
      { id: 'screen', name: 'Écran au lit' },
      { id: 'late-meal', name: 'Repas tardif' },
      { id: 'nap', name: 'Sieste' },
      { id: 'sauna', name: 'Sauna' },
      { id: 'meditation', name: 'Méditation' },
    ] as readonly { id: string; name: string }[],
    /**
     * Repas tardif calculé (lot 5b) : coché quand le dernier repas Suivi macro du jour tombe moins de N heures
     * avant le début du sommeil principal de la nuit qui suit. Une saisie du journal prime toujours.
     */
    lateMealBehaviorId: 'late-meal',
    lateMealHours: 3,
    /** Longueur maximale du nom d'un comportement. */
    maxNameLength: 40,
    /** Longueur maximale de la forme « en phrase » d'un comportement (lot 5a.1). */
    maxPhraseLength: 80,
    /** Corrections possibles : aujourd'hui et les N jours précédents. */
    editableDays: 7,
    /** Résumé du coach : comportements des N derniers jours. */
    coachDays: 7,
    /** Phrase ajoutée à la notification du matin quand le journal n'est pas rempli. */
    reminder: 'Pense à ton journal du matin.',
  },

  /**
   * Expériences (lot 5e, cahier des charges F11) : tests « avec / sans » tirés au sort, sur une liste fermée
   * de comportements qui ont une fiche dans docs/PREUVES.md. Une seule mesure principale par expérience
   * (la seule qui reçoit un verdict) ; les autres sont montrées à titre d'information.
   */
  experiments: {
    /** Liste fermée, dans l'ordre d'affichage. */
    kinds: ['caffeine', 'alcohol', 'late-meal', 'screen', 'late-session'] as readonly ('caffeine' | 'alcohol' | 'late-meal' | 'screen' | 'late-session')[],
    /**
     * Pour chaque expérience : fiche, mesure principale, mesures d'information, sens attendu de l'effet
     * (« avec » moins « sans ») quand la preuve est forte (docs/PREUVES.md, §5), sinon null.
     */
    definitions: {
      caffeine: { sheet: 'L5', primary: 'sleep', info: ['hrv'], expectedSign: -1 },
      alcohol: { sheet: 'L4', primary: 'hrv', info: ['sleep', 'nightHr'], expectedSign: -1 },
      'late-meal': { sheet: 'L10', primary: 'nightHr', info: ['hrv'], expectedSign: null },
      screen: { sheet: 'L9', primary: 'bedtime', info: ['sleep'], expectedSign: null },
      'late-session': { sheet: 'L3', primary: 'sleep', info: ['hrv'], expectedSign: null },
    } as Readonly<
      Record<
        'caffeine' | 'alcohol' | 'late-meal' | 'screen' | 'late-session',
        { sheet: string; primary: 'sleep' | 'hrv' | 'nightHr' | 'bedtime'; info: readonly ('sleep' | 'hrv' | 'nightHr' | 'bedtime')[]; expectedSign: -1 | 1 | null }
      >
    >,
    /** Tirage par blocs : dans chaque bloc, autant de jours « avec » que « sans », ordre au hasard. */
    blockSize: 4,
    /** Jours prévus ; prolongation unique (en blocs de 4, puis un bloc de 2) quand il manque des jours. */
    plannedDays: 20,
    extensionDays: 10,
    /** Séance intense tardive : les jours sans séance intense ne comptent pas ; on continue jusqu'à N jours. */
    sessionMaxDays: 42,
    /** Minimum de jours valables dans chaque groupe pour calculer un résultat. */
    minPerGroup: 6,
    /** Résultat « fragile » au-delà de cette part de jours retirés parce que la consigne n'a pas été suivie. */
    maxNotFollowedShare: 0.25,
    /** Au-delà de N jours de pause (période en cours), l'app propose d'arrêter l'expérience. */
    maxPauseDays: 14,
    /** Certitude : « nette » sous `strongP` (et fourchette d'un seul côté de zéro), « probable » sous `probableP`. */
    strongP: 0.05,
    probableP: 0.2,
    /** Test de permutation (redistributions au hasard) et fourchette par bootstrap (tirages). */
    permutations: 2000,
    resamples: 1000,
    /**
     * Taille d'effet qui compte, par mesure (minutes de sommeil, bpm, minutes d'heure du coucher). VFC :
     * plus petit changement qui compte (M2, `evidence.hrvSwcFactor`), calculé sur les 60 nuits d'avant.
     */
    minEffect: { sleep: 15, nightHr: 1, bedtime: 10 },
    hrvSwcDays: 60,
    /** Caféine : heures testées, heure de départ, longueur de la fenêtre du café des jours « avec ». */
    caffeineHours: [12, 14, 16] as readonly number[],
    caffeineDefaultHour: 14,
    caffeineWindowHours: 2,
    /** Heure du comportement « Caféine après 14 h » du journal (sert à déduire si la consigne a été suivie). */
    caffeineBehaviorHour: 14,
    /** Écran du soir : « sans » suivi avec au plus N minutes d'écran mesurées après 21 h. */
    screenToleranceMinutes: 5,
    /**
     * Séance intense tardive : « avec » = finie moins d'une heure avant le coucher (`evidence.lateIntenseSession`) ;
     * « sans » = finie au moins N minutes avant le coucher.
     */
    earlySessionBeforeMinutes: 180,
    /**
     * Rappel du jour (notification « Expérience »), en minutes après minuit : avant le moment qui compte.
     * Caféine : `caffeineReminderBeforeMinutes` avant l'heure testée. Un rappel qui tomberait dans les
     * heures de silence n'est pas envoyé. Alcool : rappel les jours « sans » seulement (jamais d'incitation).
     */
    reminderMinutes: { 'late-session': 17 * 60, 'late-meal': 19 * 60 + 30, alcohol: 19 * 60 + 30, screen: 20 * 60 + 30 },
    caffeineReminderBeforeMinutes: 30,
    /** Accueil : carte « Ton expérience est terminée » pendant N jours après la fin. */
    finishedCardDays: 3,
    /**
     * Lot 6b (F13) : prochaine expérience proposée. Pas de nouvelle proposition pour un comportement dont
     * l'expérience s'est terminée depuis moins de `repeatAfterDays` jours, ni pendant `skipDays` jours après
     * « Pas maintenant » (ou un arrêt). `minSignal` : l'effet d'une analyse doit dépasser N fois son
     * incertitude (écart-type).
     */
    proposal: { repeatAfterDays: 182, skipDays: 60, minSignal: 1 },
  },

  /**
   * Bilans sportifs (lot 8, F15 ; docs/BILANS_SPORT.md, fiche L23). Choix pratiques, sauf mention contraire.
   */
  /** Changements de fond (lot 8 ; fiche L24) : choix pratiques, à revoir à l'usage. */
  background: {
    recentWeeks: 3,
    previousWeeks: 8,
    /** Nuits mesurées nécessaires : dans les 3 semaines, dans les 8 d'avant, et dans chacune des 3 semaines. */
    minRecentNights: 14,
    minPreviousNights: 35,
    minNightsPerWeek: 4,
    /** Écart « net » : battements par minute, part de la HRV d'avant, minutes de sommeil. */
    restingHrBpm: 3,
    hrvShare: 0.08,
    sleepMinutes: 30,
    /** Écart « régulier » : chacune des 3 semaines s'écarte du même côté d'au moins cette part de l'écart net. */
    weekShare: 0.5,
  },
  /** Bilan du dimanche écrit par l'app (lot 8 ; docs/BILAN_SEMAINE_TEXTES.md) : choix pratiques, à régler à l'usage. */
  weekStory: {
    /** Jours suivis sous lesquels la semaine n'est pas jugée. */
    minDays: 4,
    /** Entraînement « tenu » : au moins cette part des séances habituelles (ou la cible atteinte). */
    heldShare: 0.8,
    /** Sommeil « court » : moyenne sous le sommeil visé de plus de N minutes. */
    sleepShortMinutes: 15,
    /** Nuit courte : sous le sommeil visé de plus de N minutes. */
    shortNightMinutes: 60,
    /** Points de récupération d'écart qui méritent d'être dits. */
    recoveryGap: 10,
    /** Mêmes soirs courts : au moins N semaines sur les 4 dernières. */
    sameEveningWeeks: 3,
    weekendShiftMinutes: 60,
    /** Protéines : écart entre jours de sport et autres jours. */
    proteinGapG: 20,
    /** Sommeil qui monte ou baisse : écart par semaine, puis écart total. */
    trendStepMinutes: 10,
    trendTotalMinutes: 20,
    /** Meilleure semaine d'endurance : semaines regardées, et minimum comparable. */
    bestOfWeeks: 8,
    bestMinWeeks: 5,
    /** Une remarque déjà dite la semaine d'avant revient seulement si sa valeur a bougé d'au moins N. */
    changedBy: 10,
  },
  sportReview: {
    /** Jours suivis (hors période) sous lesquels un bilan est partiel, ou la comparaison impossible. */
    minDays: { month: 14, quarter: 42, year: 180 },
    /** Semaines regardées (lundi à dimanche) ; une semaine avec N jours de période n'est pas jugée. */
    weeks: 4,
    minWeeks: 3,
    taggedDaysPerWeek: 3,
    /** Semaine jugée : au moins ce nombre de jours avec une nuit ou une activité (sinon, bracelet non porté). */
    followedDaysPerWeek: 4,
    /** Bilan du dimanche : activités citées au plus. */
    weekRows: 3,
    /** Suivi d'une action sur le sommeil : minutes gagnées par nuit qui comptent comme un progrès. */
    weekSleepGainMinutes: 15,
    progress: {
      /** 1RM : fiche L23. */
      strengthUp: 0.025,
      strengthDown: 0.03,
      strengthMinDays: 2,
      /** Course à fréquence cardiaque égale : sorties faciles et plates. */
      runTypes: [56] as readonly number[],
      runChange: 0.03,
      runMinMinutes: 30,
      runMaxClimbPerKm: 10,
      minOutings: 3,
      /** Montée par heure à fréquence cardiaque égale. */
      climbTypes: [37, 79] as readonly number[],
      climbChange: 0.05,
      climbMinM: 300,
      packGapKg: 3,
      /** Sortie comparée : au plus N battements d'écart avec ma fréquence cardiaque habituelle. */
      hrBand: 10,
      /** Battements au-dessus du repos nécessaires pour ramener une vitesse à fréquence cardiaque égale. */
      minHrAboveRest: 20,
      practiceChange: 0.2,
      /** Activité citée à partir de N minutes sur les deux périodes réunies. */
      practiceMinMinutes: 30,
      /** Mois où la chaleur fausse la comparaison (juin à septembre). */
      hotMonths: [6, 7, 8, 9] as readonly number[],
      minNights: 7,
    },
    enduranceTypes: [56, 57, 37, 79, 1002, 8, 9, 25, 54, 73, 74, 68] as readonly number[],
    actions: {
      max: 2,
      /** Part des semaines, séances ou jours qui rend une action réussie ; en partie à partir de la moitié du but. */
      goalShare: 0.75,
      partlyShare: 0.5,
      servedShare: 0.75,
      missedTimes: 2,
      shortNightMinutes: 30,
      bedtimeMinutes: 30,
      minStrengthSessions: 3,
      minMealDays: 14,
      proteinDays: 5,
      minWithoutHr: 0.25,
      minEnduranceSessions: 2,
      addedOuting: { min: 20, max: 60, step: 5 },
      moderateMinutes: 45,
      longMinMinutes: 75,
      longGrowth: { run: 1.1, other: 1.2 },
      mainSportShare: 0.8,
      practicedWithinDays: 90,
      /** Séries longues : à partir de N répétitions, l'app propose des séries courtes, et l'inverse. */
      longSetReps: 7,
      schemes: { heavy: { sets: 4, reps: 5 }, volume: { sets: 3, reps: 8 } },
      repsInReserve: 2,
      /** Action manquée deux fois : plus proposée pendant N jours. */
      maxAttempts: 2,
      skipDays: 180,
    },
  },

  /** Base de données locale. */
  database: {
    /**
     * Base occupée par une autre écriture (tâche de fond) : on attend jusqu'à N ms
     * avant d'abandonner, au lieu d'échouer tout de suite (« database is locked »).
     */
    busyTimeoutMs: 5000,
    /**
     * Synchro : lignes écrites par paquet. Entre deux paquets, une saisie (journal…) passe devant :
     * elle n'attend jamais plus d'un paquet.
     */
    syncChunkRows: 500,
    /** Enregistrement d'une saisie qui échoue : nouvel essai automatique après N ms (une seule fois). */
    saveRetryDelayMs: 2000,
  },
} as const;

export type Settings = typeof SETTINGS;
