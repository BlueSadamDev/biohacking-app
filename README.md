# Aube (biohacking-app)

**Aube** est une application Android personnelle de biohacking. Elle lit via Health Connect les données du bracelet Amazfit Helio Strap et les repas de l'app Suivi macro, importe à la main les séances de la montre Suunto (fichiers FIT, totaux seulement), puis produit un récap du matin, des alertes et des insights sport. Toutes les données restent sur le téléphone : la sauvegarde automatique d’Android (copie vers Google Drive) est désactivée, les données se sauvegardent par export CSV, manuel ou automatique chaque semaine dans un dossier choisi (Réglages > Mes données ; fichiers non chiffrés).

- Cahier des charges : [docs/CAHIER_DES_CHARGES.md](docs/CAHIER_DES_CHARGES.md)
- Règles de travail : [CLAUDE.md](CLAUDE.md)
- Charte graphique et identité : [DESIGN.md](DESIGN.md)
- Technologie : Expo (React Native, TypeScript), Expo Router.
- État : lots 1 (récap du matin), 2 (alertes, charge, nutrition), 3 (progression et corrélations), 4 (coach IA local), 4.1 (fiabilité), 5a (étiquettes de période et journal du matin), 5a.1 (écriture et relief), 5b, 5d, 5c, 7 (Programme : objectif, plan et suivi ; import Suunto) 8 (bilans sportifs ; bilan du dimanche et réponses aux questions écrits par l'app) et 9 (zone travaillée ; remplacement d'une séance et rééquilibrage de la semaine ; séances en plus ; marche du quotidien) terminés, ainsi que la correction de la charge (rattrapage de la fréquence cardiaque des séances, charge « non fiable » si trop de séances manquent de mesures). Pendant la pause d'usage (du 16 novembre au 7 décembre 2026, pour terminer la calibration des normes) : le lot 5b (moteur d'analyses, en 4 étapes). Étape 1 : mesure de la synchro (carte « Dernières synchros » dans Contrôle des données : durées et comptages des 10 dernières synchros, jamais de valeurs), puis son accélération : relecture des derniers jours à chaque synchro avec suppression des enregistrements disparus, plus suivi des modifications Health Connect (un jeton par type) pour les corrections plus anciennes, fréquence cardiaque lue seulement pendant le sommeil et les séances, dernière nuit lue d'abord à l'ouverture, nuits calculées une seule fois par synchro, et bouton « Rattraper l'historique (365 jours) » dans Contrôle des données. Étape 2 (qualité des données, recalculée sur tout l'historique) : activités et séances (au moins 45 min, ou musculation), activités qui se chevauchent fusionnées, nuits coupées réunies, mesures aberrantes écartées, FC au repos au 10e centile, charge estimée des activités sans fréquence cardiaque, ratio de charge en moyennes exponentielles, repas de Suivi macro seulement, repas tardif calculé, avis sur les alertes, et cartes de contrôle correspondantes. Étape 3 (historique) : alertes récentes (7 jours) et historique par mois, bilans du coach datés avec « Relancer le bilan » et « Bilans précédents », conversation du jour et « Conversations précédentes » (nouveaux écrans `alertes-historique.tsx`, `coach-bilan.tsx`, `coach-conversations.tsx`). Étape 4 (moteur statistique, en silence jusqu'au lot 5c) : module `src/domain/stats/` (régression et ridge, bootstrap par blocs, mise à jour bayésienne, CUSUM, modèle forme / fatigue, Benjamini–Hochberg, permutation), six analyses (`src/domain/analyses.ts`) partant des valeurs de départ de docs/PREUVES.md (`settings.ts`, groupe `evidence`), calculées une fois par jour (`src/background/analysisEngine.ts`), historique des découvertes, corrections des liens observés ; résultats visibles seulement dans Contrôle des données. Puis le lot 5d (collecte complémentaire, en 4 étapes) : étape 1, un identifiant par type de notification (le récap du matin n'efface plus que les récaps) ; étape 2, note d'effort de chaque séance de 0 à 10 (notification « Note ta séance », écran `effort.tsx`, carte « Séances à noter » de l'onglet Sport, carte d'effort dans la saisie de musculation ; table `session_effort`, charge perçue = note × minutes, pas encore utilisée dans les calculs). Étape 3, temps d'écran du soir : question « Écran après 21 h » du journal (4 pastilles, en minutes), pré-remplie d'après le téléphone (module maison `modules/screen-time/`, permission « Accès aux données d'utilisation » accordée depuis l'écran Sources ; seul le total de minutes entre 21 h et le coucher est gardé, table `screen_evening`). Étape 4, charge combinant fréquence cardiaque et note d'effort (`src/domain/effortLoad.ts`) : carte de vérification dans Contrôle des données (lien entre charge cardiaque et charge perçue sur au moins 10 séances d'endurance notées, facteur personnel) ; règle active seulement si le lien atteint 0,5 (musculation et escalade : charge perçue × facteur ; endurance sans fréquence cardiaque : idem ; séance sans note : inchangée) ; seuils d'alerte inchangés. Après la pause, le lot 5c (insights, en 4 étapes) : fiabilité des analyses ; section « Ce que tes données montrent » de l'onglet Tendances (une carte par analyse au moins « probable ») et écran Découvertes ; bouton « Pourquoi ? » du coach sur chaque carte ; ajustement des seuils d'alerte d'après les avis « Fausse alerte », proposé dans Réglages > Notifications et jamais appliqué sans validation. Le référentiel des preuves ([docs/PREUVES.md](docs/PREUVES.md)) fixe la liste fermée des liens testés et leurs valeurs de départ. Feuille de route complète dans le cahier des charges, sections 7 et 8.

## Organisation du code

- `src/app/` : les écrans. Onglets : Aujourd'hui, Tendances, Sport, Programme (lot 7 : `programme-questions`, `programme-resume`, `programme-plan`, `programme-seance`, `programme-semaine`, `programme-ajustement`, `programme-remplacer`, `programme-reequilibrer`), Coach (lot 4). Réglages s'ouvre depuis l'accueil (dossier `reglages/` : sommaire, Mes cibles, Mon profil, Notifications, Coach, Mes données). Autres écrans : Détail (dossier `detail/` : HRV, FC au repos, Sommeil, Poids, Ta nuit, Ton effort, Nutrition, et depuis l'onglet Sport : Ta semaine, Force, Masse grasse, Tour de taille, Idée de la semaine), Journal du matin (lot 5a, remplace la saisie du matin ; fichier `saisie.tsx`), Gérer la liste des comportements, Mes périodes, Saisie de séance de musculation, Note ta séance (lot 5d, fichier `effort.tsx`), Sources de données, Alertes, Contrôle des données (fichier `diagnostic.tsx`), Découvertes (toutes les analyses, liens observés et parcours de chaque lien ; fichier `decouvertes.tsx`), Analyses en préparation (fichier `analyses.tsx`), Modèle du coach, Bilans de la semaine, Historique du coach.
- `src/coach/` : coach IA local (lot 4) : installation et vérification du fichier du modèle, moteur local, gardien de la mémoire, « Pourquoi ? » et questions (depuis le lot 8, l'app écrit le bilan de la semaine et les réponses ; le modèle choisit seulement le sujet d'une question qu'elle ne reconnaît pas).
- `src/sources/` : lecture de Health Connect (dont les repas de Suivi macro et les séances) et saisie manuelle (journal du matin : comportements de la veille, poids, ressenti).
- `src/domain/` : calculs purs (valeurs par nuit, normes, calibration, score de récupération, recommandation, charge d'entraînement, nutrition, alertes, zones cardiaques, musculation et 1RM, composition corporelle, liens observés, suggestions de sports et leur catalogue, export CSV, étiquettes de période et journal du matin). Réglages dans `src/domain/settings.ts`, tests à côté de chaque fichier, données fictives dans `src/domain/__fixtures__/`.
- `src/domain/texts/` (lot 5a.1) : les textes affichés, un fichier par domaine (accueil, alertes, journal, liens observés, sport, coach, réglages), avec le relief balisé par astérisques (`*45 % de plus*`, affiché par le composant `RichText`). Le test `textGuard.test.ts` relit tous les textes des écrans et échoue sur une apostrophe droite, « (s) », « à définir », un mot médical ou un mot abandonné du glossaire (DESIGN.md, « Textes »).
- `src/db/` : base de données locale (SQLite), réglages de l'utilisateur, historique des alertes, saisies de musculation, périodes, liste des comportements, export CSV, restauration d'une sauvegarde et effacement. Les écritures passent une par une (file d'attente) et attendent quelques secondes si la base est occupée.
- `src/components/` : composants d'interface réutilisables.
- `src/background/` : synchro en arrière-plan, moteur d'alertes, rappels (saisie de musculation, période ouverte depuis 14 jours) et notification du récap du matin.
- `modules/zepp-launcher/` : petit module Android maison (lot 4.1) qui détecte l'app Zepp et l'ouvre (bouton « Ouvrir Zepp » de l'accueil). Il contient la déclaration `<queries>` qui rend Zepp visible pour Aube (ce n'est pas une permission). Code natif : le modifier demande un nouvel APK de développement.
- `modules/screen-time/` : petit module Android maison (lot 5d) qui lit les moments où l'écran s'allume et s'éteint (jamais les apps utilisées), pour pré-remplir « Écran après 21 h » dans le journal. Il déclare la permission « Accès aux données d'utilisation » (`PACKAGE_USAGE_STATS`), que l'utilisateur accorde lui-même depuis l'écran Sources. Code natif : le modifier demande un nouvel APK de développement.
- `assets/brand/` : logos SVG d'Aube, source de l'icône et de l'écran de démarrage.

## Installer le projet sur l'ordinateur

Prérequis : Node.js (version 20 ou plus récente) et Git.

Le dossier du projet est dans OneDrive. Pour éviter que OneDrive synchronise les dizaines de milliers de fichiers de `node_modules` (les bibliothèques installées), ce dossier est rangé hors de OneDrive, dans `C:\dev\biohacking-app\node_modules`, et relié au projet par une **jonction** (un raccourci de dossier que les outils voient comme un vrai dossier).

À faire une seule fois, dans PowerShell, depuis le dossier du projet :

```powershell
New-Item -ItemType Directory -Force "C:\dev\biohacking-app\node_modules"
cmd /c mklink /J "$PWD\node_modules" "C:\dev\biohacking-app\node_modules"
npm ci
```

Pour un worktree (copie de travail séparée), même principe avec un dossier dédié : `C:\dev\biohacking-app\node_modules-<nom>`.

## Vérifications avant un build

```powershell
npx expo-doctor
npx expo lint
npx tsc --noEmit
npx jest
```

Le test de migration de la base (`src/db/migration.test.ts`) utilise le module SQLite intégré à Node (version 22.5 ou plus récente) ; avec un Node plus ancien, il est simplement ignoré.

## Lancer l'app

L'app n'utilise pas Expo Go (Health Connect contient du code natif). Il faut installer sur le téléphone l'**APK de développement**, puis lancer sur l'ordinateur :

```powershell
npx expo start
```

et ouvrir le projet depuis l'app installée sur le téléphone (même réseau Wi-Fi).

**Si le téléphone ne trouve pas l'ordinateur** (écran noir ; Windows bloque souvent les connexions quand le Wi-Fi est classé « Public »), passer par le câble USB avec l'outil Android `adb` (dossier « platform-tools » de Google, rangé ici dans `C:\dev\android-platform-tools`). Activer une fois le débogage USB sur le téléphone (Paramètres > Options de développement), brancher le câble, accepter « Autoriser le débogage USB », puis :

```powershell
C:\dev\android-platform-tools\platform-tools\adb.exe reverse tcp:8081 tcp:8081
```

et choisir `http://localhost:8081` dans l'app de développement. À refaire à chaque branchement du câble.

## Installer le modèle du coach (lot 4)

Le coach utilise un petit modèle d'IA ouvert qui tourne **sur le téléphone**, sans Internet. L'app ne télécharge rien : le fichier s'installe une fois, à la main. Il ne doit **jamais** être mis dans le dépôt (le `.gitignore` bloque les `*.gguf`).

| | |
|---|---|
| Modèle | LFM2.5 1.2B Instruct, quantification Q4_K_M (licence LFM Open License v1.0, usage personnel autorisé) |
| Fichier | `LFM2.5-1.2B-Instruct-Q4_K_M.gguf` (731 Mo) |
| Téléchargement | [lien figé sur Hugging Face](https://huggingface.co/LiquidAI/LFM2.5-1.2B-Instruct-GGUF/resolve/8ed288026e23958ad9dfa92d53ed773a8eee7125/LFM2.5-1.2B-Instruct-Q4_K_M.gguf) |
| Empreinte SHA-256 | `b1b3de114215d9507409a662a501a631095a479a419584e8a2ded6304b19b4f5` |

1. Sur l'ordinateur, télécharger le fichier avec le lien ci-dessus (le ranger hors du dossier du projet, par exemple dans `C:\dev\modeles-coach`).
2. Le copier dans le dossier **Téléchargements** du téléphone : câble USB, mode « Transfert de fichiers », puis glisser le fichier dans `Download` ; ou en ligne de commande : `adb push <fichier> /sdcard/Download/`.
3. Dans Aube, depuis l’accueil : **Réglages > Coach > Modèle du coach > Choisir le fichier du modèle**. L'app vérifie la taille et l'empreinte (environ une minute), puis le range dans son espace privé. Le fichier de Téléchargements peut ensuite être supprimé.

Le choix de ce modèle est expliqué dans [docs/RAPPORT_LOT_4_MODELE.md](docs/RAPPORT_LOT_4_MODELE.md).

**Second modèle accepté** : l'app accepte aussi Luth-LFM2 1.2B, une version de LFM2 entraînée en français (souvent meilleure en français à l'usage). Un seul modèle est installé à la fois : dans **Modèle du coach > Changer de modèle**, le fichier choisi remplace l'autre. Garder les deux fichiers sur l'ordinateur pour pouvoir passer de l'un à l'autre.

| | |
|---|---|
| Modèle | Luth-LFM2 1.2B, quantification Q4_K_M de mradermacher (licence LFM 1.0, usage personnel autorisé) |
| Fichier | `Luth-LFM2-1.2B.Q4_K_M.gguf` (731 Mo) |
| Téléchargement | [lien figé sur Hugging Face](https://huggingface.co/mradermacher/Luth-LFM2-1.2B-GGUF/resolve/5f91c560983cf8874def628fd4a3fb5ef7333a16/Luth-LFM2-1.2B.Q4_K_M.gguf) |
| Empreinte SHA-256 | `9ca9c9a4f53ec05855434061a65f541e1336a47fa7fdc38a2215b6a6e4e7d18d` |

**Essai de modèles plus gros (décembre 2026)** : avec le Pixel 11 (12 Go de mémoire vive), l'app accepte aussi deux modèles d'environ 2 milliards de paramètres, plus lourds mais qui devraient mieux suivre les consignes et mieux écrire. Même installation (le fichier choisi remplace l'autre). Pour comparer : **Contrôle des données > Essais du coach** (issue et durée moyenne de chaque rédaction, par modèle). Résultat de l'essai dans [docs/RAPPORT_LOT_4_MODELE.md](docs/RAPPORT_LOT_4_MODELE.md).

| | Gemma 4 E2B | Qwen 3.5 2B |
|---|---|---|
| Origine et licence | Google, conversion Q4_0 de ggml-org (Apache 2.0) | Alibaba, quantification Q4_K_M d'Unsloth (Apache 2.0) |
| Fichier | `gemma-4-E2B-it-Q4_0.gguf` (2,8 Go) | `Qwen3.5-2B-Q4_K_M.gguf` (1,3 Go) |
| Téléchargement | [lien figé sur Hugging Face](https://huggingface.co/ggml-org/gemma-4-E2B-it-GGUF/resolve/2a8538c2e2d4687953a86c422c7c623cfd022880/gemma-4-E2B-it-Q4_0.gguf) | [lien figé sur Hugging Face](https://huggingface.co/unsloth/Qwen3.5-2B-GGUF/resolve/f6d5376be1edb4d416d56da11e5397a961aca8ae/Qwen3.5-2B-Q4_K_M.gguf) |
| Empreinte SHA-256 | `8e30dff3ac4c8434c49a7036fa15564bdbb6044e42bf04550bf1a096ad7e6a52` | `aaf42c8b7c3cab2bf3d69c355048d4a0ee9973d48f16c731c0520ee914699223` |

## Construire les APK

Par GitHub Actions, déclenchement manuel (onglet Actions > choisir le workflow > « Run workflow », ou en ligne de commande ci-dessous). Un build dure 20 à 30 minutes.

| APK | Workflow | Artifact | Particularités |
|---|---|---|---|
| Développement | `build-dev-apk.yml` | `biohacking-dev-apk` | Nom « Aube (dev) », s'installe à côté de l'app de production. Signé avec la clé de développement d'Expo : aucun secret nécessaire. À reconstruire seulement quand une dépendance native ou une permission change. |
| Production | `build-apk.yml` | `biohacking-apk` | Sans permission Internet (le build échoue si elle est présente), sans accès au stockage ni affichage par-dessus les autres apps. Signé avec les 4 secrets ci-dessous. |

```powershell
gh workflow run build-dev-apk.yml --ref <branche>
gh workflow run build-apk.yml --ref <branche>
```

Secrets GitHub nécessaires pour la production (Settings > Secrets and variables > Actions) : `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_PASSWORD`, `ANDROID_KEY_ALIAS`.

**Installer l'APK** : ouvrir la page du build terminé, télécharger l'artifact (un fichier ZIP) en bas de page, extraire le `.apk`, le copier sur le téléphone et l'ouvrir (autoriser l'installation depuis cette source si Android le demande).
