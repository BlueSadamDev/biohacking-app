# Règles du projet

## Contexte
- L'utilisateur ne sait pas développer. Tout expliquer en français simple, sans jargon (ou expliquer chaque terme technique).
- Projet : application Android personnelle de biohacking. Elle lit via Health Connect les données du bracelet Amazfit Helio Strap (source principale, automatique) et les repas écrits par l'app Suivi macro (calories et macros). La montre Suunto 9 Peak Pro n'écrit pas dans Health Connect : ses séances de course, de marche et de randonnée seront importées à la main par fichier FIT (lot 7, F14). Elle produit un récap du matin, des alertes et des insights sport. Usage strictement personnel : pas de Play Store, pas de comptes utilisateurs.
- Référence fonctionnelle : [docs/CAHIER_DES_CHARGES.md](docs/CAHIER_DES_CHARGES.md). Le lire avant chaque nouveau lot ou fonctionnalité. Ne rien développer qui n'y figure pas sans demander.
- Livrable : un APK de test installable sur le téléphone (Android 14 ou plus récent).
- Technologie imposée : Expo (React Native, TypeScript) et GitHub Actions pour les APK. Ne proposer aucun autre framework sans demander.
- **Pas d'Expo Go** : la bibliothèque Health Connect contient du code natif, qu'Expo Go ne sait pas charger. Les tests se font avec un **build de développement** (une version de l'app qui contient `expo-dev-client` et se recharge depuis l'ordinateur pendant le développement), construit par GitHub Actions.
- L'application utilise Expo Router : les écrans sont dans `src/app/`, le reste dans `src/` hors de `src/app/` :
  - `src/sources/` : un connecteur par source de données (Health Connect, saisie manuelle) ;
  - `src/domain/` : fusion des capteurs, normes personnelles, scores, règles d'alerte (calculs purs, sans interface) ;
  - `src/db/` : base de données locale ;
  - `src/components/` : composants d'interface réutilisables ;
  - `src/background/` : tâche de fond (synchro horaire) et notification du récap du matin ;
  - `src/coach/` : coach IA local (lot 4) : fichier du modèle, moteur, gardien de la mémoire, services (bilan, « Pourquoi ? », questions).
  - `modules/zepp-launcher/` (hors de `src/`) : module Android maison qui détecte et ouvre l'app Zepp (lot 4.1). Code natif : le modifier demande un nouvel APK de développement.
  - `modules/screen-time/` (hors de `src/`) : module Android maison qui lit les moments où l'écran s'allume et s'éteint (lot 5d, permission `PACKAGE_USAGE_STATS` accordée à la main). Code natif : le modifier demande un nouvel APK de développement.

## Données de santé et confidentialité
- Toutes les données restent sur le téléphone. Aucun appel réseau dans le code de l'application, aucun SDK d'analytics, de suivi des plantages ou de publicité.
- L'APK de production ne doit pas avoir la permission Internet : la retirer via `android.blockedPermissions` dans `app.json` (à vérifier à chaque build de production). Le build de développement, lui, en a besoin pour se recharger depuis l'ordinateur.
- Ne jamais mettre de vraies données de santé dans le dépôt (exports, captures, logs). Le dépôt est public : les rapports rangés dans `docs/` (comme `docs/RAPPORT_LOT_0.md`) ne contiennent que des types de données, des comptages et des dates, jamais de valeurs. Les tests utilisent uniquement des **données fictives** rangées dans `src/domain/__fixtures__/`.
- Ne pas afficher de valeurs de santé dans les logs (`console.log`) en dehors de l'écran de diagnostic prévu à cet effet.
- Sauvegarde par fichier (export CSV) : manuelle, ou automatique dans un dossier choisi par l'utilisateur (lot 10, F17, fichiers non chiffrés). Restauration uniquement manuelle (« Restaurer une sauvegarde » dans Réglages).
- Les textes de l'app ne présentent jamais un résultat comme un diagnostic médical.

## Health Connect
- Bibliothèque : `react-native-health-connect`. Depuis la v4, son plugin Expo est intégré : ne **jamais** installer `expo-health-connect` (paquet obsolète, il casse le build Android).
- `minSdkVersion` d'au moins 26, réglé via `expo-build-properties`.
- Application en **lecture seule** : ne jamais écrire dans Health Connect.
- Ne demander que les permissions de lecture nécessaires au lot en cours, et les lister dans le plan avant de les ajouter.
- Toujours conserver l'**app d'origine** (`dataOrigin`) de chaque enregistrement. Aujourd'hui deux apps écrivent dans Health Connect : Zepp (Helio Strap) et Suivi macro (repas). D'autres sources pourront s'ajouter : sans l'origine, la fusion serait impossible.
- Gérer proprement les cas « Health Connect absent », « permission refusée » et « aucune donnée », avec un message clair à l'écran.

## Règles de calcul
- Ne jamais faire la moyenne de deux capteurs. Appliquer la table « source prioritaire / secours » du cahier des charges (section 3). Le Helio Strap, porté en permanence, est la référence pour le sommeil, la HRV, la FC au repos, les pas et la FC des séances. La Suunto (fichier FIT, lot 7) ne donne que le type, la distance, l'allure et la montée ; sans fichier, la course est suivie par la FC du Helio Strap (zones cardiaques).
- Tous les seuils et pondérations sont dans un seul fichier de réglages (`src/domain/settings.ts`), jamais en dur dans le code.
- Chaque règle de `src/domain/` a des tests automatiques (Jest, via `jest-expo`) sur données fictives. Après chaque modification d'un calcul, lancer les tests et dire en une phrase ce qu'ils vérifient.
- Quand un calcul ne peut pas être fait (données manquantes, calibration en cours), l'app l'affiche au lieu d'inventer une valeur.

## Découpage en lots
- Le projet avance par lots (voir le cahier des charges, section 7) : un lot = une branche `lot-<n>-<nom>` et un APK testé.
- **Lot 0** (terminé) : inventaire des données Health Connect. Résultat dans `docs/RAPPORT_LOT_0.md` : l'app Zepp écrit tous les types lus sauf la VO2max (HRV et poids compris) ; la Suunto n'écrit rien.
- **Lot 1** (terminé, fusionné via la PR #5) : récap du matin, à partir du Helio Strap seul, et identité « Aube » (nom affiché, icône, écran de démarrage ; paquet Android inchangé). Points bloquants tranchés : une valeur par nuit (HRV, FC au repos) et poids (saisie manuelle prioritaire, Zepp en secours).
- **Lot 2** (terminé, fusionné via la PR #8) : nutrition (repas Suivi macro via Health Connect), charge d'entraînement (TRIMP, ratio 7 j / 28 j), écran Réglages, export CSV (`expo-file-system`), moteur d'alertes et historique. Le sexe (coefficient du TRIMP) et l'année de naissance (FC max) se saisissent dans l'app, jamais dans le dépôt.
- **Lot 3** (terminé, fusionné via la PR #11) : zones cardiaques (cible de zone 2 dans Réglages), saisie de la meilleure série des 3 exercices clés et 1RM (Epley), alerte de stagnation, rappel de saisie, composition corporelle, liens observés (onglet Tendances), suggestions de sports à Paris (catalogue local). Aucune nouvelle dépendance ni permission. Suunto abandonnée (hors périmètre).
- **Lot 4** (terminé, fusionné via la PR #14) : coach IA local (voir la section « Coach IA ») avec llama.rn ; modèles LFM2.5 1.2B et Luth-LFM2 1.2B acceptés (choix et mesures dans `docs/RAPPORT_LOT_4_MODELE.md`). Aussi : séances de moins de 20 minutes ignorées dans les calculs (musculation toujours comptée).
- **Lot 4.1** (terminé, fusionné via la PR #16) : fiabilité. Écritures en base en file d'attente avec délai de patience (`busy_timeout`, fin de « database is locked »), une seule synchro à la fois ; bouton « Ouvrir Zepp » (module maison `modules/zepp-launcher/`, déclaration `<queries>` pour la seule app Zepp) ; chiffres repliables sur la carte « Bilan de la semaine ».
- **Lot 5a** (terminé, fusionné via la PR #17) : collecter. Étiquettes de période (malade, voyage, blessure, stress, autre) : alertes en pause, jours exclus des normes, de la calibration, des liens observés et des suggestions ; rappel unique à 14 jours ; écran « Mes périodes ». Journal du matin (comportements de la veille, liste modifiable, correction des 7 derniers jours) ; liens observés des comportements avec seuils stricts (lien au moins modéré, 3 jours oui / 3 non par moitié). Aucune nouvelle dépendance ni permission.
- **Lot 5a.1** (terminé, fusionné via la PR #19) : écriture et relief. Charte des textes dans DESIGN.md (« Textes » : règles, glossaire, relief). Textes affichés centralisés dans `src/domain/texts/`, relief balisé `*…*` (composant `RichText`, texte nu pour notifications, coach et export). Le test `textGuard.test.ts` doit rester vert : tout nouveau texte affiché passe par `src/domain/texts/` et respecte la charte. Écran Diagnostic renommé « Contrôle des données ».
- **Lot 5b** (terminé, fusionné via les PR #22 à #25, pendant la pause d'usage) : moteur d'analyses. Mesure et accélération de la synchro ; qualité des données (activités et séances, fusions, nuits coupées, mesures aberrantes, charge estimée, ratio en moyennes exponentielles, repas tardif calculé, avis sur les alertes) ; historique des alertes et des bilans du coach ; moteur statistique silencieux (`src/domain/stats/`, `src/domain/analyses.ts`, valeurs de départ de docs/PREUVES.md), résultats visibles seulement dans Contrôle des données.
- **Lot 5d** (terminé, fusionné via les PR #27 à #30) : collecte complémentaire. Un identifiant par type de notification ; note d'effort de chaque séance (notification, écran `effort.tsx` ; musculation : notée dans l'écran des séries) ; temps d'écran du soir dans le journal, pré-rempli par le module `modules/screen-time/` (permission `PACKAGE_USAGE_STATS`) ; charge combinant fréquence cardiaque et note d'effort (active seulement si le lien atteint 0,5).
- **Lot 5c** (terminé, fusionné via les PR #32 à #35, après la fin de la pause d'usage le 7 décembre 2026) : insights. Fiabilité des analyses ; section « Ce que tes données montrent » de l'onglet Tendances (certitude en mots, rappel « Un lien observé n'est pas une preuve de cause. ») et écran Découvertes ; « Pourquoi ? » sur chaque carte et découvertes dans le résumé du coach ; ajustement des seuils d'alerte d'après les avis (proposé dans Réglages > Notifications, jamais appliqué sans validation, ancien seuil rétablissable ; bouton de test dans Contrôle des données, APK de développement seulement). Aucune nouvelle dépendance ni permission.
- **Lot 5e** (code terminé, étapes 0 à 4 fusionnées via les PR #37 à #42 ; condition de passage à vérifier à l'usage) : expériences (F11). Documents (F11, fiche L17, DESIGN.md) ; moteur et données des expériences (tirage par blocs avec graine, pause pendant les périodes, effet, permutation, certitude ; tables `experiment` et `experiment_day`) ; écrans `experiences.tsx` et `experience.tsx`, question « Consigne d'hier suivie ? » du journal, rappel d'expérience ; cible d'effort du jour (`src/domain/effortTarget.ts`, recalculée jamais enregistrée : carte de l'accueil, ligne du récap du matin, carte de Contrôle des données) ; coach : rubriques « Expériences » (jamais l'effet d'une expérience en cours) et « Cible d'effort du jour », « Pourquoi ? » sur le résultat d'une expérience, phrase retirée si un résultat est dit prouvé ou si elle parle de blessure. Aucune nouvelle dépendance ni permission.
- **Lot 6** (terminé : étapes 1 à 4 fusionnées via les PR #51 à #54, étape 5 (coach) fusionnée via la PR #55 ; validé à l'usage le 22 décembre 2026 ; consignes du coach à tester avec les deux modèles : docs/COACH_LOT_6_VERIFICATION.md) : nutrition, nuit, corps et lumière (F12). Répartition des protéines par repas (le regroupement des repas est déjà fait), dette de sommeil et heure de coucher conseillée (rappel du coucher), temps d'écran du soir dans les analyses (la case « Écran au lit » n'est plus testée), masse grasse saisie à la main et tour de taille mensuel (table `body_measure`), lever du soleil calculé sur le téléphone à partir d'une ville (Réglages). Aucune nouvelle dépendance ni permission.
- **Refonte des écrans** (validée le 21 décembre 2026, terminée, avant le lot 6b) : une décision par écran, le détail à un toucher (DESIGN.md, « Refonte des écrans »). Étape 1 : conseil unique du jour (`src/domain/dayAdvice.ts`), couleurs des tuiles accordées à leur texte ; étape 2 : accueil du jour et du soir (`src/domain/homeView.ts`, `src/domain/texts/home.ts`), écrans « Ta nuit » et « Ton effort » (`src/app/detail/nuit.tsx`, `effort.tsx`) ; étape 3 (fusionnée via la PR #59) : Tendances et Sport (mot de tendance `src/domain/trends.ts`, lignes `src/domain/texts/sportRows.ts`, lecture partagée `src/components/useSportView.ts`, écrans `src/app/analyses.tsx` et `src/app/detail/` : `semaine`, `force`, `masse-grasse`, `tour-de-taille`, `idee`) ; étape 4 (fusionnée via la PR #60) : 4 onglets, Réglages ouvert depuis l’accueil (`src/app/reglages/` : sommaire, `cibles`, `profil`, `notifications`, `coach`, `donnees` ; lignes `src/domain/texts/reglagesRows.ts`), Coach en résumé (`src/app/coach-historique.tsx`), test des liens `src/domain/routes.test.ts`. Aucune nouvelle dépendance ni permission.
- **Lot 6b** (F13, en cours depuis le 22 décembre 2026 : étape 0 (documents, maquettes) ; DESIGN.md « Écrans du lot 6b » ; étapes 1, 2, 4 et 5 codées sur la branche `lot-6b-apprendre` ; étape 3, le score, pas avant mars 2027) : apprendre de mes données. Prochaine expérience proposée d'après le lien le plus prometteur (jamais lancée sans accord) ; score de récupération ajusté à mon ressenti (dès 90 jours de journal, vérifié sur des jours mis de côté, proposé dans Réglages, jamais appliqué sans validation) ; plusieurs habitudes analysées ensemble ; récupération par type de séance. Aucune nouvelle dépendance ni permission.
- **Levers choisis** (23 décembre 2026, après le lot 6b) : semainier dans Réglages > Mes cibles et exception « Demain » dans « Ta nuit » (`src/domain/wakePlan.ts`, table `wake_time`) ; le rappel du coucher dit l'heure de lever. Aussi : notification « cible d'effort atteinte » (oubliée au lot 6, `src/domain/effortReached.ts`). Aucune nouvelle dépendance ni permission.
- **Lot 7** (F14, terminé : fusionné via la PR #65, APK testé le 26 décembre 2026 ; étape 0 (documents, maquettes), étape 2 (import Suunto : `src/domain/fit.ts`, `src/domain/watchSessions.ts`, `src/sources/suuntoFiles.ts`, écrans `src/app/suunto.tsx` et `seance-suunto.tsx`, table `watch_session`) et étape 1 (correction des activités : `src/domain/activityCorrection.ts`, écran `src/app/activite.tsx`, tables `activity_correction` et `activity_rule`), étape 3 (questionnaire « Sommet », avis et rétroplanning : `src/domain/program.ts`, `src/domain/texts/program.ts`, `src/db/program.ts`, onglet `programme.tsx`, écrans `programme-questions.tsx`, `programme-resume.tsx`, `programme-plan.tsx`, table `program`), étape 4 (semaine, activités proches, cibles, verdict : `src/domain/programWeek.ts`, `src/domain/texts/programWeek.ts`, écran `programme-seance.tsx`, ligne de l'accueil, table `program_link`) sur la branche `lot-7-programme`, APK construit à la fin du lot (choix de l'utilisateur) ; étape 5 (ajustements, reprise, heures en plus, échange de séances, week-end pour l'endurance, coach : `src/domain/programAdjust.ts`, `src/domain/texts/programAdjust.ts`, `src/components/WeekPicker.tsx`, écrans `programme-ajustement.tsx` et `programme-semaine.tsx`, tables `program_move` et `program_adjustment`) ; étape 6 (objectifs Course et Force : `goal` dans les réponses, réglages `program.race` et `program.strength`, tests `src/domain/programGoals.test.ts`)) : Programme. Objectif et date, questionnaire, rétroplanning, suivi de la semaine, analyse des activités proches, ajustements ; correction du type d'une activité ; import manuel des fichiers FIT de la Suunto (totaux seulement, jamais le tracé GPS). Règles écrites, jamais le modèle du coach. Fiches L20 à L22 ; DESIGN.md « Écrans du lot 7 ». Aucune nouvelle permission. L'objectif réel de l'utilisateur ne va jamais dans le dépôt.
- **Lot 8** (F15, terminé : fusionné via la PR #67, APK testé le 27 décembre 2026 ; étape 0, documents et maquettes ; étape 1, progrès par activité et bilans du mois, du trimestre et de l'année : `src/domain/activityProgress.ts`, `sportActions.ts`, `sportReview.ts`, `reviewData.ts`, textes `src/domain/texts/sportReview.ts`, lecture `src/db/sportReviewData.ts`, écran `src/app/bilan-sport.tsx`, tables `sport_review` et `sport_action` ; étape 2, partie « Sport » du bilan du dimanche : `src/domain/sportWeek.ts`, colonne `sport_json` de `coach_review`, une action écrite par l'app et une par le modèle ; consignes à tester avec les deux modèles : docs/COACH_LOT_8_VERIFICATION.md ; étape 3, synthèse de la semaine finie dans l'onglet Programme : `src/domain/programSynthesis.ts`, écran `src/app/programme-bilan.tsx`) : bilans sportifs de la semaine, du mois, du trimestre et de l'année, écrits par l'app (jamais par le modèle) ; progrès par activité (niveau et pratique séparés) ; deux actions au plus, vérifiées au bilan suivant ; synthèse de la semaine dans l'onglet Programme. Règles et exemples : docs/BILANS_SPORT.md, fiche L23, DESIGN.md « Écrans du lot 8 ». Aucune nouvelle dépendance ni permission.
- **Bilan du dimanche écrit par l'app** (27 décembre 2026, même branche) : textes relus dans docs/BILAN_SEMAINE_TEXTES.md ; calcul `src/domain/weekStory.ts`, textes `src/domain/texts/weekStory.ts`, colonne `story_json`, seuils `settings.weekStory`. Le modèle du coach ne rédige plus le bilan (`runWeeklyReview` reste dans le code, plus appelé). Onglet Coach : section « Tes questions » (jour seul). Réponses libres (partie 9 des textes, 27 décembre 2026) : codées (`src/domain/freeQuestions.ts`, textes `src/domain/texts/freeQuestions.ts`) ; le modèle ne rédige plus les réponses, il choisit seulement un numéro dans une liste fermée quand l’app ne reconnaît pas la question (à tester avec les deux modèles) ; « Questions sans réponse » dans Contrôle des données. « Pourquoi ? » reste rédigé par le modèle.
- **Lot 8, suite** (même branche) : changements de fond (`src/domain/backgroundChanges.ts`, textes `src/domain/texts/background.ts`, section de Tendances et du bilan du mois ; fiche L24) ; suivi des actions du dimanche (`src/domain/weekFollow.ts`, gardé dans `sport_json`, vérifié par le bilan suivant).
- **Lot 9** (F16, terminé : fusionné via la PR #69, APK testé le 29 décembre 2026 ; condition de passage à vérifier à l'usage ; étape 0, documents et maquettes ; étape 1, zone travaillée : `src/domain/workZone.ts`, `src/db/workZones.ts`, `src/components/WorkZoneCard.tsx`, table `session_zone` ; étape 2, remplacement : `src/domain/programReplace.ts`, `src/domain/texts/programReplace.ts`, écran `programme-remplacer.tsx`, table `program_replacement` ; étape 3, rééquilibrage : écran `programme-reequilibrer.tsx` ; même branche : séances faites en plus comptées, « Marche du quotidien » `src/domain/dailyWalk.ts`, question « Mon coucher est-il régulier ? ») : zone travaillée (haut, bas, complet) et « Remplacer cette séance » avec rééquilibrage de la semaine. Étapes : 1 zone travaillée, 2 remplacement, 3 rééquilibrage. DESIGN.md « Écrans du lot 9 ». Aucune nouvelle dépendance ni permission.
- **Lot 10** (F17, terminé : APK testé le 29 décembre 2026 ; condition de passage à vérifier à l'usage ; étape 0, documents et maquettes ; étape 1, sauvegarde automatique : `src/domain/backupPlan.ts`, `src/db/backupState.ts` (clés `backup_…`, ni exportées ni restaurées), `src/background/autoBackup.ts`, étapes 2 à 4 codées : `src/domain/reminders.ts` et `src/background/dailyReminders.ts` (quatre notifications), `src/domain/recapHighlights.ts` (deux phrases du récap)) : sauvegarde automatique hebdomadaire et nouvelles notifications (bracelet silencieux, protéines du soir, séances restantes, bilan prêt, sauvegarde), deux phrases de plus au récap (fatigue légère, bonne nouvelle). DESIGN.md « Écrans du lot 10 ». Aucune nouvelle dépendance ni permission.
- **Suite** (feuille de route du 29 décembre 2026, cahier des charges, section 7) : après le lot 10, lot 11, suivi d'une gêne et effet sur les prochains jours ; mars 2027 au plus tôt, score ajusté au ressenti et prévision de la VFC ; backlog : courbe d'énergie et heure d'entraînement idéale, séries par muscle, exercices de force personnels, stress de fond, rapport mensuel en PDF.
- **Ouverture plus rapide** (29 décembre 2026, APK testé) : la FC des séances se lit en partant des séances (`HEART_RATE_DURING_EXERCISE`, `CROSS JOIN`) ; sans cela SQLite parcourait toute la FC de l'année (plusieurs secondes à chaque lecture). Test sur le plan de requête : `src/db/heartRateQuery.test.ts`.
- **Corrections hors lot** (16 décembre 2026) : ouverture pendant une synchro en cours, une seule lecture dans l'onglet Sport, nombre de repas regroupés (avancé du lot 6, qui garde les repas protéinés) ; coach : texte affiché seulement une fois validé, synthèse du modèle gardée quand seules ses actions sont refusées, consignes du bilan revues, phrases répétées retirées. 22 décembre 2026 : les questions proposées par l’app, et les questions tapées de même sens, reçoivent une réponse écrite par l’app, sans le modèle (`src/domain/coachAnswers.ts`, textes `src/domain/texts/coachAnswers.ts` relus dans docs/COACH_REPONSES.md ; un test exige une réponse pour chaque bouton). Le modèle garde les autres questions tapées, avec une fiche « À savoir » par sujet (`COACH_TOPICS`) ; s’il échoue, la réponse écrite la plus proche s’affiche. Contrôle : affirmations fausses refusées, conseils creux retirés.

## Coach IA
- **100 % local** : le modèle tourne sur le téléphone. Aucun appel réseau dans le code du coach (ni API en ligne, ni téléchargement du modèle depuis l'app). L'APK de production reste sans permission Internet.
- Téléphone : Google Pixel 11 depuis le 15 décembre 2026 (données reprises par « Restaurer une sauvegarde ») ; le modèle a été choisi et mesuré au lot 4 sur l'ancien téléphone, un Samsung Galaxy S21 5G (8 Go de RAM, sans Gemini Nano). Modèle : petit modèle ouvert (environ 1 à 1,5 milliard de paramètres, quantifié, fichier d'environ 1 Go), installé une fois par **import manuel du fichier** (`expo-document-picker`), vérifié (taille et empreinte SHA-256) puis copié dans l'espace privé de l'app. Supprimable depuis l'app. Quatre modèles acceptés (LFM2.5 1.2B et Luth-LFM2 1.2B du lot 4, puis Gemma 4 E2B et Qwen 3.5 2B essayés en décembre 2026, voir `docs/RAPPORT_LOT_4_MODELE.md`), un seul installé à la fois, interchangeables depuis l'écran Modèle du coach : vérifier toute modification des consignes du coach avec les deux modèles du lot 4 au moins. Essai en cours (décembre 2026, Pixel 11) : Gemma 4 E2B et Qwen 3.5 2B acceptés aussi, comparés par « Essais du coach » (Contrôle des données) ; réflexion préalable des modèles coupée (`enable_thinking: false`).
- Usages : bilan de la semaine, bouton « Pourquoi ? » sur les alertes et les liens observés, questions libres encadrées. Le plan de semaine est reporté.
- **Le coach ne calcule rien** : il reformule et explique uniquement les chiffres déjà calculés par l'app. Sa seule source de chiffres est le résumé produit par `src/domain/` (`coachContext.ts`). Partage des rôles (décidé au lot 4, étape C3) : **l'app écrit le constat chiffré** (« Chiffres utilisés »), toujours juste ; **le modèle n'écrit que l'explication et l'action, sans aucun chiffre**. Chaque conseil est contrôlé phrase par phrase : un verdict contredit fait refuser la réponse (nouvelle génération, puis conseil de repli) ; une phrase avec un chiffre, un diagnostic, un jugement non mesuré ou une maladresse est seulement retirée ; le style (vouvoiement, sujet voisin) est toléré. Une réponse qui perd son explication ou son action est refusée. Règles du contrôle dans `settings.ts`.
- Jamais de diagnostic médical ; le coach dit « je ne sais pas » quand l'information manque.
- Le modèle n'est chargé que sur l'onglet Coach ou pour un « Pourquoi ? », puis libéré. Aucune génération en arrière-plan. Le bilan de la semaine est donc généré à la première ouverture de l'onglet Coach à partir du dimanche.
- Les fichiers de modèle (`*.gguf`, `*.pte`, `*.bin`, `*.safetensors`, `*.onnx`…) ne vont **jamais** dans le dépôt (bloqués par `.gitignore`).
- Les tests du coach utilisent un modèle simulé et des données fictives.

## Design
Lire [DESIGN.md](DESIGN.md) avant toute modification d'interface et le respecter. Tant que DESIGN.md n'existe pas (lot 0), garder une interface minimale et lisible, sans travail graphique.
Quand une modification change ce que décrit DESIGN.md (couleur, bouton, écran), vérifier que le README ne contredit pas la nouvelle version.

## Façon de travailler
- Commencer toujours par un plan court et attendre la validation avant d'écrire du code.
- Demander une validation à chaque étape majeure : création du projet, nouvelle fonctionnalité, changement d'architecture, ajout d'une dépendance ou d'une permission Android. Pour une petite modification, avancer sans demander.
- Faire de petites modifications et vérifier que ça fonctionne après chacune.
- Après chaque étape, résumer en 3 à 5 lignes ce qui a changé et comment le vérifier.
- Ne jamais supprimer de fichiers ni installer d'outil global sans demander.
- N'ajouter aucune fonctionnalité non demandée et ne pas réécrire du code qui marche.
- En cas de blocage après 2 tentatives : s'arrêter, expliquer le problème et proposer des options. Ne pas tourner en boucle.

## Dépendances
- Pour ajouter un module Expo (SQLite, notifications, tâches de fond, etc.) : utiliser `npx expo install <nom>`, jamais `npm install`, afin de garantir la compatibilité avec le SDK.
- Modules prévus (à ajouter seulement quand le lot en a besoin, avec validation) : `react-native-health-connect`, `expo-build-properties`, `expo-dev-client`, `expo-sqlite`, `expo-notifications`, `expo-background-task` + `expo-task-manager`, `jest-expo`, `expo-document-picker` (import du fichier du modèle du coach), et le moteur IA local choisi au test de faisabilité du lot 4 (`llama.rn` ou `react-native-executorch`).
- Tâches de fond : `expo-background-task` (minimum 15 minutes entre deux exécutions sur Android). Synchro au plus une fois par heure.
- Ne jamais ajouter manuellement `expo-modules-core` ni `expo-modules-autolinking` dans `package.json` : ce sont des dépendances internes gérées par Expo. Lancer `npx expo install --fix` si nécessaire.
- **Dependabot** : ne jamais fusionner une PR Dependabot qui touche les dépendances npm (Dependabot ne connaît pas les versions attendues par le SDK Expo). À la place : `npx expo install --check`, puis `npx expo install --fix` sur une branche dédiée, et fermer la PR Dependabot avec une explication. Les PR Dependabot sur les actions GitHub (`.github/workflows`) peuvent être fusionnées après un build réussi.

## Qualité du code (avant chaque build ou grosse étape)
- Exécuter systématiquement :
  1. `npx expo-doctor` (objectif : aucune erreur)
  2. `npx expo lint`
  3. `npx tsc --noEmit`
  4. `npx jest` (dès que `src/domain/` contient des calculs)
- Si `expo-doctor` signale des versions incompatibles : `npx expo install --fix`, puis relancer les vérifications.

## Git et GitHub
- Le code est versionné avec Git et poussé sur GitHub (dépôt **public**, choix assumé de l'utilisateur) : rien de personnel n'y entre, ni donnée de santé ni secret.
- Faire un commit de sécurité avant chaque grosse modification.
- Faire des commits fréquents avec des messages clairs en français.
- Ne jamais travailler directement sur la branche `main`.
- Créer une branche par lot ou fonctionnalité majeure (nom clair, par exemple `lot-0-inventaire-donnees`).
- Après chaque étape validée : commit, puis push de la branche sur GitHub.
- Fusionner dans `main` uniquement après validation de l'utilisateur, quand l'APK de la branche a été testé.
- Une fusion demande un accord explicite qui nomme la PR (par exemple « fusionne la #22 »). Un « ok » général ne suffit pas.
- Dans chaque résumé, distinguer clairement « APK construit » (le build GitHub a réussi) et « APK testé » (installé et vérifié sur le téléphone par l'utilisateur).
- Après une fusion qui a eu des conflits, relire le résultat sur `package.json` et `.github/workflows/` pour vérifier qu'aucune mise à jour n'a été annulée par erreur.
- Après la fusion, expliquer ce qui a été fait et proposer de supprimer la branche.
- Ne jamais mettre de secrets dans le dépôt (clés API, mots de passe, fichiers de signature) ni de données de santé. Utiliser le fichier `.gitignore`.
- Ne jamais faire de force push ni réécrire l'historique sans accord.

## Travail en parallèle (plusieurs sessions)
- Plusieurs sessions peuvent travailler en même temps sur le projet. Au début de chaque tâche, vérifier avec `git status` et `git worktree list` qu'aucune autre session n'utilise déjà le dossier courant.
- Si le dossier principal est occupé par une autre session : ne jamais y changer de branche, y faire de commit ni y modifier de fichier. Travailler dans un **worktree** (copie de travail séparée, reliée au même dépôt Git).
- Créer un worktree : `git worktree add .claude/worktrees/<nom> -b <branche> origin/main`, puis travailler uniquement dans ce dossier. Le lancement `claude --worktree <nom>` fait la même chose, mais peut échouer sous Windows (différence de majuscule `c:` / `C:` dans les chemins) : utiliser alors la commande Git.
- Une branche par session, jamais la même branche dans deux sessions.
- Une seule session à la fois modifie `package.json` et `package-lock.json` (ajout ou mise à jour de dépendances), car ce sont les fichiers qui créent le plus de conflits.
- Répartir les sujets pour que deux sessions ne modifient pas les mêmes fichiers en même temps (par exemple : une session sur `src/domain/`, une autre sur les écrans).
- Si deux sessions lancent `npx expo start` en même temps, utiliser un port différent pour la seconde : `npx expo start --port 8082`.
- `node_modules` d'un worktree : le dossier n'existe pas au départ. Ne lancer `npm ci` que si des vérifications ou un serveur Expo sont nécessaires, et le placer hors de OneDrive (jonction vers `C:\dev\biohacking-app\node_modules-<nom>`, comme expliqué dans le README).
- Avant de fusionner une branche, récupérer `main` (`git merge main`) pour intégrer le travail des autres sessions et relancer les vérifications.
- À la fin : fusion après validation de l'utilisateur, puis `git worktree remove .claude/worktrees/<nom>` et suppression de la branche.
- Ne jamais mettre dans un commit les fichiers temporaires d'une session (`run.log`, `node_modules_old/`, exports de données, etc.). Ajouter les fichiers un par un, jamais `git add .` ni `git add -A`.

## Build de l'APK
- Méthode unique : **GitHub Actions**, déclenchement manuel depuis l'onglet Actions. Deux workflows :
  - `.github/workflows/build-dev-apk.yml` : **APK de développement** (avec `expo-dev-client`), à réinstaller seulement quand une dépendance native ou une permission change. Entre deux, les modifications de code se voient en rechargeant l'app depuis `npx expo start`.
  - `.github/workflows/build-apk.yml` : **APK de production** (sans permission Internet), pour l'usage au quotidien.
- Les APK signés sont publiés comme artifacts téléchargeables (`biohacking-dev-apk` et `biohacking-apk`).
- Avant chaque build : exécuter les vérifications de la section « Qualité du code ».
- **Erreurs connues et correctifs :**
  - `generateInlineModules` (SyntaxError JSON) → ajouter `npm_config_warn: "false"` dans l'env du workflow.
  - `Could not get unknown property 'BIOHACK_...'` → passer les propriétés via `./gradlew -PKEY=VALUE` (pas via `gradle.properties`).
  - Dans les blocs `signingConfigs`, utiliser `project.getProperty('KEY')` plutôt que la variable nue `KEY`.
  - APK de production qui plante à l'ouverture (`NoSuchMethodException: androidx.work.impl.WorkDatabase_Impl.<init>`) → le compactage R8 a retiré du code utilisé par la tâche de fond : garder `enableMinifyInReleaseBuilds: false` et `enableShrinkResourcesInReleaseBuilds: false` dans `expo-build-properties` (`app.json`).
  - `OutOfMemoryError: Java heap space` (tâche `mergeDexRelease`) → mémoire de Gradle portée à 4 Go dans les deux workflows (`-Dorg.gradle.jvmargs=-Xmx4g`) ; si l'erreur revient, augmenter cette valeur.
  - `UnknownHostException: github.com` au téléchargement de Gradle → panne réseau de GitHub : relancer plus tard, sans rien changer.
  - Classe en double `HealthConnectPackage` au build → le paquet obsolète `expo-health-connect` est présent : le retirer et relancer `npx expo prebuild --clean`.
- Donner les commandes exactes à copier-coller pour lancer le workflow.
- Expliquer comment télécharger et installer l'APK sur le téléphone (artifact → ZIP → `.apk`).
- Un build dure 20 à 30 minutes : donner le lien du build à l'utilisateur. Si la session a redémarré pendant un build, revérifier son état avec `gh run view <ID>` avant de conclure.

## Gestion des erreurs natives (Gradle / Android)
- Si une erreur Gradle survient en CI (GitHub Actions), diagnostiquer avec `gh run view <ID> --log`.
- Les erreurs connues ont des correctifs documentés dans la section « Build de l'APK » ci-dessus.
- Après 2 tentatives infructueuses sur une erreur technique : s'arrêter, expliquer clairement le problème et proposer des options.

## Maîtrise des coûts
- Lire uniquement les fichiers nécessaires, pas tout le projet à chaque fois.
- Ne pas parcourir `node_modules/`, `.expo/`, `android/`, `ios/`, `dist/`, `build/`, les fichiers `*.apk` / `*.aab` ni `package-lock.json`.
- Prévenir l'utilisateur quand la conversation devient longue et suggérer de démarrer une nouvelle tâche.

## Secrets
- Ne jamais créer ni modifier de secret GitHub, de keystore ou de mot de passe de signature.
- Ne jamais lire `credentials.json`, le dossier `credentials/`, les fichiers `*.jks`, `*.keystore` ni les fichiers `.env` (lecture bloquée dans `.claude/settings.json`).

## Documentation
- Tenir à jour le fichier `README.md` : objectif de l'app, comment la lancer, comment construire les deux APK.
- Mettre à jour le README après chaque fusion dans `main` si la structure du projet ou les commandes changent.
- Quand un lot change ce que prévoit le cahier des charges (données indisponibles, règle ajustée), le signaler et proposer la mise à jour de `docs/CAHIER_DES_CHARGES.md`.
