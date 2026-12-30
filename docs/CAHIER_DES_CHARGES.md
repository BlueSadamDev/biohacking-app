# Cahier des charges – App de biohacking Android

Nov 12, 2026 · @Lolo

## 1. Contexte et objectifs

L'application transforme les données de mes capteurs en trois choses : un récap chaque matin, des alertes quand une métrique dérape, et un suivi de ma progression sportive. Elle est conçue pour un seul utilisateur, moi, et tourne entièrement sur mon téléphone Android.

**Profil**

- Environ 5 h de sport par semaine : musculation et entraînement composite, avec parfois de la course et de l'escalade.
- Objectif physique : être musclé sans être gras (prise de muscle et maîtrise du taux de gras).

**Objectifs de l'application**

1. **Récap du matin** : savoir avant la journée comment j'ai récupéré et quelle intensité viser.
2. **Alertes proactives** : être prévenu quand une métrique sort de ma norme personnelle (HRV, FC au repos, sommeil, charge).
3. **Insights sport** : répondre à « est-ce que je progresse ? » et « qu'est-ce que je pourrais ajouter comme autre sport ? ».
4. **Recommandations actionnables** : chaque constat débouche sur une action concrète, pas seulement sur un chiffre.

**Hors périmètre pour l'instant** : multi-utilisateurs, publication sur le Play Store, synchronisation cloud, tout traitement par une IA hors du téléphone (API en ligne, cloud), plan d'entraînement généré par le coach (le Programme, F14, est calculé par des règles écrites).

## 2. Sources de données

Le Helio Strap, lu via Health Connect, est la source principale et automatique. L'app Zepp écrit dans Health Connect depuis 2024 ([Notebookcheck](https://www.notebookcheck.net/Amazfit-smartwatches-get-new-Health-Connect-data-sync-feature.951489.0.html)). L'app Suivi macro écrit elle aussi dans Health Connect les calories et les macros des repas (vérifié). La Suunto, elle, n'écrit rien dans Health Connect (confirmé au lot 0) : elle était abandonnée jusqu'au 26 décembre 2026. **Depuis (F14), ses séances de course, de marche et de randonnée s'importent par fichier FIT**, choisi à la main. Si un jour une appli passerelle (Health Sync ou FitnessSyncer) écrit les séances Suunto dans Health Connect, elles seront lues comme une source de plus, sans autre changement que la table de fusion (section 3).

| Source | Données | Voie d'accès | Point de vigilance |
| --- | --- | --- | --- |
| Amazfit Helio Strap (app Zepp), porté en permanence | FC continue, FC au repos, HRV, sommeil, séances, pas, poids (confirmés au lot 0) ; pas de VO2max | Health Connect, automatique | HRV et FC au repos arrivent en nombreuses mesures par jour (voir section 3) ; latence de 15 à 30 min |
| Suunto 9 Peak Pro (app Suunto) | Séances détaillées : GPS, distance, dénivelé, allure, FC, cadence | Import manuel du fichier FIT (F14, lot 7, étape 2) ; connexion directe à Health Connect à retester | Ni sommeil ni HRV. N'écrit pas dans Health Connect |
| Poids | Poids, éventuellement % de masse grasse | Saisie manuelle dans l'app (prioritaire) ; Zepp via Health Connect en secours | Valeur Zepp retenue seulement les jours sans saisie manuelle. Pesée dans les mêmes conditions (le matin à jeun) |
| Suivi macro (app développée par un ami) | Calories et macros des repas (protéines, glucides, lipides), totalisées par jour | Health Connect, automatique (app d'origine : Suivi macro) | Garder l'app d'origine de chaque repas pour ne compter que ceux de Suivi macro |
| Ressenti (optionnel) | Fatigue, courbatures, humeur, note de séance (1 à 5) | Saisie dans l'app, 10 secondes le matin | Facultatif, mais très utile pour les corrélations |

**Constat du lot 0** (voir [RAPPORT_LOT_0.md](RAPPORT_LOT_0.md)) : Zepp écrit dans Health Connect tous les types lus au lot 0 (dont la HRV et le poids), sauf la VO2max. La Suunto n'écrit rien : sa connexion à Health Connect échoue du côté de l'app Suunto. Le Helio Strap est donc la seule source automatique de données de santé et de sport. La course est suivie sans GPS, par sa FC (durée, zones cardiaques, temps en zone 2).

**Principe d'ouverture** : chaque source passe par un « connecteur » interchangeable. On peut ainsi ajouter plus tard la Suunto (via une appli passerelle vers Health Connect) ou une autre app sans toucher au reste.

**Prérequis technique** : lire l'historique et lire en arrière-plan demandent des permissions Health Connect spécifiques ([doc Android](https://developer.android.com/health-and-fitness/health-connect/data-types)). En usage personnel, sans publication sur le Play Store, aucune déclaration n'est à faire auprès de Google.

## 3. Fusion des sources

La règle : pas de moyenne, une source prioritaire par métrique et une source de secours. Moyenner deux capteurs qui mesurent différemment brouille les tendances. Pour les insights, la constance d'une même source compte plus que la précision absolue.

| Métrique | Source prioritaire | Secours | Règle |
| --- | --- | --- | --- |
| FC pendant les séances | Helio Strap | — | Le capteur optique au poignet décroche en musculation et en escalade (flexion du poignet, prise en main). Le strap est plus stable. Sert aussi aux zones cardiaques (section 5) |
| Distance, dénivelé, allure | Suunto, par fichier FIT (F14, lot 7) | Saisie de la montée à la main | Totaux seulement, jamais le tracé GPS. Sans fichier, la course est suivie par la FC du Helio Strap |
| Type d'activité | Ma correction (F14, lot 7) | Suunto, puis Helio Strap | Le type d'origine est toujours conservé |
| Séances | Helio Strap (immédiat) | — | Si une source passerelle s'ajoute un jour (séances Suunto), une séance qui chevauche une séance Helio à plus de 50 % la complète (type précis, GPS) au lieu de créer un doublon. Lot 5b : une **activité** est tout ce que le bracelet enregistre (zones et charge) ; une **séance** est une activité d'au moins 45 minutes, ou de la musculation quelle que soit sa durée (séances de la semaine, jours d'entraînement des liens, suggestions). Des activités qui se chevauchent sont fusionnées en une seule avant tout calcul (type de la plus longue ; musculation si l'une l'est) |
| Sommeil | Helio Strap (porté en permanence) | — | Une seule source à vie, pour garder des tendances comparables. Lot 5b : les séances de sommeil d'une même nuit séparées de moins de 60 minutes forment une seule nuit (durée dormie = somme des parties ; HRV et FC au repos sur toutes les parties) |
| HRV nocturne | Helio Strap (Zepp transmet la HRV : confirmé au lot 0) | — | Ne jamais mélanger : chaque constructeur calcule la HRV différemment. Une valeur par nuit : moyenne des mesures prises pendant le sommeil principal, calculée sur le logarithme de la rMSSD (atténue les pics isolés). Lot 5b : avant la moyenne, les valeurs impossibles (rMSSD < 5 ou > 300 ms) puis, à partir de 5 mesures, celles à plus de 3 écarts absolus médians de la médiane de la nuit sont écartées (écart mis à l'échelle d'un écart-type : × 1,4826, décision du 30 novembre 2026) |
| FC au repos | Helio Strap | — | Une valeur par nuit : 10e centile des mesures retenues pendant le sommeil principal (lot 5b, au lieu de la moyenne des 5 plus basses), après avoir écarté les valeurs impossibles (< 30 ou > 220 bpm) et aberrantes (même règle que la HRV) |
| Poids | Saisie manuelle dans l'app | Zepp (Health Connect) | Jamais de moyenne des deux : la saisie fait foi ; la valeur Zepp ne sert que les jours sans saisie |
| Pas, calories dépensées | Helio Strap | — | Une seule source, pas de cumul (double comptage) |
| Repas | Suivi macro | — | Lot 5b : seuls les repas de Suivi macro comptent ; Zepp écrit aussi des repas dans Health Connect, gardés en base mais ignorés (double comptage) |

Pour la HRV et la FC au repos, sans sommeil principal enregistré la nuit concernée, la valeur est affichée « non calculable ». Les paramètres (centile, seuils des mesures impossibles et aberrantes, écart des nuits coupées) sont dans `src/domain/settings.ts`. Toutes ces règles sont recalculées sur tout l'historique à partir des données brutes ; « Contrôle des données » montre les séances fusionnées, les nuits réunies et les mesures écartées (dates et comptages).

**Contrôle de cohérence** (seulement si une source passerelle s'ajoute un jour) : à l'arrivée d'une séance Suunto, si sa FC moyenne diffère de plus de 10 % de celle du Helio Strap, la séance est signalée « donnée douteuse » et exclue des calculs de tendance.

**Paramétrable** : le tableau ci-dessus est un réglage de l'application, pas du code figé. On pourra le modifier après quelques semaines de comparaison réelle des deux capteurs.

## 4. Fonctionnalités

Cinq onglets (Aujourd'hui, Tendances, Sport, Programme, Coach), les Réglages ouverts depuis l'accueil, des écrans secondaires (détail d'un indicateur, journal du matin, saisie de séance, alertes, sources de données, diagnostic, modèle du coach, bilans de la semaine, périodes) et un moteur de règles couvrent le besoin : récap du matin, alertes, progression sportive, tendances, coach, collecte du contexte (périodes particulières, comportements de la veille).

### F1 – Récap du matin

- Notification à une heure réglable (par défaut 7 h 30), ou dès que la nuit est synchronisée.
- Contenu : score de récupération (0 à 100) avec un code couleur, sommeil de la nuit (durée, régularité), HRV et FC au repos comparées à ma norme sur 7 et 30 jours, charge d'entraînement de la semaine.
- **Une recommandation du jour**, par exemple : « Bonne récupération : séance lourde OK » ou « HRV basse depuis 3 jours : séance technique ou mobilité, couché avant 23 h ».
- Rappel nutrition si la veille est sous l'objectif de protéines ou si le bilan calorique s'écarte de la cible.

### F2 – Alertes proactives

- Déclenchées par des règles sur ma norme personnelle, pas sur des seuils génériques (exemples en section 5).
- Chaque alerte contient le constat, la cause probable et une action.
- Pas plus de 2 alertes par jour, regroupées dans le récap quand ce n'est pas urgent. Plage silencieuse la nuit.
- Historique (lot 5b) : l'écran Alertes montre « Aujourd'hui » et « Ces 7 derniers jours » ; une alerte passe dans l'historique après 7 jours ou dès l'avis « Fausse alerte ». L'historique est groupé par mois, filtrable par thème, chargé mois par mois ; rien n'est supprimé automatiquement.

### F3 – Progression sportive

- Volume et intensité par semaine et par type de sport.
- Musculation : le bracelet ne voit ni les charges ni les répétitions. Il faut donc une **saisie rapide de 5 exercices clés** : squat, développé couché, soulevé de terre, presse à cuisses, hip thrust. Après chaque séance de musculation, je saisis les séries de chaque exercice fait (charge × répétitions, charges progressives comprises). La force se suit par le 1RM estimé (formule d'Epley) de la meilleure série.
- Course : suivie sans GPS, par la FC du Helio Strap : durée, temps passé dans chaque zone cardiaque, temps en zone 2. L'allure à FC donnée et la VO2max sont retirées (aucune source).
- Composition corporelle : courbe du poids lissée sur 7 jours, croisée avec les calories et les protéines. On verra ainsi si je prends du muscle ou du gras.
- **Suggestions d'autres sports** pour combler mes manques (par exemple peu d'endurance douce en zone 2, peu de mobilité ou trop de charge sur le haut du corps), choisies parmi des activités faciles à pratiquer à Paris.

### F4 – Tendances et corrélations

- Courbes sur 7, 30 et 90 jours pour chaque métrique.
- Corrélations personnelles calculées localement, affichées seulement quand elles sont assez solides, par exemple : « Les soirs de séance après 20 h, ta HRV de la nuit est inférieure de 12 % en moyenne ».

### F5 – Gestion des données

- Synchronisation Health Connect manuelle et automatique (toutes les heures), nutrition comprise (repas écrits par Suivi macro).
- Saisie du poids et du ressenti, dans le journal du matin (F8) depuis le lot 5a.
- Séances Suunto : import manuel d'un fichier FIT (F14, lot 7).
- Export complet en CSV (sauvegarde) et effacement des données.
- Restauration d'une sauvegarde (décembre 2026) : Réglages > Mes données, « Restaurer une sauvegarde ». L'utilisateur choisit les fichiers d'un export CSV dans le sélecteur de fichiers (le choix d'un dossier ne donne pas le nom des fichiers sur pCloud) ; s'ils viennent de plusieurs sauvegardes, la plus récente est prise et annoncée avant toute modification. Tous les fichiers sont contrôlés d'abord (noms, colonnes, dates, nombres) : un seul fichier invalide et rien n'est appliqué. Après confirmation, les données de l'app sont remplacées par celles de la sauvegarde en une seule transaction (tout ou rien), données Health Connect comprises (une réinstallation ne redonne souvent que 30 jours d'historique). Ne sont pas restaurés : le fichier du modèle du coach, les relevés techniques de synchro. Sauvegarde plus ancienne : une colonne absente prend sa valeur par défaut, une catégorie absente n'est pas touchée. Aucune nouvelle permission ni dépendance.
- Données restaurées et synchro (22 décembre 2026) : sur un téléphone neuf, Health Connect n'a pas l'ancien historique. La date de la restauration est gardée ; une donnée qui commence avant n'est supprimée par la synchro que si la même application en fournit une nouvelle sur le même moment (pas de doublon). Les données postérieures se synchronisent comme d'habitude.
- Écran de diagnostic : dernière synchro par source, types de données reçus, trous dans les données. Depuis le lot 5b : durées et comptages des 10 dernières synchros, et rattrapage de l'historique (365 jours) à la demande.
- Synchro (lot 5b) : à chaque synchro, relecture des derniers jours (depuis la dernière synchro, moins 2 jours) où les enregistrements disparus de Health Connect sont supprimés (jamais les saisies manuelles) ; en plus, suivi des modifications de Health Connect pour les corrections et suppressions plus anciennes (décision du 30 novembre 2026 : le suivi seul a laissé passer des nuits écrites par Zepp) ; fréquence cardiaque lue seulement pendant le sommeil et les séances ; à l'ouverture, la dernière nuit d'abord. Ouverture pendant une synchro déjà en cours (tâche de fond, décembre 2026) : l'accueil se met à jour dès que la nuit y est relue, sans attendre la fin ; si cette synchro relit déjà tout, l'ouverture ne relit que la fréquence cardiaque (rattrapage des séances, fait seulement app ouverte). La lecture lancée depuis Contrôle des données est notée « contrôle des données » dans « Dernières synchros ».

### F6 – Coach

Un coach qui explique mes chiffres en langage naturel, en français, sans que rien ne quitte le téléphone.

- **100 % local** : aucune donnée ne quitte le téléphone et l'APK de production reste sans permission Internet. Le coach utilise un petit modèle ouvert, choisi au lot 4 sur le Samsung Galaxy S21 (sans Gemini Nano), téléphone utilisé jusqu'en décembre 2026 (environ 1 à 1,5 milliard de paramètres, quantifié, fichier d'environ 1 Go). *Essai de décembre 2026* : sur le Pixel 11 (12 Go de mémoire vive), deux modèles d'environ 2 milliards de paramètres sont acceptés aussi (Gemma 4 E2B, fichier de 2,8 Go, et Qwen 3.5 2B, 1,3 Go, licence Apache 2.0), comparés à l'usage grâce au relevé « Essais du coach » de Contrôle des données (issue et durée de chaque rédaction, jamais le texte) ; le modèle retenu est consigné dans `docs/RAPPORT_LOT_4_MODELE.md`.
- **Installation** : une seule fois, par import manuel du fichier du modèle (téléchargé depuis l'ordinateur, copié sur le téléphone, choisi dans l'app). L'app ne télécharge rien. Le modèle peut être supprimé depuis l'app.
- **Usages** :
  - **Bilan de la semaine** : synthèse, ce qui a marché, ce qui coince et 2 actions pour la semaine suivante, avec la liste des chiffres utilisés.
  - **Bouton « Pourquoi ? »** sur les alertes et les liens observés : explication du constat en quelques phrases.
  - **Questions libres encadrées**, avec des questions suggérées.
  - Le plan d'entraînement de la semaine est reporté à plus tard.
- **Règle de sécurité** : le coach ne calcule rien. Il reformule et explique uniquement les chiffres déjà calculés par l'app (sections 3 et 5), ne pose jamais de diagnostic médical, et dit « je ne sais pas » quand l'information manque. Partage des rôles : **l'app écrit le constat chiffré** (« Chiffres utilisés », repris du résumé calculé par l'app, donc toujours juste) et **le modèle n'écrit que l'explication et l'action, sans aucun chiffre**. Chaque conseil est contrôlé (chiffre, verdict contredit, vocabulaire médical, vouvoiement) : s'il est refusé, il est refait une fois, puis remplacé par un conseil de repli, le constat restant affiché.
*(Depuis le 27 décembre 2026, les questions tapées reçoivent aussi une réponse composée par l'app : le modèle ne choisit qu'un sujet dans une liste fermée quand l'app ne reconnaît pas la question, et ne rédige que les « Pourquoi ? ». Voir [BILAN_SEMAINE_TEXTES.md](BILAN_SEMAINE_TEXTES.md), partie 9.)*
*(Depuis le 27 décembre 2026, le bilan de la semaine est écrit par l'app : voir F15. Les règles ci-dessous décrivent l'ancienne rédaction par le modèle.)*
- **Bilan de la semaine** : l'app décide elle-même ce qui a marché et ce qui coince, d'après ses verdicts ; le modèle écrit la phrase de synthèse et 2 actions ciblées sur ce qui coince (si seules ses actions sont refusées, sa synthèse est gardée avec les actions de l'app). Généré à la première ouverture de l'onglet Coach à partir du dimanche (le modèle n'est jamais chargé ailleurs), enregistré, historique consultable.
- **Lot 5b** : la carte du bilan indique quand il a été rédigé et signale les nouvelles données arrivées depuis (une nuit ou une séance terminée après la rédaction). « Relancer le bilan » rédige un bilan à la demande sur les 7 derniers jours, marqué « provisoire » ; un seul est gardé par semaine, le bilan du dimanche reste la référence. « Bilans précédents » les range par semaine. La conversation affiche les échanges du jour (ou les 5 derniers) ; les autres sont dans « Conversations précédentes », en lecture seule.

### F7 – Étiquettes de période (lot 5a)

Signaler une période particulière pour qu'elle ne fausse pas mes normes et ne déclenche pas d'alertes inutiles.

- **Types** : Malade, Blessure, Voyage, Vacances, Autre.
- **Dates** : une date de début (aujourd'hui par défaut, jusqu'à 14 jours en arrière) et une date de fin, vide tant que la période est en cours. Deux périodes ne se chevauchent jamais. Le bouton « Terminer la période » fixe la fin à aujourd'hui ; les dates restent modifiables, et une période peut être supprimée (avec confirmation), depuis Réglages > Mes données > Mes périodes.
- **Pendant une période et sur ses jours** (règles détaillées en section 5) :
  - les jours sont exclus des normes (plages de HRV, FC au repos, sommeil), de la calibration, des liens observés et des suggestions de sports ;
  - les alertes sont en pause : rien n'est envoyé ni enregistré ; elles reprennent le lendemain de la fin ;
  - le score de récupération reste calculé et affiché, mais en gris, sans jugement de couleur ni recommandation chiffrée : la recommandation du jour est remplacée par une phrase propre au type (Malade : repos ; Blessure : pas de séance qui sollicite la zone blessée ; Voyage : régularité du sommeil ; Vacances : profite), jamais de vocabulaire médical ;
  - la charge d'entraînement continue d'être calculée (les séances réelles comptent), mais sans alerte.
- **Rappel** : si une période est ouverte depuis 14 jours, une notification (hors plage silencieuse) demande si elle est terminée.
- **Coach** : le résumé fourni au modèle signale la période en cours et le nombre de jours exclus de la semaine ; le bilan de la semaine la mentionne dans « ce qui coince » ou à part, sans la compter comme un échec.
- **Données** : les périodes sont incluses dans l'export CSV et dans l'effacement des données.

### F8 – Journal du matin (lot 5a)

Noter en 15 secondes ce que j'ai fait la veille, pour comprendre plus tard ce qui aide ou gêne ma nuit. Il remplace l'écran de saisie du matin.

- **Comportements de la veille** : liste par défaut : magnésium le soir, alcool, caféine après 14 h, écran au lit, repas tardif, sieste, sauna, méditation. Liste modifiable : ajouter (40 caractères au plus), renommer, masquer. Pas de suppression : un comportement masqué garde son historique.
- **Date** : un comportement coché le matin est enregistré pour la veille (le jour où il a eu lieu).
- **« Non » et « inconnu »** : un jour dont le journal est enregistré et où un comportement n'est pas coché compte comme « non » ; un jour sans journal enregistré compte comme « inconnu » et est exclu des analyses. Rien coché = rien de particulier.
- **Champs existants** : poids, ressenti (énergie, courbatures, humeur) et note libre rejoignent cet écran ; les saisies du matin déjà enregistrées sont conservées.
- **Corrections** : le journal des 7 derniers jours reste modifiable.
- **Rappel** : le récap du matin rappelle le journal s'il n'est pas rempli, dans la notification existante (pas de notification supplémentaire).
- **Liens observés** (F4) : chaque comportement affiché devient une paire testée (règles en section 5).
- **Coach** : le résumé fourni au modèle liste les comportements des 7 derniers jours sous forme de faits (« Alcool : 2 soirs sur 7 »).
- **Données** : la liste des comportements et le journal sont inclus dans l'export CSV et dans l'effacement des données.

### F9 – Insights (lot 5c, fin de la pause)

Rendre visibles les analyses du moteur statistique (lot 5b) qui ont assez de données, sans jamais présenter un résultat comme une preuve ni comme un diagnostic. *Validé le 2 décembre 2026 (PR #26) ; les seuils chiffrés marqués « à fixer » le seront après la relecture des résultats réels. Terminé (PR #32 à #35).*

**Préalables** (avant tout développement) :

- Fin de la pause d'usage (au plus tôt le 7 décembre 2026).
- Relecture avec Claude des cartes « Analyses en préparation » et « Liens observés : avant et après les corrections » de Contrôle des données, sur les vraies données.
- Maquettes des nouveaux écrans sur le canevas de design, puis section « Écrans du lot 5c » dans DESIGN.md.

**Affichage des analyses**

- Onglet Tendances, au-dessus des liens observés : une section « Ce que tes données montrent », une carte par analyse **calculée** dont la certitude est au moins « moyenne ». Les analyses en attente tiennent sur une seule ligne en bas de la section (« En préparation : alcool et caféine, 18 jours sur 30 »).
- Chaque carte suit la charte des textes (constat, pourquoi, action) :
  - forme et fatigue (L1) : « La fatigue d'une grosse séance met environ *N jours* à s'effacer chez toi. » → « Espace tes séances dures d'au moins N jours. » ;
  - calories de maintien (L12) : « Tu maintiens ton poids autour de *2 400 kcal* (entre 2 250 et 2 550). » → comparaison avec la cible des Réglages, sans la modifier ;
  - validation du score (L16) : « Ton score suit *bien / peu* ton énergie du matin. » Si le score ne prédit ni l'énergie ni la force après 60 jours, une note invite à revoir sa composition : décision prise avec l'utilisateur, jamais automatique (note reportée à une étape suivante, décision du 7 décembre 2026 ; « bien » à partir d'une corrélation de 0,3) ;
  - alcool et caféine (L4, L5) : « À conditions égales, les soirs avec alcool, ta HRV est *5 ms plus basse* (entre 2 et 8). » ;
  - repas tardif (L10) et séance intense tardive (L3) : même tournure.
- Bouton « Pourquoi ? » (coach) sur chaque carte : il s'appuie sur la rubrique « Ce que dit la recherche » de la fiche, sans inventer de mécanisme (docs/PREUVES.md, §1).

**Certitude en mots** (une seule formulation par niveau, dans `src/domain/texts/`) :

- faible : « C'est une piste, encore incertaine. » (carte non affichée, sauf dans l'historique) ;
- moyenne : « C'est probable. » ;
- forte : « C'est net sur tes données. »
- Résultat « inattendu » (sens contraire à une preuve forte, après deux fois plus de jours) : mention « Contraire à ce que dit la recherche : à confirmer. »
- Rappel permanent en bas de la section : « Un lien observé n'est pas une preuve de cause. »
- **Certitude de « Forme et fatigue »** (relecture du 7 décembre 2026) : sur les vraies données, la fourchette de la durée de fatigue couvrait toutes les durées testées (1 à 10 jours) et l'estimation tombait au bord (1 jour), avec pourtant une certitude « moyenne ». Règle ajoutée : la certitude est au plus « faible » si la fourchette dépasse 4 jours de large (`analyses.fitnessMaxRangeDays`) ou si l'estimation tombe au bord des durées testées. Les lignes déjà enregistrées de ce lien dans l'historique des découvertes sont effacées une fois et recalculées.

**Historique des découvertes**

- Écran « Découvertes », ouvert depuis Tendances : une ligne par lien avec son parcours (observé → probable → confirmé, ou disparu) et les dates de chaque changement, tirés de la table `discovery` (lot 5b). Lecture seule.

**Ajustement des seuils d'alerte d'après les avis**

- Par type d'alerte, avec au moins **5 avis** sur les 60 derniers jours : si au moins **40 %** et au moins **3** sont « Fausse alerte », l'app **propose** d'assouplir le seuil d'un cran (par exemple HRV : 1 écart-type → 1,25, réglage propre à l'alerte sans toucher à la norme du score ; FC au repos : +5 → +6 bpm ; sommeil court : 6 h → 5 h 45 ; coucher irrégulier : 90 → 105 min ; protéines : 3 → 4 jours sur 7). Si la majorité est « Utile », rien ne change. Au plus **2 crans** au-dessus du seuil d'origine ; l'alerte « fatigue ou stress » (FC au repos et HRV ensemble) n'est jamais assouplie. *Valeurs du 7 décembre 2026 (`alertTuning` dans settings.ts), confirmées le 8 décembre 2026 sur la carte « Avis sur les alertes (60 jours) » : 3 avis en tout (2 « Coucher irrégulier », 1 « Protéines basses »), tous « Utile », aucune « Fausse alerte » ; trop peu d'avis pour justifier un changement.*
- Crans (`alertTuning.steps`) : HRV +0,25 écart-type (réglage `alerts.hrvLowSd`), FC au repos +1 bpm, sommeil court −15 min, coucher irrégulier +15 min, protéines +1 jour. Seules ces 5 alertes peuvent être assouplies ; les autres (surcharge, charge élevée, sous-charge, poids, force) jamais. Les combinaisons « surcharge » et « fatigue ou stress » gardent toujours les seuils d'origine.
- Après une décision, seuls les avis sur les alertes suivantes comptent pour la proposition suivante.
- Proposition affichée dans Réglages > Notifications (« Ajuster l'alerte HRV basse ? »), avec le nombre d'avis qui la motivent ; jamais appliquée sans validation ; au plus un ajustement par type d'alerte tous les 30 jours ; ancien seuil rétablissable. « Garder tel quel » et « Rétablir l'ancien seuil » repoussent aussi la proposition suivante de 30 jours (décision du 8 décembre 2026).
- Test (décision du 8 décembre 2026) : dans l'APK de développement seulement, Contrôle des données propose « Tester l'ajustement d'une alerte », qui force la proposition d'une alerte dans Réglages > Notifications avec les vrais comptages, sans donnée inventée.
- Chaque ajustement accepté est noté (date, ancien et nouveau seuil) et exporté.

**Coach** : le résumé fourni au modèle reçoit les découvertes probables et confirmées sous forme de faits chiffrés écrits par l'app ; le coach ne calcule rien.

**Données et permissions** : aucune nouvelle permission, aucune dépendance. Les ajustements de seuils sont inclus dans l'export CSV et l'effacement.

*Condition de passage : les cartes affichées sont cohérentes avec Contrôle des données ; aucune n'est formulée comme une preuve ou un diagnostic ; une proposition d'ajustement a été testée (acceptée ou refusée).*

### F10 – Collecte complémentaire (lot 5d)

Collecter ce qui manque aux analyses du lot 6 et à la charge. La collecte est permise pendant la pause. *Validé le 2 décembre 2026 (PR #26) ; terminé (PR #27 à #30).*

**1. Temps d'écran du soir** (pour L9 : écran → heure du coucher → sommeil)

- **Journal du matin** : nouvelle question « Écran après 21 h hier soir », quatre pastilles : « Rien », « Moins d'1 h », « 1 à 2 h », « Plus de 2 h » (enregistrées en minutes : 0, 30, 90, 150). Corrigeable comme le reste du journal (7 derniers jours).
- **Lecture automatique** (décision du 1er décembre 2026) : le journal arrive **pré-rempli** avec la mention « d'après ton téléphone », comme le repas tardif d'après Suivi macro ; la saisie à la main prime toujours.
  - Source : les périodes d'écran allumé entre 21 h et le début du sommeil principal (événements « écran allumé / éteint » d'Android), additionnées en minutes. Seul ce total par soir est enregistré, jamais le détail par app ; rien ne quitte le téléphone.
  - **Nouvelle permission** : « Accès aux données d'utilisation » (`android.permission.PACKAGE_USAGE_STATS`), accordée à la main par l'utilisateur dans les réglages Android, depuis l'écran Sources (bouton « Autoriser »). Sans elle, la question reste à remplir à la main.
  - **Code natif** : petit module Android maison (comme `modules/zepp-launcher/`), donc un nouvel APK de développement. À valider avant l'ajout (CLAUDE.md : toute nouvelle permission est listée dans le plan et validée).
  - Vérifier à chaque build de production que la permission Internet reste absente.
- Le comportement « Écran au lit » du journal reste inchangé.

**2. Note d'effort de chaque séance** (L2, méthode de Foster)

- Pour chaque **séance** (au moins 45 min, ou musculation), une notification « Note ta séance » environ 30 minutes après sa fin (`evidence.sessionRpeDelayMin`). La séance arrive dans Health Connect avec 15 à 30 minutes de retard : si elle est découverte plus tard, la notification part à la synchro qui la découvre, jusqu'à 6 heures après la fin ; jamais pendant les heures de silence (reportée à leur fin).
- **Musculation** (décision du 2 décembre 2026) : pas de notification à part. Le rappel de saisie des séries (lot 3) suffit ; l'écran « Ta séance » affiche la carte « Effort de la séance » et la note s'enregistre avec les séries.
- Écran « Note ta séance » : type, durée et heure de la séance, échelle de 0 à 10 (« Repos » à « Maximal », libellés de l'échelle de Foster), bouton Enregistrer. Les séances non notées des 7 derniers jours peuvent l'être depuis l'onglet Sport.
- Charge perçue de la séance = note × durée en minutes. Nouvelle table (migration additive), incluse dans l'export et l'effacement.

**3. Annulation des notifications par identifiant**

- Chaque notification a un identifiant propre à son type (récap du matin, alerte, rappel, note de séance). La reprogrammation du récap du matin n'annule plus que les récaps (aujourd'hui, elle annule toutes les notifications programmées, ce qui effacerait les notes de séance).

**4. Charge combinant fréquence cardiaque et note d'effort** (L2)

- Vérification d'abord, sur mes données : corrélation entre charge cardiaque (TRIMP) et charge perçue sur les séances d'endurance qui ont les deux (au moins 10 séances), affichée dans Contrôle des données.
- Règle de combinaison (activée seulement si cette corrélation est d'au moins 0,5 ; seuils réglables) :
  - facteur personnel = médiane de (TRIMP ÷ charge perçue) sur ces séances d'endurance, pour mettre les deux charges à la même échelle ;
  - musculation et escalade : la charge perçue × facteur prime (la charge cardiaque sous-estime ces séances) ;
  - endurance : la charge cardiaque reste la référence ; si la fréquence cardiaque manque, charge perçue × facteur, avant l'estimation du lot 5b ;
  - sans note d'effort : règles actuelles (lot 5b).
- Seuils d'alerte de charge inchangés ; la comparaison « avant / après » de la charge de la semaine est affichée 2 semaines dans Contrôle des données.

**Données et permissions** : une nouvelle permission (accès aux données d'utilisation, point 1), aucune dépendance réseau ; nouvelles tables incluses dans l'export et l'effacement.

*Condition de passage : une semaine de notes d'effort saisies ; le temps d'écran pré-rempli correspond à l'usage réel ; aucune notification du matin perdue ; la carte de vérification de la charge combinée est cohérente.*

### F11 – Expériences (lot 5e)

Vérifier sur moi, en tirant les jours au sort, si un comportement change vraiment ma nuit, et proposer chaque matin une cible d'effort adaptée à ma récupération. Aucun résultat n'est présenté comme une preuve ni comme un diagnostic. *Validé le 9 décembre 2026 (alcool et séance intense tardive inclus).*

**Préalables** (avant tout développement) :

- Fiche L17 « Ratio de charge et cible d'effort » ajoutée à docs/PREUVES.md, avec un niveau de preuve écrit honnêtement (la « zone idéale » du ratio aigu / chronique est contestée).
- Maquettes des nouveaux écrans sur le canevas de design, puis section « Écrans du lot 5e » dans DESIGN.md.

**1. Expériences proposées** (liste fermée : comportements qui ont une fiche dans docs/PREUVES.md et que je contrôle)

| Expérience | Jour « avec » | Jour « sans » | Mesure principale | Fiche |
| --- | --- | --- | --- | --- |
| Heure limite de la caféine | un café entre H et H + 2 h (H = 14 h au départ) | aucune caféine après H | durée du sommeil | L5 |
| Alcool | 1 à 2 verres le soir, si je le souhaite ce jour-là | aucun alcool | VFC de la nuit | L4 |
| Dernier repas | dernier repas moins de 3 h avant le coucher | dernier repas au moins 3 h avant | FC de nuit | L10 |
| Écran du soir | écran comme d'habitude après 21 h | aucun écran après 21 h | heure du coucher | L9 |
| Séance intense tardive | séance intense finie moins d'1 h avant le coucher | séance intense finie au moins 3 h avant le coucher | durée du sommeil | L3 |

- **Une seule mesure principale**, fixée avant le début : c'est la seule qui reçoit un verdict. La VFC et la durée du sommeil sont affichées en plus, sans verdict, pour ne pas trouver un effet par hasard en regardant trop de chiffres.
- **Alcool** : la consigne « avec » n'est jamais une incitation. Le texte dit « verre permis ce soir (1 à 2 au plus) » et un jour « avec » sans alcool compte comme consigne non suivie. Jamais plus de 2 verres demandés ni permis par l'expérience.
- **Séance intense tardive** : la consigne ne porte que sur l'heure de la séance, jamais sur le fait de s'entraîner. Les jours sans séance intense (FC moyenne d'au moins 70 % de la FC max, définition du lot 5b) ne comptent pas ; l'expérience dure donc plus longtemps (voir la durée).
- **Heure limite personnelle** (L5) : l'expérience caféine teste une heure à la fois (12 h, 14 h ou 16 h). Pas d'effet notable à 14 h : l'app propose ensuite 16 h ; un effet : 12 h. L'heure limite retenue est la plus tardive testée sans effet notable, donnée aussi en heures avant mon coucher moyen.
- **Exclus** : tout ce qui n'a pas de fiche (magnésium, sauna, méditation : docs/PREUVES.md, §6).

**2. Déroulement**

- **Une expérience à la fois.** Écran de présentation : consigne, mesure principale, durée, ce que dit la recherche (fiche). Début le lendemain.
- **Durée** : 20 jours prévus (10 « avec », 10 « sans »). S'il manque des jours valables à la fin, une seule prolongation de 10 jours au plus (blocs de 4, 4 et 2 jours ; le dernier : 1 « avec », 1 « sans »). Séance intense tardive : l'expérience continue jusqu'à 6 jours valables de chaque côté, 42 jours au plus ; un jour sans séance intense consomme quand même sa consigne (décision du 9 décembre 2026).
- **Tirage au sort par blocs de 4 jours** : dans chaque bloc, 2 jours « avec » et 2 « sans », dans un ordre tiré au hasard, pour rester équilibré même si l'expérience s'arrête tôt. La graine du tirage (point de départ du hasard) est enregistrée : le tirage peut être refait à l'identique.
- **Consigne connue au jour le jour** : seule la consigne du jour est affichée, jamais le plan complet.
- **Rappels** :
  - la consigne du jour figure dans le récap du matin (notification existante) et sur une carte de l'accueil ;
  - une notification « Expérience » par jour, avant le moment qui compte : 30 min avant H (caféine), 17 h (séance), 19 h 30 (repas, alcool), 20 h 30 (écran). Désactivable dans Réglages > Notifications, jamais pendant les heures de silence (un rappel qui y tomberait n'est pas envoyé), avec son propre identifiant (F10, point 3). Alcool : rappel les jours « sans » seulement, pour ne jamais pousser à boire ; séance intense tardive : rappel au conditionnel (« Si tu fais une séance intense aujourd'hui : … ») *(décisions du 9 décembre 2026, étape 2)* ;
- **Ce que je saisis** : une seule question dans le journal du matin, « Consigne d'hier suivie ? » (oui / non), pré-remplie quand l'app peut le savoir (repas d'après Suivi macro, écran d'après le temps d'écran, alcool et caféine d'après les comportements cochés, séance d'après Health Connect et l'heure du coucher). La saisie prime toujours. Sans journal enregistré, le jour est « inconnu » et ne sert pas.
- **Consigne non suivie** : le jour est retiré du calcul ; le nombre de jours retirés est affiché ; au-delà d'un quart des jours, le résultat est marqué « fragile ».
- **Pause (étiquettes de période, F7)** : les jours étiquetés sont exclus, comme partout. Pendant une période, l'expérience est en pause (pas de consigne, pas de rappel) ; les jours tirés non utilisés sont reportés après la période. Après 14 jours de pause, l'app propose d'arrêter.
- **Fin** : le résultat est figé quand toutes les nuits sont là et que la consigne du dernier jour a sa réponse (ou après un jour entier pour la donner). L'accueil affiche « Ton expérience est terminée : voir le résultat » pendant 3 jours, sans notification en plus. Une prolongation reprend le lendemain : les jours entre la fin et la prolongation ne reçoivent pas de consigne.
- **Arrêt** : bouton « Arrêter l'expérience » (avec confirmation). Les jours déjà notés sont gardés, statut « arrêtée » ; aucun résultat si le minimum n'est pas atteint.
- **Pas de coup d'œil** : pendant l'expérience, seuls les comptages sont affichés (« 7 jours avec, 6 sans »), jamais l'effet.
- Les jours d'expérience restent des jours normaux pour les normes, les alertes et les liens observés.

**3. Calcul du résultat**

- **Valeur d'un jour** : écart de la nuit (ou de l'heure du coucher) à la moyenne des 30 nuits précédentes, comme les liens observés du lot 5b.
- **Effet** = moyenne des jours « avec » − moyenne des jours « sans » ; fourchette à 95 % par bootstrap.
- **Test de permutation** : les étiquettes « avec / sans » sont redistribuées au hasard entre les jours, séparément parmi les jours de semaine et les jours du week-end (L6), pour mesurer à quelle fréquence le hasard seul donne un écart aussi grand (valeur p). Graine fixe propre à l'expérience.
- **Minimum** : 6 jours valables « avec » et 6 « sans », sinon « Pas assez de jours » et proposition de prolongation.
- **Taille d'effet qui compte** (réglable) : 15 min de sommeil, 1 bpm de FC de nuit, 10 min d'heure de coucher, plus petit changement qui compte pour la VFC (M2).
- **Certitude en mots** (mêmes formulations qu'en F9, dans `src/domain/texts/`) :
  - forte : valeur p sous 0,05, effet au moins égal à la taille qui compte et fourchette entièrement du même côté de zéro → « C'est net sur tes données. » ;
  - moyenne : valeur p sous 0,20 et effet au moins égal à la taille qui compte → « C'est probable. » ;
  - pas d'effet notable : fourchette entière à moins de la taille qui compte de part et d'autre de zéro → « Pas d'effet notable chez toi sur cette période. » (résultat à part entière) ;
  - faible : autres cas → « Pas de conclusion sur cette période. » (ligne dans l'historique seulement) ;
  - sens contraire à une preuve forte (docs/PREUVES.md, §5) → mention « Contraire à ce que dit la recherche : à confirmer. »
- **Affichage** : carte de résultat selon la charte des textes (constat : « Les jours avec café entre 14 h et 16 h, tu as dormi *25 min de moins* (entre 10 et 40). » ; pourquoi ; action), nombre de jours utilisés et retirés, rappel permanent « Un résultat d'expérience vaut pour toi, sur cette période : ce n'est pas une preuve. », bouton « Pourquoi ? » (coach, appuyé sur la fiche).
- Le résultat est figé à la fin de l'expérience. Il n'alimente pas les analyses du moteur statistique (lot 5b).
- Seuils dans `settings.ts` (`experiments`).

**4. Cible d'effort du jour**

- **Ce que c'est** : une fourchette de charge d'entraînement pour aujourd'hui, sur l'accueil et dans le récap du matin, mise à jour avec les séances du jour (« déjà fait : 35 sur 60 à 90 »), avec un équivalent en mots (« environ 40 à 60 min d'effort modéré »).
- **D'où elle vient** (calculs déjà faits par l'app) :
  1. base : ma charge chronique par jour (moyenne exponentielle sur 28 jours, lot 5b ; charge combinée du lot 5d si elle est active) ;
  2. selon le score de récupération du jour : 67 ou plus → base × 1,0 à 1,5 ; 34 à 66 → base × 0,6 à 1,0 ; 33 ou moins → base × 0,5 au plus (mêmes seuils que la couleur de l'anneau depuis le 21 décembre 2026 ; avant : 70 et 40) ;
  3. plafond : la charge qui ferait dépasser 1,3 au ratio aigu / chronique (limite haute de la zone équilibrée).
- **Pas de cible** (raison affichée) : charge non fiable, calibration en cours, jour étiqueté (la phrase de F7 reste), pas de score de récupération ce matin (nuit pas encore synchronisée).
- *Conseil unique (21 décembre 2026, refonte des écrans)* : la recommandation du jour tient compte de la nuit **et** de cette cible. Semaine chargée : elle s'adoucit (modérée, légère, repos) selon la place qui reste sous le plafond, sans séance lourde quand la semaine est déjà au-dessus de 1,3. Effort du jour déjà fait : elle invite à s'arrêter. Elle ne devient jamais plus dure ; l'anneau garde la couleur de la nuit. Même texte dans le récap du matin (sans la ligne « Cible d'effort » quand le conseil est le repos).
- *Échelle de l'effort déjà fait (23 décembre 2026)* : sous le bas de la cible, le conseil dit « il est temps de bouger » (moins de la moitié) ou « tu y es presque » (de la moitié au bas), et l'accueil les minutes qui restent ; dans la cible, « tu as bien bougé » ; au-dessus, récupération. Jamais d'encouragement un matin de corps fatigué, une semaine chargée ou pendant une période.
- *Décisions de l'étape 3 (10 décembre 2026)* : la base est la charge chronique d'**hier** (la fourchette ne bouge pas dans la journée, seul « déjà fait » avance) ; tranche basse du score : fourchette de 0 à base × 0,5 ; si le plafond passe sous le bas de la fourchette, la fourchette devient 0 à plafond (« repos ou effort très léger » quand le plafond est à 0) ; effort modéré = fréquence cardiaque à 60 % de la réserve ; ligne du récap du matin seulement quand il y a une cible. Détails d'affichage dans DESIGN.md.
- Coefficients dans `settings.ts`. Aucune nouvelle alerte.

**Coach** : le résumé fourni au modèle reçoit l'expérience en cours (nom, jour, comptages), les résultats terminés et la cible du jour, sous forme de faits chiffrés écrits par l'app ; le coach ne calcule rien. Consignes vérifiées avec les deux modèles. *Décisions de l'étape 4 (11 décembre 2026)* : jamais l'effet d'une expérience en cours dans le résumé ; résultats terminés repris seulement s'ils concluent (net, probable, pas d'effet notable), au plus 3, les plus récents d'abord ; bilan de la semaine : rubrique Expériences reçue, jamais classée en « ce qui a marché » ni « ce qui coince », pas de cible d'effort (elle change chaque jour) ; « Pourquoi ? » sur le résultat (4 certitudes ; masqué pour « pas assez de jours », « arrêtée » et sans coach), rappel « vaut pour toi, sur cette période, pas une preuve » ; pas de « Pourquoi ? » sur la carte Cible d'effort (questions libres, relance « D'où vient ma cible d'effort ? ») ; sans cible, l'app répond elle-même avec la raison ; contrôle des réponses : phrase retirée si un résultat est dit « prouvé » ou « démontré », ou si elle parle de blessure (sauf période « Blessure »).

**Données et permissions** : aucune nouvelle permission, aucune dépendance (tirage avec graine, test de permutation et bootstrap existent dans `src/domain/stats/`). Nouvelles tables (migration additive) : `experiment` (type, paramètre, dates, graine, statut, résultat figé) et `experiment_day` (date, consigne, consigne suivie, origine de la réponse, exclusion), incluses dans l'export CSV et l'effacement. La cible d'effort est recalculée, pas enregistrée.

**Écrans** (maquettes puis DESIGN.md avant le code) : accueil (cartes « Expérience du jour » et « Cible d'effort ») ; Tendances (entrée « Mes expériences », à côté de Découvertes) ; nouveaux écrans `experiences.tsx` (choisir, liste) et `experience.tsx` (suivi ou résultat) ; journal du matin (« Consigne d'hier suivie ? ») ; Réglages > Notifications (rappel d'expérience) ; Contrôle des données (plan tiré, valeur p, jours retirés ; dans l'APK de développement seulement, « Calculer maintenant » sur les vrais jours, sans donnée inventée).

**Découpage** (une PR par étape) :

0. Documents : F11, fiche L17, maquettes, DESIGN.md.
1. Moteur et données des expériences : tirage, pause, calcul, certitude, tables, export et effacement ; tests Jest, sans écran.
2. Écrans des expériences, question du journal, rappels, carte « Expériences » de Contrôle des données.
3. Cible d'effort du jour : calcul et tests, accueil, récap du matin, carte de Contrôle des données.
4. Coach. *(Cartes de Contrôle des données déplacées aux étapes 2 et 3 le 9 décembre 2026 : sans écran pour lancer une expérience, une carte à l'étape 1 resterait vide.)*

*Condition de passage : une expérience menée jusqu'au bout, avec un résultat cohérent avec Contrôle des données (compter 3 à 4 semaines) ; cible d'effort affichée 2 semaines et jugée cohérente avec le ressenti ; aucun texte formulé comme une preuve ou un diagnostic.*

### F12 – Nutrition, nuit, corps et lumière (lot 6)

Mieux préparer mes nuits, mieux répartir mes protéines, suivre ma composition corporelle en tendance et situer mes nuits dans la saison. Aucun résultat n'est présenté comme une preuve ni comme un diagnostic. *Cadré le 11 décembre 2026 (étape 0, documents seulement) ; le développement commence une fois la condition de passage du lot 5e remplie.*

**Préalables** (avant tout développement) :

- Condition de passage du lot 5e remplie (une expérience menée jusqu'au bout, cible d'effort jugée cohérente pendant 2 semaines).
- Fiches L18 (répartition des protéines), L19 (besoin de sommeil et rattrapage de la dette) et M4 (tour de taille) ajoutées à docs/PREUVES.md, compléments de M3 (tri des pesées) et de L13 (calcul du soleil), avec des niveaux de preuve écrits honnêtement.
- Maquettes des nouveaux écrans sur le canevas de design, puis section « Écrans du lot 6 » dans DESIGN.md.

**1. Répartition des protéines** (fiches L11 et L18)

- **Repas** : les repas Suivi macro écrits à moins de 45 minutes d'écart forment un seul repas (`nutrition.mealGapMinutes`). Seuls les repas de Suivi macro comptent (règle du lot 5b). *Regroupement fait en avance (correction du 16 décembre 2026) pour le nombre de repas affiché : Suivi macro écrit un enregistrement par aliment ; reste à l'étape 2 les repas protéinés.*
- **Repas protéiné** : au moins 0,4 g de protéines par kg de poids (poids moyen sur 7 jours, déjà utilisé pour la cible de protéines).
- **Affichage** : nombre de repas protéinés hier et en moyenne sur 7 jours, comparé à un repère de 3 repas protéinés par jour ; protéines de chaque repas d'hier. Action : « Ajoute environ N g de protéines à ton <repas le plus pauvre> » (N = ce qui manque à ce repas pour atteindre 0,4 g/kg, arrondi à 5 g).
- **Un repère, pas un verdict** : la preuve est faible pour un effet sur la masse musculaire à long terme (L18). Pas d'alerte, pas de couleur d'état, aucun effet sur le score ni sur l'alerte protéines existante (qui reste fondée sur le total du jour, L11).
- **Pas calculable** : jour sans repas Suivi macro, ou sans poids des 7 derniers jours (« Indique ton poids pour calculer tes repas protéinés. »).

**2. Préparation de la nuit** (fiches L6, L7, L8 et L19)

- **Besoin de sommeil** : nouvelle cible dans Réglages > Mes cibles, « Sommeil visé », 7 h 30 par défaut (réglable de 6 h à 10 h). Le score de récupération garde son propre réglage (`recovery.sleepTargetMinutes`) et ne change pas.
- **Dette de sommeil** : sur les 7 dernières nuits, somme de (besoin − durée dormie) ; une nuit plus longue que le besoin rembourse d'autant ; la dette ne descend jamais sous 0. Les nuits sans données ne comptent pas ; avec moins de 5 nuits mesurées sur 7, la dette est « non calculable ». Les nuits des jours étiquetés comptent (la dette est réelle), mais sans jugement de couleur.
- **Heure de réveil prévue** : médiane des heures de réveil des 14 dernières nuits du même type (jour travaillé : du lundi au vendredi ; jour libre : samedi et dimanche, comme pour L6), hors jours étiquetés ; au moins 5 nuits de ce type, sinon pas d'heure conseillée.
- **Heure de coucher conseillée** pour ce soir = heure de réveil prévue demain − besoin − 15 minutes pour s'endormir − part de rattrapage de la dette (un quart de la dette, au plus 30 minutes par soir, L19). Elle n'est jamais plus d'une heure avant mon heure de coucher habituelle (médiane des 14 dernières nuits du même type), pour garder un coucher régulier (L7) ; elle est arrondie à 5 minutes.
- **Affichage** : carte « Ta nuit » de l'accueil (dette, heure conseillée et sa raison en mots) et une ligne du récap du matin. Dette affichée en heures et minutes, jamais en pourcentage.
- **Lever choisi** (23 décembre 2026) : un semainier (Réglages > Mes cibles) et une exception pour le lendemain (« Ta nuit ») remplacent l'heure de réveil prévue ; « Auto » garde le calcul d'après les habitudes. Le coucher conseillé reste à une heure au plus du coucher habituel, plus tôt comme plus tard ; sans coucher habituel connu, il est calculé sans cette limite. Le rappel du coucher dit l'heure de lever et ouvre « Ta nuit ». Table `wake_time`, incluse dans l'export, la restauration et l'effacement. Aucune nouvelle notification ni permission ; l'alarme du téléphone n'est pas réglée.
- **Rappel du coucher** (notification, nouvel identifiant propre, F10 point 3) : 30 minutes avant l'heure conseillée, désactivable dans Réglages > Notifications (actif par défaut). C'est la seule notification permise pendant les heures de silence (décision du 11 décembre 2026 : avec les heures de silence par défaut, 22 h à 7 h, elle ne partirait sinon presque jamais ; je l'active moi-même et elle précède le coucher). Pas de rappel pendant une période ni sans heure conseillée.
- **Aucune nouvelle alerte.** L'alerte « sommeil court » et l'alerte « coucher irrégulier » restent inchangées.

**2 bis. Cible d'effort atteinte** (notification, demandée et placée dans ce lot le 18 décembre 2026)

- **Ce que c'est** : une notification « Cible d'effort du jour atteinte » quand la charge déjà faite aujourd'hui atteint le bas de la fourchette de la cible d'effort (F11, point 4). Une seule par jour au plus.
- **Quand elle ne part pas** : pendant les heures de silence (reportée à leur fin, si la cible est toujours atteinte le même jour), pendant une période (F7), les jours sans cible (raison de F11), ni quand le bas de la fourchette est à 0 (« repos ou effort très léger »).
- **Réglage** : désactivable dans Réglages > Notifications (active par défaut), avec son propre identifiant de notification (F10 point 3).
- **Retard** : vérifiée à chaque synchro (horaire en arrière-plan, ou à l'ouverture). La séance arrive dans Health Connect avec 15 à 30 minutes de retard : compter jusqu'à environ 1 h 30 après la fin de l'effort, moins si l'app est ouverte.
- Préalable : cible d'effort jugée cohérente avec le ressenti (condition de passage du lot 5e).
- Codée le 24 décembre 2026 (oubliée au lot 6), à ma demande.

**3. Temps d'écran du soir dans les liens** (fiche L9)

- Nouvelle analyse du moteur statistique (septième de la liste fermée, section 5) : minutes d'écran après 21 h (journal, pré-rempli par le téléphone depuis le lot 5d) → heure du coucher de la nuit qui suit, en minutes par heure d'écran ; valeur de départ +13 min par heure (écart-type 10). Analyse complémentaire à heure de coucher égale : écran → durée du sommeil (valeur de départ 0).
- Au moins 20 soirs avec une valeur d'écran, hors jours étiquetés ; mêmes règles qu'en F9 (fourchette, certitude en mots, historique des découvertes, « Pourquoi ? »).
- Carte dans « Ce que tes données montrent » : « Chaque heure d'écran après 21 h décale ton coucher de *N min* (entre A et B). » → « Pose ton téléphone plus tôt les soirs où tu veux te coucher tôt. »
- La case « Écran au lit » du journal reste dans le journal, mais n'est plus testée dans les liens observés (retirée de `correlations.evidenceBehaviors`) : tester les deux mesures du même comportement doublerait les faux liens.

**4. Composition corporelle** (fiches M3 et M4)

- **Masse grasse** : nouveau champ facultatif « Masse grasse (%) » dans le journal du matin, à côté du poids (3 à 60 %). Saisie à la main seulement, sans nouvelle permission (décision du 11 décembre 2026). Lire la masse grasse dans Health Connect demanderait une permission de plus ; à revoir seulement si une balance l'y écrit un jour, avec la même règle que le poids (saisie prioritaire, Zepp en secours).
- **Protocole de pesée** (M3) : rappelé sous le champ poids du journal (« Au réveil, à jeun, avant de boire et de t'entraîner. »). Une pesée Zepp (secours) n'entre dans la tendance que si elle est prise dans les 2 heures qui suivent le réveil et avant le premier repas ; les autres sont gardées en base mais écartées, et comptées dans Contrôle des données. La saisie du journal fait foi, comme aujourd'hui.
- **Tendance** : poids lissé sur 7 jours (inchangé) ; masse grasse lissée sur 14 jours, marquée « estimation » ; une variation de moins d'1 point n'est jamais présentée comme un changement. Au moins 4 saisies de masse grasse sur 14 jours, sinon « pas assez de mesures ».
- **Tour de taille** : saisi une fois par mois, en cm (40 à 200), depuis la carte Composition de l'onglet Sport, avec le protocole affiché : au niveau du nombril, debout, en fin d'expiration normale, le matin à jeun, ruban à plat sans serrer. Rappel : une ligne du récap du matin quand la dernière mesure date de plus de 30 jours (pas de notification en plus). Un changement de moins d'1 cm n'est jamais présenté comme un changement.
- **Règles de composition du lot 3** : inchangées. Une ligne s'ajoute seulement quand la masse grasse ou le tour de taille change au-delà de son seuil sur 4 semaines (par exemple « Ton tour de taille a baissé de *2 cm* en un mois. »), sans conclure à un gain de muscle ou de gras sur une seule mesure.
- Aucun lien observé sur la masse grasse ni le tour de taille (M3).

**5. Durée du jour et lever du soleil** (fiche L13)

- **Calcul local** : heures de lever et de coucher du soleil calculées dans l'app à partir de la date et des coordonnées d'une ville (formules du NOAA, d'après Meeus, précises à environ une minute sous 72° de latitude). Aucun réseau, aucune permission de localisation, aucune dépendance.
- **Ville** : choisie dans Réglages dans une courte liste (Paris par défaut), coordonnées arrondies au dixième de degré ; elle reste sur le téléphone. Le fuseau horaire et l'heure d'été sont ceux du téléphone. En voyage, l'étiquette « Voyage » exclut déjà les jours des analyses.
- **Affichage** : sur l'accueil, une ligne « Lever 8 h 42 · coucher 16 h 55 · 8 h 13 de jour (+2 min depuis hier) », sans conseil.
- **Analyse L13** (durée du jour → durée du sommeil) : calculée en silence, affichée dans « Ce que tes données montrent » seulement après au moins 120 jours de données couvrant au moins 3 heures d'écart de durée du jour ; valeur de départ 0 (écart-type 10 min par heure de jour).
- **Saison** : L13 demande de retirer la tendance de saison avant les autres liens ; c'est déjà le cas, puisque chaque nuit est comparée à la moyenne des 30 nuits précédentes (lot 5b). Aucune analyse existante ne change.
- Pas de conseil sur la lumière du matin : il demanderait une fiche absente du référentiel.

**Coach** : le résumé fourni au modèle reçoit la dette de sommeil, l'heure de coucher conseillée (et sa raison), les repas protéinés (hier et sur 7 jours), la tendance de la masse grasse et du tour de taille, la durée du jour et sa variation, sous forme de faits chiffrés écrits par l'app ; le coach ne calcule rien. La nouvelle analyse sur l'écran rejoint les découvertes (F9). Consignes vérifiées avec les deux modèles. *Décision du 18 décembre 2026 : la dette de sommeil et l'heure de coucher conseillée entrent dans le résumé du coach dès l'étape 1 (la question est déjà posée) ; la réponse « pas encore calculée » de l'app est alors retirée.*

**Données et permissions** : aucune nouvelle permission, aucune dépendance. Déjà disponibles : sommeil (heures de coucher et de réveil, durée), repas Suivi macro (heure, protéines), poids Zepp, poids saisi, cible de protéines, minutes d'écran du soir, périodes. Nouveaux : sommeil visé et ville (Réglages), masse grasse (journal), tour de taille (carte Composition de l'onglet Sport). Nouvelle table `body_measure` (date, type : masse grasse ou tour de taille, valeur, origine ; migration additive), incluse dans l'export CSV et l'effacement. La dette, l'heure conseillée, les repas protéinés et les heures du soleil sont recalculés, jamais enregistrés. Seuils dans `settings.ts` (`sleepPrep`, `bodyComp`, `daylight`, `nutrition.mealGapMinutes`, `evidence.protein`, `evidence.screen`, `evidence.daylength`).

**Écrans** (maquettes puis DESIGN.md avant le code) : accueil (carte « Ta nuit », ligne du soleil) ; récap du matin (ligne de la nuit, rappel du tour de taille) ; journal du matin (masse grasse, protocole de pesée) ; détail Nutrition (repas protéinés) ; onglet Sport (carte Composition refaite avec masse grasse et tour de taille, saisie du tour de taille ; cartes « écran → coucher » et « durée du jour → sommeil ») ; Réglages (sommeil visé, ville, rappel du coucher) ; Contrôle des données (repas regroupés, dette nuit par nuit et heure de réveil prévue, pesées gardées ou écartées, soleil calculé).

**Découpage** (une PR par étape) :

0. Documents : F12, fiches L18, L19, M4, compléments M3 et L13, maquettes, DESIGN.md.
1. Nuit : sommeil visé, dette, heure conseillée (calcul et tests), carte de l'accueil, ligne du récap, rappel du coucher, carte de Contrôle des données ; notification « cible d'effort atteinte » (point 2 bis).
2. Protéines : repas protéinés (calcul et tests ; le regroupement des repas existe déjà), détail Nutrition, carte de Contrôle des données.
3. Corps : masse grasse, tri des pesées Zepp, tour de taille et son rappel, table `body_measure`, export et effacement, carte Composition.
4. Lumière et liens : calcul du soleil (tests sur des heures publiées), ville, ligne de l'accueil ; analyses écran → coucher et durée du jour → sommeil.
5. Coach : consignes et garde-fous (masse grasse, tour de taille, écran, durée du jour), questions de relance, fiche de vérification [COACH_LOT_6_VERIFICATION.md](COACH_LOT_6_VERIFICATION.md) à passer sur le téléphone avec les deux modèles.

*Condition de passage : heure de coucher conseillée affichée 2 semaines et jugée réaliste ; dette cohérente avec Contrôle des données ; regroupement des repas conforme à Suivi macro sur une semaine ; 2 semaines de pesées selon le protocole et un tour de taille saisi ; lever du soleil à 2 minutes près d'une table de référence ; aucun texte formulé comme une preuve ou un diagnostic.*

### F13 – Apprendre de mes données (lot 6b)

Rendre l'app plus juste avec le temps à partir de mes propres données, par des méthodes simples et explicables : une seule personne donne environ 365 nuits par an, trop peu pour une IA entraînée (écartée, section 8). Aucun résultat n'est présenté comme une preuve ni comme un diagnostic ; rien n'est appliqué sans mon accord. *Ajouté le 16 décembre 2026, cadré le 22 décembre 2026 (étape 0).*

**Préalables** (avant tout développement) :

- Condition de passage du lot 6 : considérée comme remplie par l'utilisateur le 22 décembre 2026.
- Pour la partie 2 : au moins 90 jours de journal du matin avec l'énergie notée (hors périodes), soit pas avant mars 2027.
- Réorganisation de Tendances et de l'accueil : faite (refonte des écrans).
- Maquettes : canevas « Aube – Lot 6b, apprendre de mes données » ; règles dans DESIGN.md, « Écrans du lot 6b ».
- Valeurs de départ décidées le 22 décembre 2026, toutes dans `settings.ts` ; celles de la partie 3 (score) restent à confirmer avec les résultats réels, avant l'étape 3.

**1. Prochaine expérience proposée**

Transformer un soupçon en réponse : l'app propose de vérifier par une expérience (F11) le lien observé le plus prometteur.

- **Candidats** : les comportements qui ont une expérience dans la liste fermée de F11 (caféine, alcool, dernier repas, écran du soir, séance intense tardive), avec un lien observé (onglet Tendances) ou une analyse « à conditions égales » (F9) de certitude au moins « faible », et sans expérience terminée sur ce comportement depuis 6 mois. L'effet estimé doit être défavorable (nuit plus courte, VFC plus basse, fréquence cardiaque plus haute, coucher plus tard) et dépasser une fois son incertitude : un « faible » qui ne vient que de la valeur de départ de la recherche n'est pas un soupçon. Une expérience arrêtée en route compte comme « Pas maintenant ».
- **Choix** : la certitude la plus haute (un lien observé compte comme « moyenne ») ; à égalité, celui qui a le plus de jours, puis l'ordre de la liste F11. Une seule proposition à la fois, jamais pendant une expérience en cours ni pendant une période (F7).
- **Affichage** : une carte « Proposée pour toi » en haut de l'écran Expériences, avec la raison (« Le repas tardif semble gêner tes nuits. On le vérifie ? ») et deux boutons : « Lancer » (ouvre le lancement habituel de l'expérience) et « Pas maintenant ». Sur la carte du lien concerné (Tendances), une ligne « À vérifier par une expérience ».
- **Jamais automatique** : l'expérience ne démarre que par « Lancer ». « Pas maintenant » écarte ce candidat pendant 60 jours, et le suivant peut alors être proposé.
- **Sans candidat** : pas de carte ; l'écran Expériences reste comme aujourd'hui.

**2. Score de récupération ajusté à mon ressenti** (suite de la validation du score, L16)

Le score pèse aujourd'hui la VFC à 50 %, la FC au repos à 25 % et le sommeil à 25 % (`recovery.weights`). L'app cherche les poids qui suivent le mieux mon énergie du matin et me les propose.

- **Calcul** : sur les 90 derniers jours avec énergie notée (hors périodes), poids des trois sous-scores qui suivent le mieux l'énergie du matin, rapprochés des poids d'origine quand les données sont peu nombreuses (régression ridge, déjà dans `src/domain/stats/`). Chaque poids reste entre 15 % et 60 % (à fixer) et leur somme vaut 100 %.
- **Vérification** : la proposition n'est faite que si les nouveaux poids suivent mieux l'énergie sur des jours mis de côté (non utilisés pour le calcul), d'au moins 0,05 de corrélation (à fixer). Sinon : « Ton score suit déjà ton ressenti aussi bien que possible. »
- **Proposition** : dans Réglages, comme l'ajustement des seuils d'alerte (lot 5c) : anciens et nouveaux poids, gain en mots, boutons « Appliquer » et « Garder l'actuel ». Jamais appliqué sans validation ; poids d'origine rétablissables ; au plus une proposition tous les 30 jours (à fixer).
- **Effets** : le score passé n'est pas recalculé (l'historique garde le score affiché ce jour-là) ; la calibration, les normes et les alertes ne changent pas.
- **Garde-fou** : une mauvaise humeur passagère ne doit pas modifier le score : les poids ne bougent qu'avec 90 jours de données et la vérification sur jours mis de côté.

**3. Plusieurs habitudes analysées ensemble**

Aujourd'hui, les liens observés (onglet Tendances) comparent chaque comportement seul, et les analyses « à conditions égales » (F9) tiennent compte de l'heure du coucher, de la charge du jour et du week-end, mais pas des autres comportements. Si l'alcool et le repas tardif tombent souvent les mêmes soirs, l'app ne sait pas lequel gêne la nuit.

- **Calcul** : les analyses « à conditions égales » (alcool, caféine, repas tardif, séance intense tardive) ajoutent les autres comportements du journal à leurs conditions égales, quand chacun a au moins 5 jours « oui » et 5 « non » (`analyses.behaviorMinYes`). Les jours où l'un d'eux est inconnu sont laissés de côté ; s'il reste moins de 30 jours, ce comportement n'est pas ajouté.
- **Comportements liés** : deux comportements présents ensemble plus de 70 % du temps (jours où les deux sont « oui », divisés par les jours où au moins un des deux l'est) ne peuvent pas être séparés : la carte le dit (« L'alcool et le repas tardif vont presque toujours ensemble chez toi : impossible de savoir lequel compte. ») et propose l'expérience correspondante (partie 1).
- **Affichage** : pas de nouvel écran. Les cartes existantes indiquent quand l'effet a changé une fois les autres habitudes prises en compte (« En tenant compte aussi du repas tardif, l'effet de l'alcool est plus faible. »). Phrase affichée seulement si l'effet change d'au moins 25 %. Détail dans Contrôle des données (avant et après).
- **Certitude** : plus de facteurs, donc plus de jours nécessaires. Une analyse sans assez de jours garde son calcul actuel.

**4. Récupération par type de séance** (prolongement de « forme et fatigue », L1 ; ajouté le 16 décembre 2026)

« Forme et fatigue » donne une durée de fatigue globale ; cette partie la détaille par sport.

- **Calcul** : pour chaque type de séance avec au moins 6 séances sur les 180 derniers jours, écart de la VFC à sa norme les nuits J+1, J+2 et J+3 après la séance ; nombre de jours pour revenir dans la norme. Exclus : jours de période (F7), nuits où une autre séance s'intercale. Avec plusieurs séances par semaine, les nuits J+2 et J+3 sans autre séance sont rares : il faut au moins 4 nuits utilisables pour chaque jour comparé, sinon le sport reste « En préparation ». Si la VFC n'est pas revenue à J+3, la carte dit « plus de 3 jours ».
- **Affichage** : une carte dans « Ce que tes données montrent » (« Après une course, ta VFC revient dans ta norme en *2 jours* ; après la musculation, en *1 jour*. » → action « Laisse au moins 2 jours entre deux courses dures. »), certitude en mots ; types sans assez de séances dans la ligne « En préparation ».
- Le Programme (F14, lot 7) s'en servira pour placer les séances.

**Coach** : le résumé fourni au modèle reçoit l'expérience proposée et sa raison, l'état des poids du score (d'origine ou ajustés, date) et la récupération par type de séance, sous forme de faits écrits par l'app ; le modèle ne calcule rien.

**Données et permissions** : aucune nouvelle permission, aucune dépendance. Candidats écartés et leur date : nouvelle table `experiment_skip` (étape 1), incluse dans l'export, la restauration et l'effacement. Poids du score choisis et leur date : table dédiée à l'étape 3, de la même façon. (La table `app_setting`, prévue au départ, n'est pas exportée : les choix auraient été perdus en changeant de téléphone.)

**Découpage** (une PR par étape) :

0. Documents : F13, DESIGN.md. La réorganisation de Tendances et de l'accueil est faite avant, dans la refonte des écrans (section 7).
1. Prochaine expérience proposée (calcul et tests, carte de l'écran Expériences, ligne de Tendances).
2. Habitudes analysées ensemble (calcul et tests, Contrôle des données avant et après, textes des cartes).
3. Score ajusté à mon ressenti (calcul et tests, proposition dans Réglages, carte de Contrôle des données), dès que les 90 jours sont là.
4. Récupération par type de séance (calcul et tests, carte de Tendances, carte de Contrôle des données).
5. Coach.

*Condition de passage : une expérience lancée depuis une proposition ; récupération affichée pour au moins un type de séance ; Contrôle des données montre l'effet de chaque habitude avant et après la prise en compte des autres ; proposition de poids vérifiée sur les jours mis de côté (appliquée ou non).*

### F14 – Programme (lot 7)

Se fixer un objectif et une date, et recevoir un plan qui remonte le temps depuis cette date, suit ce que je fais vraiment et propose des ajustements. *Cadré le 26 décembre 2026 (étape 0). Il reprend le « plan de semaine » et la « semaine allégée » de l'ancien lot 7 ; le reste de l'ancien lot 7 devient le lot 8.*

**Principes**

- **Règles écrites, pas d'IA** : le plan, les verdicts et les ajustements viennent de `src/domain/`. Le coach peut seulement les expliquer.
- **Un seul programme actif** à la fois ; les anciens restent consultables.
- **Rien ne change sans mon accord** : le programme ne démarre qu'après le résumé, chaque ajustement se valide.
- **La cible d'effort du jour (F11) garde le dernier mot** : le programme dit quoi viser dans la semaine, la cible dit si c'est raisonnable aujourd'hui.
- **Des repères, pas une promesse** : Aube ne juge ni l'altitude, ni la technique, ni la météo, et n'écrit jamais « tu es prêt ».
- **Confidentialité** : l'objectif, la date et les réponses restent sur le téléphone. Aucun exemple réel dans le dépôt.

**1. Corriger la nature d'une activité** (utile sans programme)

- Depuis le détail d'une séance et l'écran « Note ta séance » : choix du type, et selon le cas montée (m) et poids du sac (kg).
- Priorité du type : **ma correction, puis Suunto, puis Zepp**. Le type d'origine est conservé ; « Revenir au type d'origine ». Rien n'est écrit dans Health Connect.
- Tous les calculs qui dépendent du type suivent (musculation, récupération par sport, suggestions, liens). La charge mesurée par la fréquence cardiaque ne change pas ; la règle « musculation = séance quelle que soit sa durée » s'applique au type corrigé.
- « Toujours classer ainsi » : proposé après deux corrections identiques (même type d'origine, même type choisi), jamais automatique, annulable (Réglages > Mes données). La règle vaut pour l'activité corrigée et les suivantes, jamais pour les anciennes.
- Deux types propres à Aube, absents de Health Connect : « Cross training » et « Tapis incliné ». Le cross training ne déclenche pas la saisie des séries et compte comme séance à partir de 45 minutes.
- Correction possible pendant 30 jours.

**2. Séances Suunto (course, marche, randonnée)**

- **Import d'un fichier FIT** exporté depuis l'app Suunto, choisi dans Aube (`expo-document-picker`, déjà présent). Aucun appel réseau, aucune permission. Plusieurs fichiers à la fois acceptés ; un fichier déjà importé est reconnu.
- **Gardé** : type, début, fin, distance, montée, fréquence cardiaque moyenne. **Jamais gardé** : le tracé GPS, ni le fichier.
- **Réunion** avec la séance du bracelet quand elles se chevauchent à plus de 50 % (section 3) : la montre donne le type, la distance, l'allure et la montée ; le bracelet garde la fréquence cardiaque et la charge. Sans mesure du bracelet, la fréquence cardiaque de la montre sert de secours. « Séparer les deux » est possible, et une séance importée peut être supprimée. Les 50 % se comptent sur le plus court des deux enregistrements ; une sortie coupée en plusieurs morceaux reste une seule séance.
- **Sports importés** : course, marche, randonnée et alpinisme (classé randonnée) ; un sport non précisé garde le type du bracelet ; les autres sont refusés avec un message.
- **Oubli d'import** : la séance compte grâce au bracelet, avec la mention « Montée manquante » ; import plus tard ou saisie à la main.
- **Connexion directe Suunto → Health Connect** : à retester (l'échec du lot 0 date d'un autre téléphone). Si elle fonctionne, elle remplace l'import ; elle demanderait deux permissions de lecture (distance, dénivelé), à valider avant.

**3. Questionnaire**

Une question par écran, préremplie quand Aube connaît déjà la réponse, modifiable ensuite, avec « Je ne sais pas » (valeur prudente). Une question n'existe que si sa réponse change le plan.

*Tronc commun* :

| Question | Réponses | Effet sur le plan |
| --- | --- | --- |
| Objectif | Sommet, course, force | Questions suivantes |
| Date | Jour précis, ou mois (Aube vise alors le 1er) | Rétroplanning |
| Heures par semaine | 2 à 12, prérempli avec la moyenne des 4 dernières semaines | Volume maximal |
| Jours disponibles, jour long | Lundi à dimanche | Placement des séances |
| Activités gardées | Liste | Comptées dans le volume, pas ajoutées |
| Semaines indisponibles | Dates | Contournées |
| Douleur ou blessure actuelle | Non ; oui, zone | Séances exclues, départ plus doux |
| Malaise ou douleur dans la poitrine à l'effort, problème cardiaque connu, ou effort déconseillé par un médecin | Non ; oui | Oui : pas de plan tant que je n'ai pas confirmé avoir l'accord d'un médecin. Seule la confirmation est enregistrée, pas la raison |

*Sommet* : nom, altitude, nombre de jours et montée du plus gros jour ; guide (oui, non, pas décidé) ; plus longue marche des 12 derniers mois (durée, montée) ; nuits ou marches au-dessus de 3 000 m (jamais, une fois, plusieurs) ; crampons et piolet déjà utilisés ; où monter en semaine (escaliers, tapis incliné, collines, rien) ; week-ends en relief d'ici là (aucun, 1-2, 3-5, plus) ; poids du sac le jour J.

*Course* : distance (10 km, semi, marathon, trail avec montée) ; but (finir, finir à l'aise, un temps, suivi seulement avec les fichiers Suunto) ; sorties par semaine (prérempli) ; plus longue course des 2 derniers mois (prérempli en durée) ; distance déjà courue.

*Force* : exercice (squat, développé couché, soulevé de terre) ; charge visée (1RM estimé prérempli) ; ancienneté (moins d'1 an, 1 à 3 ans, plus) ; séances par semaine (prérempli) ; matériel (salle, haltères, poids du corps).

**Résumé et avis** : « Réaliste », « Serré » ou « Peu réaliste », avec la raison (semaines, heures, week-ends en relief) et ce qui redonnerait de la marge : plus de temps, date plus tardive, objectif intermédiaire. L'avis n'interdit jamais de démarrer. Valeurs : L20.

**4. Rétroplanning**

- Quatre phases, calculées en semaines entières (du lundi au dimanche) en remontant depuis la date : **Fondation** (un tiers), **Développement** (un tiers), **Spécifique** (un quart), **Allègement** (le reste, 1 à 2 semaines). Moins de 6 semaines : pas de phases, seulement un entretien et un allègement, avec l'avis « Peu réaliste ».
- Volume : départ à ma moyenne des 4 dernières semaines, hausse d'au plus 10 % par semaine, une semaine sur quatre plus légère, jamais au-dessus des heures disponibles (hors week-ends en relief).
- Sortie longue : hausse limitée par rapport à la plus longue des 30 derniers jours (L20).
- **Étapes de contrôle** : 1 à 2 par phase, chacune mesurable (« Marche de 4 h, 800 m de montée, avant le 18 avril »).
- **À préparer** (sommet) : guide, refuge, crampons et piolet, jours d'acclimatation, avis médical. Cases cochées par moi ; Aube rappelle, sans vérifier.

Exemple fictif : un sommet à 4 000 m le 13 septembre, plan de 24 semaines démarré le 29 mars : Fondation du 29 mars au 23 mai, Développement du 24 mai au 18 juillet, Spécifique du 19 juillet au 29 août, Allègement du 30 août au 12 septembre.

*Précisions de l'étape 3 (26 décembre 2026, choix pratiques dans `settings.ts`, `program`)* :

- La question « Objectif » n'apparaît qu'avec les objectifs Course et Force (étape 6). La montée de la plus longue marche n'est pas demandée : elle ne changerait pas le plan. Les questions d'altitude et de matériel sont sautées sous 3 000 m.
- Le plan commence le lundi suivant et se termine la veille de la date ; date possible de 2 à 104 semaines.
- Départ : au moins 2 h par semaine ; 20 % de moins en cas de douleur (genou, pied, hanche ou dos : ni montée ni force des jambes). Moyenne calculée hors jours de période, avec au moins 14 jours.
- Sortie longue : au plus la moitié du volume d'une semaine en ville ; un week-end en relief peut dépasser les heures habituelles. Durée visée d'après 80 % de la montée du plus gros jour, à 200 m par heure de sortie, entre 3 h et 7 h.
- Week-ends en relief : on retient le bas de la réponse (0, 1, 3, 6), répartis entre Développement et Spécifique.
- Les étapes de contrôle viennent du plan : une étape n'est jamais plus dure que la semaine où elle tombe. Atteinte à 95 % de la durée et de la montée, avec une marche, une randonnée ou un tapis incliné.
- Le plan accepté est enregistré tel quel. Modifier ses réponses prépare un nouveau plan, qui remplace l'ancien seulement après accord.

**5. La semaine et ses séances**

- 3 à 5 séances placées sur mes jours disponibles, en respectant la récupération par sport (F13) quand elle est connue. Chaque séance a **un but principal** : endurance douce, montée, sortie longue, force des jambes, force ou intensité.
- Une séance faite est rattachée à la séance prévue la plus proche (même but, puis même jour, à 2 jours près). Je peux la rattacher ailleurs ou la détacher.
- **Activité proche** : Aube compare ce que j'ai fait au but prévu, d'après le type corrigé, la durée et l'intensité (zones, note d'effort).

| Verdict | Règle |
| --- | --- |
| **Équivalent** | Activité qui sert le même but, au moins 80 % de la durée (et de la montée si elle est prévue), intensité du but respectée |
| **En partie** | Le but est servi à 40 % au moins, ou l'intensité ne correspond pas |
| **Autre apport** | Le but n'est pas servi : la séance compte dans la fatigue, sans remplacer celle prévue |

- Le verdict tient en une phrase, puis dit ce que l'activité apporte d'autre et quoi garder dans la semaine. Jamais de pourcentage affiché. Donnée manquante (fréquence cardiaque, montée) : « À compléter », pas de verdict inventé.
- Table des équivalences dans `settings.ts`, issue de L21. **Non remplaçables** : les sorties longues en relief et les étapes de contrôle d'un sommet.

*Précisions de l'étape 4 (26 décembre 2026, choix pratiques dans `settings.ts`, `programWeek`)* :

- **Placement** : une séance par jour disponible, d'au moins 30 minutes (sinon une de moins). Les séances exigeantes (montée, force, sortie longue) sont espacées de 2 jours, ou de ma récupération par sport si elle est connue au démarrage ; elle est ensuite figée dans le plan.
- **Marche avec sac** : une semaine sur deux à partir du Développement (un quart du poids, puis le poids du jour J).
- **Endurance douce** : « trop intense » au-delà de 40 % du temps en zones 3 à 5, ou d'une note d'effort de 4 sans fréquence cardiaque.
- **Montée** : une marche ou une randonnée compte à partir de 150 m par heure. **Force des jambes** : squat ou soulevé de terre saisi.
- **Sortie en relief** : seule une marche ou une randonnée dehors compte, avec sa montée ; une étape de contrôle hors relief accepte aussi le tapis incliné.
- Activités de moins de 20 minutes ignorées. Une séance « À compléter » compte comme servie dans les semaines régulières.

**6. Cibles et suivi**

- **À atteindre** (je peux agir dessus) : endurance par semaine, sortie la plus longue, montée en une sortie, force des jambes, semaines régulières (au moins 75 % des séances prévues servies).
- **À surveiller, sans cible** : HRV, FC au repos, sommeil ; et, avec les fichiers Suunto, la vitesse de montée ou l'allure à fréquence cardiaque comparable.
- **Un seul verdict** en tête d'onglet : « Dans les temps », « Un peu en retard », « À revoir », d'après les étapes de contrôle et les 4 dernières semaines (jours de période exclus).

*Verdict (étape 4)* : « À revoir » si moins de la moitié des séances des 4 dernières semaines finies sont servies, ou si 2 étapes de contrôle manquent ; « Un peu en retard » sous 75 %, ou pour une étape manquante ; sinon « Dans les temps ». Une étape faite plus tard n'est plus en retard ; une étape tombée pendant une période ne compte pas.

**7. Ajustements proposés**

- **Séance manquée** : jamais doublée ni rattrapée ; seule la sortie longue peut être déplacée dans la semaine.
- **Récupération sous ma norme plusieurs jours ou charge trop haute** (règles d'alerte existantes) : semaine suivante allégée, avant et après affichés.
- **Période** (malade, voyage, blessure…, F7) : pause automatique, rien n'est compté en retard ; à la fin, reprise progressive proposée et suite recalculée.
- **Retard important** : trois choix, décaler la date, viser une étape plus courte ou ajouter du temps.
- Au plus une proposition par semaine ; « Garder le plan » la met de côté.

**8. Volume, organisation et échange de séances** (demandé le 26 décembre 2026)

- **Heures au-delà de ma limite** : si le plan aurait besoin de plus d'heures que ma limite, Aube le dit dans le résumé (heures utiles, plus longue sortie avant et après) et propose de monter. Le besoin vient de la sortie longue visée (au plus la moitié de la semaine) et du volume « Réaliste » (L20), jamais plus que ce que la hausse de 10 % par semaine permet avant la date, ni plus de 12 h. Sans accord, le plan reste dans ma limite.
- En cours de route : même proposition si je suis « Dans les temps » depuis 4 semaines finies et que le plan plafonne à ma limite ; pas reposée avant 28 jours.
- **Changer de jour** : une séance pas encore faite se déplace d'aujourd'hui à dimanche ; si le jour est pris, les deux séances s'échangent. Pour cette semaine seulement. Une séance faite ne bouge pas, une étape sur deux jours non plus. Deux séances exigeantes de suite : Aube prévient, sans interdire.
- **Week-end pour l'endurance** : sortie longue et endurance le week-end, montée et force en semaine si mes jours le permettent. Choisi dans le questionnaire ou dans « Organiser ma semaine » (jours, jour long), à partir du lundi suivant : les semaines passées ne changent pas.

*Précisions de l'étape 5 (26 décembre 2026, choix pratiques dans `settings.ts`, `programAdjust`)* :

- **Une seule proposition à la fois**, dans cet ordre : reprise, semaine plus légère, retard, heures en plus. Elle modifie la suite à partir du lundi suivant ; la date, les phases et les semaines passées ne changent pas.
- **Semaine plus légère** : alerte de charge, HRV, FC au repos ou récupération des 3 derniers jours (hors fausses alertes), sauf si la semaine suivante est déjà allégée. La semaine légère d'après est recomptée depuis celle-ci.
- **Reprise** : période finie depuis 7 jours au plus. 80 % du volume après 7 jours d'arrêt, 70 % après 14, 50 % après 28, puis hausse de 10 % au plus par semaine. Moins de 7 jours : le plan continue.
- **Retard important** (verdict « À revoir ») : « Viser des étapes plus courtes » repart de ma moyenne réelle des 4 dernières semaines ; « Décaler la date » et « Ajouter du temps » ouvrent la question correspondante, avec un nouveau résumé à accepter.
- **Sortie longue manquée** : le constat de la semaine invite à changer son jour, ou à la laisser passer.
- **Coach** : rubrique « Programme » (absente sans programme), réponses écrites à « Où en est mon programme ? » et « Quelle est ma prochaine séance ? ».

**Écrans** (canevas « Aube – Lot 7, Programme » ; DESIGN.md, « Écrans du lot 7 ») : nouvel onglet Programme (5 onglets), questionnaire, résumé, rétroplanning, analyse d'une séance, correction d'une activité, import Suunto, ajustement. Sur l'accueil, une seule ligne : la séance prévue aujourd'hui.

**Coach** : le résumé fourni au modèle reçoit l'objectif, la phase, le verdict et les séances de la semaine, écrits par l'app.

**Données et permissions** : aucune nouvelle permission. Lecture du FIT : petit lecteur maison (`src/domain/fit.ts`) testé sur des fichiers fictifs, sans dépendance ; à confirmer avec un vrai fichier Suunto sur le téléphone. Nouvelles tables (corrections, séances importées, programme, réponses, semaines, séances prévues, ajustements), incluses dans l'export, la restauration et l'effacement.

**Découpage** (une PR par étape) :

0. Documents : F14, fiches L20 et L21, DESIGN.md, maquettes.
1. Correction des activités.
2. Import Suunto et réunion des séances.
3. Questionnaire « Sommet », avis et rétroplanning.
4. Semaine, analyse des activités proches, cibles et verdict.
5. Ajustements, pause et reprise ; coach.
6. Questionnaires « Course » et « Force ».

*Condition de passage : un programme suivi 4 semaines ; au moins une activité corrigée, une séance Suunto réunie et un ajustement proposé, tous jugés justes à l'usage.*

*Précisions de l'étape 6, objectifs Course et Force (26 décembre 2026, choix pratiques dans `settings.ts`, `program.race` et `program.strength`)* :

- La question « Objectif » (Gravir un sommet, Préparer une course, Soulever plus lourd) vient en premier et choisit les suivantes. Un seul programme actif à la fois : un autre objectif arrête l'ancien, qui reste consultable ; le modifier le remplace.
- **Course** : plus longue sortie visée 1 h 15 (10 km), 1 h 50 (semi), 3 h (marathon) ; trail : 60 % de la durée estimée (kilomètres, plus un par 100 m de montée, à 8 minutes), entre 1 h 30 et 5 h. Un trail de 30 km « plats » ou plus suit les seuils du marathon.
- Aucune course de la semaine n'est plus longue que la sortie longue, dont la hausse est limitée à 10 % ; durées arrondies à 5 minutes. Trail : montée dans chaque sortie longue de la phase Spécifique.
- Une séance intense par semaine au plus, à partir de 3 courses par semaine et sans douleur aux jambes : en Spécifique et en Allègement pour finir à l'aise, dès le Développement pour un temps. Jamais pour seulement finir.
- Un temps visé (pas pour un trail) ajoute une étape : courir la moitié de la distance (10 km au plus) à l'allure visée. Sans distance de la montre : « Distance manquante ».
- L'avis baisse d'un cran avec une douleur aux jambes, ou un temps visé pour une première fois.
- Séance intense faite : au moins 15 % du temps en zones 4 et 5, sinon note d'effort de 7 ou plus ; à moitié : « En partie » ; sinon « Autre apport ».
- **Force** : 1RM estimé prérempli, charge visée au-dessus. Séries et charges par phase (fiche L22), arrondies à 2,5 kg en dessous. Les jours libres servent à l'endurance douce (2 au plus). Pas de jour de sortie longue.
- Étapes de contrôle : un 1RM estimé par phase, atteint à 98 % avec les séries notées. Sans barre : ni charge ni étape, et l'avis est plus prudent. Une douleur qui touche l'exercice le retire.
- Séance de musculation : « Équivalente » si l'exercice visé est noté, « En partie » sinon.
- En retard important, la suite repart de ma charge réelle, avec la hausse prévue au départ : la dernière étape peut donc baisser.
- Aucune séance le jour de l'épreuve, quel que soit l'objectif.

### F15 – Bilans sportifs (lot 8, première partie)

Savoir si je progresse, dans quelle activité, et quoi changer. *Cadré le 26 décembre 2026 (étape 0). Règles complètes et exemples : [BILANS_SPORT.md](BILANS_SPORT.md).*

**Principes**

- **Écrit par l'app**, avec des règles testées, **bilan du dimanche compris** (décidé le 27 décembre 2026, textes relus dans [BILAN_SEMAINE_TEXTES.md](BILAN_SEMAINE_TEXTES.md)) : le modèle du coach ne rédige plus aucun bilan. Tous les bilans s'affichent même sans modèle installé. Cela remplace la partie « Bilan de la semaine » de F6 : un titre, deux phrases au plus (un fait précis, puis ce qui ne se voit pas d'un coup d'œil) et deux actions.
- **Faire plus n'est pas progresser** : la pratique et le niveau sont toujours séparés ; un niveau n'est donné que s'il est mesuré.
- **Deux actions au plus**, précises et vérifiables, dont l'app contrôle elle-même le résultat au bilan suivant.
- **« Va avec », jamais « à cause de »**. Pas de diagnostic, pas de promesse.
- Jours de période exclus ; semaine avec 3 jours de période ou plus non jugée.

**Contenu**

- **Onglet Programme** : synthèse de la semaine finie, dès le lundi : avancement, étapes, progrès par activité sur 4 semaines, une ou deux actions. Absente avant la fin de la première semaine et pendant une période.
- **Coach, dimanche** : partie « Sport » dans le bilan de la semaine. Deux actions en tout dans le bilan : une pour le sport, écrite par l'app, une pour le reste. Avec un programme en cours, l'action sport est la même que dans l'onglet Programme.
- **Coach, mois, trimestre, année civile** : rédigés à la première ouverture à partir du 1er. Plusieurs le même jour : le plus long d'abord, les autres en lignes dessous. Mention « Nouveau » jusqu'à la lecture, puis rangés dans « Bilans précédents ». Aucune notification.
- **Données insuffisantes** : il faut au moins 14 jours suivis hors période pour rédiger un mois, et autant dans le mois d'avant pour comparer. Sinon « Bilan partiel », avec ce qui manque.
- **Nouvelles données** (séance importée, correction) : le bilan gardé ne change pas seul ; « Mettre à jour » le réécrit.
- Coach désactivé dans Réglages : aucun bilan dans Coach ; la synthèse du programme reste.

**Données et permissions** : aucune nouvelle permission ni dépendance. Deux tables (bilans, actions suivies), incluses dans l'export, la restauration et l'effacement.

**Découpage**

0. Documents : F15, BILANS_SPORT.md, fiche L23, DESIGN.md, maquettes.
1. Progrès par activité, règles d'amélioration, bilans du mois, du trimestre et de l'année.
2. Partie « Sport » du bilan du dimanche.
3. Synthèse du programme.

*Condition de passage : un bilan mensuel et 4 synthèses de semaine jugés justes ; au moins une action suivie jusqu'à son résultat.*

### F16 – Activités précisées et remplacement de séance (lot 9)

Décidé le 27 décembre 2026, **à coder après le test et la fusion du lot 8**. Règles écrites et testées, jamais le modèle du coach. Aucune nouvelle permission ni dépendance prévue.

**1. Zone travaillée (musculation et cross training)**

- Un toucher après la séance, à l'endroit où l'effort se note déjà : **Haut, Bas ou Complet**. Facultatif : sans réponse, l'app ne devine rien.
- Pré-coché d'après les séries saisies (squat ou soulevé de terre : Bas ; développé couché : Haut), sinon d'après ma dernière réponse pour le même jour de la semaine. Toujours modifiable.
- Le cardio d'un cross training ne se saisit pas : intense ou modéré d'après la fréquence cardiaque.
- Usages : équilibre haut et bas, récupération par type de séance (il faut au moins 6 séances de chaque type, voir F13), pas de séance lourde des jambes la veille d'une sortie longue.
- Une séance du haut ne compte plus comme « Force des jambes ».

**2. « Remplacer cette séance » (Programme)**

- Sur une séance prévue : choix de l'activité, puis **Douce** ou **Intense**. Après la séance, la fréquence cardiaque dit ce qui a été fait.
- Réponse avant la séance : **Équivalent**, **En partie** ou **Pas équivalent**, avec une phrase d'explication et la durée à viser.
- **Rééquilibrage de la semaine** quand ce n'est pas équivalent : des choix (déplacer le but manqué à un jour libre, remplacer une autre séance, le laisser passer), jamais appliqués sans mon accord. La semaine en cours seulement ; le plan ne change pas.
- Les sorties en relief et les étapes de contrôle d'un sommet ne se remplacent pas.

**3. Intensité** (complète la table de la fiche L21)

| But prévu | Équivalent doux (zone 2) | Fractionné à la place |
|---|---|---|
| Endurance douce | Équivalent | En partie : c'est une séance dure de plus |
| Intensité | Pas équivalent | Équivalent (course) ; en partie (autre sport) |
| Sortie longue | Équivalent si la durée y est | Pas équivalent |
| Force des jambes | Pas équivalent | Pas équivalent |

- Objectif course : un autre sport ne compte au mieux qu'« En partie ».
- **Au plus un quart du temps d'endurance en intense** dans la semaine : alerte si un remplacement fait dépasser. Choix pratique : les études sur la répartition portent surtout sur des sportifs d'endurance entraînés.
- Pour une séance d'intensité, proposer des efforts d'au moins 2 minutes, 15 minutes au total.
- Recherche (résumés lus le 27 décembre 2026, à reprendre dans la fiche L21) : [Milanović 2015](https://link.springer.com/10.1007/s40279-015-0365-0) (fractionné et endurance continue améliorent tous deux la VO2max), [effet des efforts longs, 2019](https://pubmed.ncbi.nlm.nih.gov/30733142/), [répartition polarisée, 2024](https://pmc.ncbi.nlm.nih.gov/articles/PMC11329428/).

**Précisions de l'étape 0 (27 décembre 2026, validées)**

*Zone travaillée*

- Types concernés : musculation, haltérophilie, poids du corps et cross training (types corrigés compris). Saisie dans « Ta séance » (musculation, avec les séries) et « Note ta séance » (les autres). Modifiable tant que la séance y figure, et depuis « Corriger l'activité » (liste des activités de « Ta semaine »).
- Proposition pré-cochée : squat ou soulevé de terre noté, Bas ; développé couché seul, Haut ; les deux, Complet ; sinon ma dernière réponse pour le même jour de la semaine ; sinon rien. Elle n'est gardée que si je touche « Enregistrer » ; un second toucher la retire.
- « Force des jambes » du programme : squat ou soulevé de terre noté, « Équivalent » ; sinon Bas ou Complet, « En partie » ; Haut, « Autre apport » ; sans séries ni zone, « À compléter » (cross training : « En partie », comme aujourd'hui).
- Jambes la veille de la sortie longue : Aube ne propose jamais une séance de force des jambes ce jour-là (rééquilibrage compris) et prévient si je l'y mets.
- Équilibre : les bilans du mois, du trimestre et de l'année disent le nombre de séances du haut, du bas et complètes, dès 4 séances notées. Aucune alerte, aucun jugement.
- Récupération par type de séance : musculation séparée en haut, bas et complet seulement quand chaque zone présente a au moins 6 séances, et qu'au moins deux zones sont notées ; sinon une seule ligne « Musculation ». Le programme et les bilans
  gardent la musculation entière.

*Remplacer une séance*

- Remplaçables : endurance douce, intensité, montée, sortie longue et sorties de course, force des jambes. Non remplaçables : les sorties en relief, les étapes de contrôle et les séances du programme Force (seul l'exercice visé fait progresser sa charge).
- Choix : l'activité, puis « Douce » (zone 2) ou « Intense » (fractionné) ; la zone en plus pour une musculation ou un cross training qui remplace la force des jambes.
- Verdict annoncé : le plus faible entre ce que permet le type d'activité (table de L21) et l'intensité (tableau ci-dessus). « Pas équivalent » avant la séance devient « Autre apport » après.
- Force des jambes remplacée par une musculation ou un cross training : Bas ou Complet, « En partie » (« Équivalent » après la séance si un squat ou un soulevé de terre est noté) ; Haut, « Pas équivalent ».
- Montée (absente du tableau ci-dessus) : escaliers, tapis incliné ou randonnée avec montée, « Équivalent » ; vélo, course, elliptique, natation ou musculation du bas, « En partie ».
- Durée à viser : celle de la séance prévue. Aucune conversion d'un sport à l'autre.
- L'haltérophilie (bas ou complet) reste « Équivalente » à la force des jambes : elle la servait déjà.
- L'activité choisie est rattachée à la séance remplacée, à 2 jours près, même si elle ne sert pas son but.
- Après la séance, le verdict habituel s'applique (durée, montée, fréquence cardiaque). « Revenir à la séance prévue » annule le remplacement tant que la séance n'est pas faite.
- Séances en plus (décision du 27 décembre 2026) : affichées dans la semaine avec « En plus » ; des jambes travaillées en plus comptent dans la cible « Force des jambes » ; elles entrent dans l'alerte du quart et dans le signalement « jambes la veille de la sortie longue » ; la synthèse de la semaine et le coach les annoncent à part. Elles ne rattrapent pas une séance prévue d'un autre but, et le verdict du programme reste jugé sur les séances prévues.

*Marche du quotidien (décision du 27 décembre 2026)*

- Activité « Autre entraînement » ou « Marche » du bracelet, ni reclassée ni venue de la montre : de moins de 15 minutes, quel que soit le cœur ; de 15 à 45 minutes, avec plus de la moitié du temps en zone 1 (sans mesure du cœur : moins de 20 minutes). La limite de 15 minutes vient du premier essai sur le téléphone (27 décembre 2026).
- Elle reste dans les pas, la charge et les zones. Elle ne compte pas dans le programme, les progrès, les bilans, les réponses sur le sport ni le temps d'activité de la semaine. Rien n'est effacé.
- Dans la liste des activités, une seule ligne les regroupe. « Enregistrer » sur l'une d'elles la fait compter de nouveau.

*Rééquilibrage*

- Proposé quand le but est manqué (« Pas équivalent », ou « En partie » par le type ou la zone). Une endurance faite en intense sert le but : seule l'alerte du quart s'affiche.
- Choix, seulement ceux qui sont possibles : déplacer le but à un jour disponible et libre d'ici dimanche ; remplacer une séance d'endurance douce pas encore faite ; le laisser passer.
- L'alerte du quart compte les minutes d'endurance, de course, de sortie longue et d'intensité de la semaine, faites ou
  prévues. La montée et la force n'y comptent pas.
- Le jour ajouté est le premier jour disponible et libre ; une seule endurance douce est proposée. Un but reporté et
  jamais servi à sa place d'origine n'est compté qu'une fois. Une séance déjà reportée ne se reporte pas de nouveau.

**Découpage** (une PR par étape)

0. Documents et maquettes (canevas « Aube – Lot 9, zone travaillée et remplacement »).
1. Zone travaillée : saisie, proposition, programme, récupération, bilans.
2. Remplacer une séance : verdict annoncé puis vérifié.
3. Rééquilibrage de la semaine et alerte du quart.

*Condition de passage : la zone notée sur 6 séances et un remplacement dont je juge le verdict juste.*

### F17 – Sauvegarde automatique et notifications (lot 10, plan validé le 29 décembre 2026)

**Sauvegarde automatique**

- Réglages > Mes données : un dossier choisi une fois, puis un interrupteur « Sauvegarde automatique »
  (éteint tant qu'aucun dossier n'est choisi). La première sauvegarde est faite tout de suite.
- Ensuite, au plus une tous les 7 jours, à la première occasion (tâche de fond ou ouverture de l'app) :
  un sous-dossier `Aube-sauvegarde-AAAA-MM-JJ` avec les mêmes fichiers CSV que l'export manuel.
- Les 4 sauvegardes les plus récentes sont gardées. L'app ne supprime que ses propres sous-dossiers, et
  seulement après la réussite d'une nouvelle sauvegarde.
- L'écran affiche la date de la dernière sauvegarde réussie, ou l'échec avec l'action à faire (choisir de
  nouveau le dossier). La restauration ne change pas ; la sauvegarde manuelle reste.
- Les fichiers ne sont pas chiffrés, et un dossier du téléphone ne protège pas d'une perte ou d'une casse :
  l'écran le dit. Aucun appel réseau : la copie ailleurs est l'affaire de l'appli choisie par l'utilisateur.

**Notifications** (chacune désactivable, toutes actives au départ, aucune pendant les heures de silence)

| Nom | Quand | Texte |
| --- | --- | --- |
| Bracelet silencieux | Rien reçu de Zepp depuis 24 h, puis au plus tous les 3 jours | « Aucune donnée du bracelet depuis hier. Ouvre Zepp pour synchroniser. » |
| Protéines du soir | Vers 19 h, s'il manque au moins 30 g, avec au moins un repas noté ce jour | « Il te reste environ 40 g de protéines à prendre aujourd'hui. » (arrondi à 5 g) |
| Séances restantes | Vendredi vers 12 h 30, programme en cours, au moins une séance pas faite | « Il te reste 2 séances cette semaine, dont la sortie longue. » |
| Bilan prêt | Dimanche vers 18 h | « Ton bilan de la semaine est prêt. » |
| Sauvegarde | Automatique en échec depuis 14 jours, ou aucune sauvegarde (automatique ou manuelle) depuis 30 jours ; au plus une par semaine | « Ta dernière sauvegarde date de plus d'un mois. » ou « La sauvegarde automatique échoue. Choisis de nouveau le dossier. » |

**Phrases du récap du matin** (pas de notification en plus)

| Nom | Condition | Texte |
| --- | --- | --- |
| Fatigue légère | La même nuit : FC au repos au moins 3 battements au-dessus de la moyenne sur 30 jours **et** HRV sous la norme ; après la calibration ; pas si une alerte HRV ou FC au repos part déjà | « Pouls au repos et HRV un peu inhabituels cette nuit. » |
| Bonne nouvelle | Meilleure force estimée d'un exercice clé notée la veille (avec au moins 2 saisies avant), ou toutes les séances de la semaine du programme faites (récap du lundi) | « Nouveau record au squat hier. » ou « Semaine du programme réussie. » |

**Règles communes**

- Pendant une période étiquetée : ni fatigue légère, ni protéines, ni séances restantes, ni bonne nouvelle.
  Le bracelet silencieux, le bilan et la sauvegarde restent.
- Les heures sont approximatives : Android peut retarder la tâche de fond. Une notification dont le moment
  est passé de plus de 3 h n'est pas envoyée.
- Rien n'est présenté comme un diagnostic. Aucune nouvelle dépendance ni permission.
- Seuils et heures dans `src/domain/settings.ts`.

**Découpage** (une PR par étape ; un seul APK à la fin du lot)

0. Documents et maquettes des réglages (DESIGN.md, « Écrans du lot 10 »).
1. Sauvegarde automatique et son rappel.
2. Bracelet silencieux, séances restantes, bilan prêt.
3. Protéines du soir.
4. Phrases du récap.

*Condition de passage : une sauvegarde automatique restaurée avec succès, et une semaine d'usage sans
notification jugée inutile ou en double.*

### F18 – Gêne et prochains jours (lot 11, plan validé le 29 décembre 2026)

**Suivi d'une gêne**

- Journal du matin : « Une gêne quelque part ? ». Zones : genou, pied ou cheville, hanche, dos, épaule,
  autre ; intensité « Légère » ou « Forte ». Plusieurs zones possibles. Facultatif.
- Les jours suivants, la gêne est proposée d'avance : « Toujours là » (même intensité, modifiable) ou
  « Partie ». Sans confirmation pendant 3 jours, elle est considérée comme terminée : rien n'est supposé.
- « Depuis N jours » compte à partir du premier jour de la gêne.
- Séances concernées (séances du programme pas encore faites) :

| Zone | Séances |
| --- | --- |
| Genou, pied ou cheville, hanche | Montée, force des jambes, sortie longue, course, intensité, force sur un exercice que la douleur exclut (`painExcludes`) |
| Dos | Montée, force des jambes, sortie longue, force sur un exercice exclu |
| Épaule | Force sur un exercice exclu (développé couché, soulevé de terre) |
| Autre | Aucune : avertissement seulement |

| Situation | Effet |
| --- | --- |
| Gêne légère (1 ou 2 jours) | Les séances concernées sont signalées : « reste doux » |
| Gêne forte, ou présente depuis 3 jours | Proposition de remplacer chaque séance concernée par une endurance douce sans impact, ou de la laisser passer (mécanisme de F16). Rien ne change sans mon accord |
| Présente depuis 14 jours | Ajoute « Parles-en à un professionnel de santé. » |

- Une gêne forte fait taire les encouragements à bouger (accueil, récap). Scores, normes et alertes ne
  changent pas : pour les mettre en pause, la période « Blessure » existe.
- L'app note ce que je ressens, sans nommer de cause ni de blessure.
- Table des gênes incluse dans l'export, la sauvegarde, la restauration et l'effacement.

**Les prochains jours**

- Carte dans « Ton effort » : pour demain, trois choix (repos, séance douce, séance habituelle) et, pour
  chacun, la charge dans 3 jours, en mots (mêmes paliers que la charge du jour). Les deux jours qui suivent
  demain sont supposés à ma charge quotidienne moyenne des 28 derniers jours ; aujourd'hui compte avec ce
  qui est déjà fait.
- Séance habituelle : charge médiane de mes séances mesurées des 28 derniers jours ; séance douce :
  médiane de la moitié la moins chargée. Il en faut au moins 4.
- Avec un programme en cours : une ligne dit où sera la charge dimanche si les séances prévues sont
  faites (minutes prévues × ma charge médiane par minute ; moitié la moins chargée pour l'endurance, la
  montée et la sortie longue).
- Charge non fiable, profil incomplet ou moins de 4 séances : la carte le dit, sans estimation.
- C'est un repère de charge, jamais une prévision de récupération ni de HRV. Aucune période en cours.

Aucune nouvelle dépendance ni permission. Seuils dans `src/domain/settings.ts`.

**Découpage** : 0. documents et maquettes ; 1. saisie de la gêne ; 2. gêne dans le programme ;
3. carte « Les prochains jours ». Un seul APK à la fin du lot.

*Condition de passage : une gêne suivie jusqu'à « Partie » avec une proposition que je juge juste, et une
semaine où la carte des prochains jours me paraît cohérente.*

### F19 – Programme au quotidien (lot 12, plan proposé le 30 décembre 2026)

**Ajouter une séance**

- Bouton « Ajouter une séance » sous « Cette semaine » : type d'activité, jour (d'aujourd'hui à dimanche),
  durée, intensité (douce ou intense). Pas de répétition d'une semaine à l'autre.
- La séance porte la pastille « Ajoutée » et peut être retirée. Une activité du même type enregistrée ce
  jour-là la fait passer à « Faite », comptée une seule fois.
- Non faite, elle disparaît en fin de semaine : ni le verdict ni les cibles n'en dépendent. Elle n'est pas
  comptée par le rappel des séances restantes.
- Avertissements (jamais d'interdiction) : deux séances exigeantes de suite, part d'effort intense trop
  grande. « Les prochains jours » en tient compte.

**Séance du jour selon ma forme**

- Quand le conseil de la nuit est « léger » (zone basse) et que la séance prévue aujourd'hui est exigeante
  (ni endurance douce ni course facile) et pas encore faite : une carte dans Programme propose de
  l'**échanger** avec un jour suivant de la semaine, libre ou avec une séance douce, sans créer deux
  séances exigeantes de suite ni force des jambes la veille de la sortie longue.
- Aucun jour possible : « Fais-la en douceur, ou laisse-la passer. » Sorties en relief et étapes de
  contrôle : jamais déplacées automatiquement, seulement ce conseil.
- Deux boutons : « Échanger » et « Garder ». La réponse vaut pour la journée. Rien ne change sans accord.
  Pas de proposition pendant une période. La ligne du programme sur l'accueil signale la proposition.

**Charges prévues dans « Ta séance »**

- Quand le programme prévoit un exercice ce jour-là, sa carte affiche « Prévu : séries × répétitions à
  charge ». « Je l'ai fait » remplit ces séries (au lieu de celles de la dernière fois), à corriger d'après
  ce qui a été fait. Sans charge prévue : la dernière charge connue. Rien n'est supposé fait.

**Séance du jour dans le récap du matin**

- Une ligne « Prévu aujourd'hui : … » (but et durée) quand le programme ou une séance ajoutée le prévoit.
  Réglable dans Réglages > Notifications, activée au départ. Absente pendant une période.

Aucune nouvelle dépendance ni permission. Séances ajoutées et réponses incluses dans l'export, la
sauvegarde, la restauration et l'effacement. Seuils dans `src/domain/settings.ts`.

**Découpage** : 0. documents ; 1. ajouter une séance ; 2. charges prévues et ligne du récap ; 3. séance du
jour selon la forme. Un seul APK à la fin, après mon accord.

*Condition de passage : une séance ajoutée puis faite comptée une seule fois, et une proposition d'échange
que je juge juste.*

## 5. Indicateurs et règles de calcul

Tous les indicateurs se comparent à ma propre norme : une valeur n'est « mauvaise » que si elle sort de ma plage habituelle. Il faut donc environ 3 à 4 semaines de données avant d'activer les alertes (phase de calibration). Les seuils ci-dessous sont des valeurs de départ, tous réglables.

| Indicateur | Calcul | Règle d'alerte (valeur de départ) |
| --- | --- | --- |
| HRV nocturne | Moyenne glissante 7 j de ln(rMSSD), comparée à la plage normale sur 60 j (moyenne ± 1 écart-type) | Moyenne 7 j sous la plage normale, ou 3 nuits d'affilée sous la plage |
| FC au repos | Valeur nocturne, comparée à la moyenne sur 30 j | Plus de 5 bpm au-dessus de la moyenne pendant 2 jours (fatigue ou maladie qui débute) |
| Sommeil | Durée, régularité de l'heure de coucher, efficacité | Moins de 6 h pendant 3 nuits sur 4, ou heure de coucher qui varie de plus d'1 h 30 sur la semaine |
| Charge d'entraînement | TRIMP par activité (durée × intensité cardiaque), toutes activités comprises. Activité sans assez de fréquence cardiaque : charge estimée (médiane par minute des activités mesurées du même type des 28 derniers jours × durée, au moins 3 références), marquée « estimée ». Charge aiguë et chronique en moyennes exponentielles sur 7 et 28 jours (lot 5b). Non fiable (ni valeur ni alerte) si plus d'un quart des minutes d'activité des 28 derniers jours manque de fréquence cardiaque (une charge estimée compte comme mesurée) | Ratio supérieur à 1,5 (pic de charge) ou inférieur à 0,8 pendant 2 semaines (désentraînement). Seuils inchangés au lot 5b ; à semaine égale, les moyennes exponentielles donnent un ratio plus modéré qu'avant |
| Score de récupération | Combinaison pondérée HRV, FC au repos, sommeil et charge de la veille, sur 0 à 100 | Moins de 40 : recommandation de séance légère |
| Poids | Moyenne glissante 7 j | Tendance hors de la fourchette cible fixée (prise ou perte trop rapide) sur 3 semaines |
| Protéines | g/kg/jour depuis les repas Suivi macro (Health Connect) | Sous la cible plus de 3 jours sur 7 |
| Calories | Total du jour depuis les repas Suivi macro, comparé à la cible des Réglages, qui est un **plafond** : respectée à la cible ou en dessous, dépassée même de peu (décision du 16 novembre 2026) | Pas d'alerte : la veille au-dessus du plafond est signalée dans le récap du matin |
| Zones cardiaques | Temps passé en zones 1 à 5 par séance et par semaine, à partir de la FC du Helio Strap et de la FC max des Réglages (Z2 = 60 à 70 % de la FC max ; tout ce qui est sous 60 %, échauffement et repos entre les séries compris, compte en zone 1) | Pas d'alerte : temps en zone 2 de la semaine comparé à une cible réglable (minutes par semaine), qui alimente les suggestions de sports |
| Force (musculation) | 1RM estimé par exercice clé (squat, développé couché, soulevé de terre, presse à cuisses, hip thrust) à partir de la meilleure des séries saisies : charge × (1 + répétitions / 30) (formule d'Epley) | Stagnation sur 6 semaines : suggestion de changer de programme |

**Combinaisons** : les alertes les plus utiles croisent plusieurs signaux. Exemple : HRV basse + FC au repos haute + charge élevée = alerte « surcharge ». HRV basse + FC au repos haute avec une charge normale = alerte « possible début de maladie ou stress ».

**Transparence** : chaque score affiche les éléments qui l'ont fait monter ou baisser. Aucune « boîte noire ».

Ces règles servent au suivi personnel et ne remplacent pas un avis médical. L'app le rappelle quand une alerte persiste.

### Jours étiquetés et comportements (lot 5a)

**Date d'une nuit** : une nuit porte la date du réveil (la nuit du 3 au 4 est la « nuit du 4 »). Un sommeil qui se termine avant 14 h compte pour ce jour-là, après 18 h pour le lendemain ; entre les deux, c'est une sieste, ignorée. **Nuit décalée** (décidé le 13 décembre 2026, retour de soirée au petit matin) : un jour sans sommeil terminé avant 14 h, un sommeil terminé entre 14 h et 18 h compte comme la nuit du jour s'il totalise au moins 5 h endormi (éveils retirés, réglage `night.lateSleepMinMinutes`). Il compte comme une nuit ordinaire, normes comprises ; l'accueil le signale (« Nuit décalée : sommeil terminé à 15 h 05. »).

**Jour étiqueté** : un jour compris entre la date de début et la date de fin d'une période (aujourd'hui inclus si la période est en cours). Une seule fonction de calcul dit si un jour est étiqueté.

**Exclusion des jours étiquetés** : un filtre unique retire ces jours des données avant les calculs concernés.

- Une nuit est exclue si elle se termine un jour étiqueté. Exemple : période du 10 au 12 → les nuits du 10, du 11 et du 12 sont exclues (celle du 9 au 10 comprise) ; la nuit du 12 au 13 compte de nouveau.
- Exclus des normes (plages de HRV, FC au repos, sommeil) et de la calibration : les jours étiquetés ne comptent pas dans les 28 jours.
- Exclus des liens observés et des suggestions de sports.
- La charge d'entraînement n'est pas filtrée : les séances réelles comptent toujours.
- Alertes en pause : pendant une période, aucune alerte n'est envoyée ni enregistrée ; elles reprennent le lendemain de la date de fin.
- Le score de récupération reste calculé, sans couleur d'état ni recommandation chiffrée (phrase propre au type, voir F7).

**Repas tardif calculé** (lot 5b) : « Repas tardif » est vrai quand le dernier repas Suivi macro du jour tombe moins de 3 heures avant le début du sommeil principal de la nuit qui suit (l'heure transmise par Suivi macro est l'heure du repas). Dans le journal, il apparaît déjà rempli tant que le journal n'est pas enregistré, avec la mention « d'après Suivi macro » ; sans repas enregistré ce jour-là, il reste à cocher à la main. Ce qui est enregistré dans le journal prime toujours ; les analyses utilisent la saisie quand elle existe, sinon le calcul.

**Avis sur les alertes** (lot 5b) : chaque alerte peut recevoir un avis « Utile », « Pas utile » ou « Fausse alerte », modifiable, enregistré, exporté et effacé avec les données. Aucun ajustement automatique de seuil avant le lot 5c.

**Moteur statistique** (lot 5b, étape 4 ; calculé en silence, visible seulement dans « Contrôle des données » jusqu'au lot 5c) :

- Six analyses, liste fermée (le lot 6 en ajoute deux, F12 : temps d'écran du soir → heure du coucher, L9 ; durée du jour → sommeil, L13) : forme / fatigue (L1, après 60 jours de VFC et de charge fiables), calories de maintien (L12), validation du score (L16), alcool et caféine à conditions égales (L4, L5 ; heure du coucher, charge du jour, veille de jour libre), repas tardif (L10), séance intense finie moins d'une heure avant le coucher (L3 ; « intense » : FC moyenne d'au moins 70 % de la FC max, décision du 1er décembre 2026).
- Chaque estimation part de la valeur de départ de docs/PREUVES.md, corrigée par mes données (mise à jour bayésienne) ; la valeur de départ ne pèse jamais plus que 10 jours de données (décision du 1er décembre 2026). Fourchette à 95 % (bootstrap par blocs de 7 jours), certitude en mots (faible, moyenne, forte), garde-fou de plausibilité (un sens contraire à une preuve forte demande deux fois plus de jours, mention « inattendu »).
- Calcul au plus une fois par jour, après la première synchro du matin, enregistré en base ; historique des découvertes (observé, probable, confirmé après 14 jours de certitude forte, disparu).

**Liens observés, corrections du lot 5b** (affichage inchangé) : liste fermée du référentiel (seuls les liens de docs/PREUVES.md sont testés : le lien pas → sommeil et les comportements sans fiche ne le sont plus ; comportements testés : alcool, caféine, écran, repas tardif) ; écart de chaque nuit à la moyenne des 30 nuits précédentes au lieu de la valeur brute ; plus de paire « comportement → score » ; correction de Benjamini–Hochberg (taux de fausses découvertes de 10 %, p-value par test de permutation) sur l'ensemble des paires testées ; séance du soir redéfinie en « séance intense finie moins d'une heure avant le coucher ». Une carte temporaire de « Contrôle des données » montre les liens avant et après ces corrections.

**Comportements (F8) dans les liens observés** :

- Chaque comportement affiché devient trois paires : comportement du jour J → HRV de la nuit suivante (celle qui porte la date J+1), durée du sommeil de cette nuit, score de récupération de J+1.
- Jour « oui » : comportement coché ; jour « non » : journal enregistré, comportement non coché. Les jours « inconnus » (sans journal) et les jours étiquetés (J ou la nuit de J+1) sont exclus.
- Mêmes minimums qu'au lot 3 : au moins 20 jours comparables, dont au moins 5 « oui » et 5 « non » ; sinon « pas assez de jours ».
- **Limiter les faux liens** (on teste beaucoup plus de paires) : pour un comportement, le lien doit être au moins « modéré » (au lieu de « faible ») et tenir dans le même sens sur les deux moitiés de la période, avec au moins 3 jours « oui » et 3 « non » dans chaque moitié (au lieu de 2). Les comportements partagent le plafond de 3 liens affichés en tout. Seuils réglables dans `settings.ts`.

## 6. Exigences non fonctionnelles

Application Expo (React Native, TypeScript), 100 % locale, développée avec Claude Code selon les règles du CLAUDE.md du projet. Expo garde ma méthode habituelle (build de l'APK par GitHub Actions). Health Connect contenant du code natif, les tests passent par un build de développement et non par Expo Go.

**Confidentialité**

- Aucune donnée ne quitte le téléphone : l'APK de production n'a pas la permission Internet, ce qui le garantit techniquement (le build de développement en a besoin pour se recharger depuis l'ordinateur).
- Base de données locale chiffrée. Accès à l'app protégé par empreinte ou code (option).
- Sauvegarde par fichier (export CSV) : manuelle, ou automatique dans un dossier choisi par l'utilisateur (lot 10, F17). La restauration reste manuelle.
- Coach IA : le modèle tourne sur le téléphone, aucune donnée n'est envoyée à un service en ligne. Le fichier du modèle n'est jamais mis dans le dépôt.

**Stack technique proposée**

| Brique | Choix | Rôle |
| --- | --- | --- |
| Langage et interface | Expo (React Native, TypeScript), Expo Router | Écrans, thème sombre uniquement (voir DESIGN.md) |
| Données de santé | react-native-health-connect (plugin Expo intégré) | Lecture des capteurs, historique compris |
| Stockage | expo-sqlite | Données fusionnées, normes, alertes |
| Tâches de fond | expo-background-task (WorkManager, 15 min minimum) | Synchro horaire, calculs de nuit, récap du matin |
| Notifications | expo-notifications | Récap du matin, alertes |
| Coach IA | llama.rn (moteur local choisi au test de faisabilité du lot 4) | Faire tourner le petit modèle ouvert sur le téléphone |
| Import de fichier | expo-document-picker | Importer le fichier du modèle (une fois) |
| Tests des calculs | Jest (jest-expo) sur données fictives | Vérifier les règles sans lire le code |
| Architecture | Dossiers séparés : sources, domain (calculs), db, écrans | Ajouter une source sans casser le reste |

**Appareil cible** : Google Pixel 11 depuis le 15 décembre 2026 (avant : Samsung Galaxy S21 5G, 8 Go de RAM), Android 14 ou plus récent (Health Connect y est intégré au système). Installation de l'APK sur un nouveau téléphone : autoriser « Installer des applis inconnues » pour l'appli qui ouvre le fichier, puis reprendre les données par « Restaurer une sauvegarde » (le modèle du coach se réimporte, les autorisations se redonnent).

**Méthode de développement**

- Un fichier CLAUDE.md à la racine du projet (mes règles habituelles, adaptées aux données de santé), et ce cahier des charges copié dans docs/CAHIER\_DES\_CHARGES.md.
- Un lot = une branche git, livré sous forme d'APK que j'installe et teste sur mon téléphone.
- Les règles de calcul (section 5) sont couvertes par des tests automatiques sur des données fictives, pour vérifier les calculs sans avoir à lire le code.

**Performance et batterie** : synchro au plus une fois par heure, calculs lourds la nuit pendant la recharge, ouverture de l'app en moins de 2 secondes. Le modèle du coach n'est chargé en mémoire que sur l'onglet Coach ou pour un « Pourquoi ? », puis libéré ; aucune génération en arrière-plan.

## 7. Découpage en lots

Le MVP correspond au lot 1 : un récap du matin fiable, basé sur des données fusionnées et ma norme personnelle. Les alertes viennent ensuite, parce qu'elles ont besoin de 3 à 4 semaines d'historique pour être justes.

1. **Lot 0 – Preuve de faisabilité des données** (terminé) : lecture Health Connect, inventaire des types reçus par source, écran de diagnostic. Résultat : [RAPPORT_LOT_0.md](RAPPORT_LOT_0.md).
2. **Lot 1 – MVP : récap du matin** : normes personnelles, score de récupération, notification du matin avec une recommandation, saisie du poids et du ressenti. *Condition de passage : 4 semaines d'usage quotidien, calibration des normes terminée.*
3. **Lot 2 – Alertes, charge et nutrition** : moteur de règles, alertes proactives, charge aiguë / chronique, nutrition lue via Health Connect (Suivi macro), suivi des protéines. *Condition de passage : alertes jugées pertinentes, moins de 2 fausses alertes par semaine.*
4. **Lot 3 – Progression et corrélations** : zones cardiaques (temps en zone 2), saisie de la meilleure série des 3 exercices clés, 1RM estimé, composition corporelle, corrélations, suggestions d'autres sports faciles à pratiquer à Paris. Sans la Suunto (hors périmètre). *Condition de passage : lots 1 à 3 stables et utilisés au quotidien.*
5. **Lot 4 – Coach IA local** (F6) : d'abord un test de faisabilité (comparaison de 2 moteurs et de 2 ou 3 petits modèles sur le S21 : mémoire, vitesse, qualité en français, licence), résultat dans `docs/RAPPORT_LOT_4_MODELE.md` et choix du modèle ; puis installation du modèle par import manuel, résumé chiffré des données (seule source de chiffres du coach), garde-fous, bilan de la semaine, « Pourquoi ? » sur les alertes et les liens observés, questions libres. *Condition de passage : réponses jugées justes et utiles, aucun chiffre inventé, aucune formulation de diagnostic.*
6. **Lot 4.1 – Fiabilité** : stabiliser l'app pendant la calibration des normes, sans nouvelle fonctionnalité de calcul. Base de données qui attend quelques secondes au lieu d'échouer (« database is locked » quand la synchro du lancement et la tâche de fond tournent en même temps) et écritures qui ne se chevauchent jamais ; bouton « Ouvrir Zepp » sur l'onglet Aujourd'hui quand la nuit n'est pas encore arrivée dans Health Connect (il ouvre seulement l'app Zepp, sans appel réseau ; Aube relance sa synchro au retour ; absent si Zepp n'est pas installée) ; chiffres utilisés repliables sur la carte « Bilan de la semaine », comme dans les réponses du coach.
7. **Lot 5a – Collecter** : étiquettes de période (F7 : malade, blessure, voyage, vacances, autre) : les jours étiquetés sont exclus des normes, de la calibration, des liens observés et des suggestions, les alertes sont en pause, rappel au bout de 14 jours ; journal du matin (F8 : comportements de la veille, qui remplace la saisie du matin et devient une source des liens observés). Aucun nouveau calcul de recommandation.
8. **Lot 5a.1 – Écriture et relief** : textes affichés et mise en forme seulement (charte, glossaire et relief décrits dans DESIGN.md, section « Textes ») ; aucun changement de calcul, de seuil ni de donnée enregistrée. Seule exception : un champ facultatif « en phrase » pour les comportements (migration additive), utilisé par les liens observés. *Condition de passage : relecture de l'app écran par écran sur le téléphone, avec captures avant / après de l'accueil, d'une alerte, du journal et d'un lien observé.*
9. **Pause d'usage de 3 à 4 semaines** (depuis le 16 novembre 2026) :
   seuls sont permis la collecte, la mise en forme et les corrections de
   qualité recalculées sur tout l'historique ; aucun nouveau seuil ni
   nouvel affichage de résultat. Objectifs : calibration des normes
   terminée, vérification des conditions de passage des lots 2 et 3,
   captures avant / après du lot 5a.1.
10. **Lot 5b – Moteur d'analyses** (pendant la pause, en 4 étapes) :
    mesure et accélération de la synchro ; qualité des données (règle
    séances / activités, séances qui se chevauchent, nuits coupées,
    mesures aberrantes, séances sans fréquence cardiaque, ratio de charge
    en moyennes exponentielles, comportements calculés, avis sur les
    alertes) ; historique des alertes et du coach, relance du bilan ;
    moteur statistique en mode silencieux (valeurs de départ de
    docs/PREUVES.md).
11. **Lot 5c – Insights** (fin de la pause) : affichage des analyses qui
    ont assez de données (charge et fatigue, calories de maintien,
    validation du score, alcool et caféine à conditions égales),
    historique des découvertes, certitude en mots, ajustement des seuils
    d'alerte d'après les avis. Détaillé en F9 (section 4).
12. **Lot 5d – Collecte complémentaire** : temps d'écran du soir, note
    d'effort de chaque séance (notification environ 30 minutes après la
    fin), annulation des notifications par identifiant, charge combinant
    fréquence cardiaque et note d'effort. Détaillé en F10 (section 4).
    Fait (PR #27 à #30).
13. **Lot 5e – Expériences** : tests « avec / sans » tirés au sort (test
    de permutation) sur la caféine, l'alcool, le dernier repas, l'écran du
    soir et la séance intense tardive ; cible d'effort du jour. Détaillé en
    F11 (section 4).
14. **Lot 6 – Nutrition, nuit, corps et lumière** : répartition des
    protéines, préparation de la nuit (dette de sommeil, heure de coucher
    conseillée), temps d'écran du soir dans les liens, composition
    corporelle (poids et masse grasse en tendance, protocole de pesée,
    tour de taille mensuel), durée du jour et lever du soleil, notification
    « cible d'effort atteinte » (ajoutée le 18 décembre 2026). Détaillé en
    F12 (section 4).
    **Refonte des écrans** (validée le 21 décembre 2026, avant le lot 6b) :
    une décision par écran, le détail à un toucher ; aucune donnée retirée.
    Étape 1 : conseil unique (nuit et semaine), couleurs des tuiles
    accordées à leur texte. Étape 2 : accueil sur un écran (plan du jour ;
    dès 18 h, l'heure de coucher d'abord) et écrans « Ta nuit » et
    « Ton effort » (cible et charge). Étape 3 :
    Tendances et Sport. Étape 4 : Coach et Réglages (ouverts depuis
    l'accueil, 4 onglets en bas). Aucune nouvelle dépendance ni permission.
15. **Lot 6b – Apprendre de mes données** : prochaine expérience proposée, score de
    récupération ajusté à mon ressenti (dès 90 jours de journal),
    plusieurs habitudes analysées ensemble, récupération par type de
    séance. Détaillé en F13 (section 4).
16. **Lot 7 – Programme** : objectif et date, questionnaire, rétroplanning,
    suivi de la semaine, analyse des activités proches, ajustements ;
    correction des activités et import des séances Suunto. Détaillé en F14
    (section 4).
17. **Lot 8 – Cycles et bilans** (ancien lot 7 ; le plan de semaine et la
    semaine allégée sont passés dans F14). Première partie : bilans
    sportifs de la semaine, du mois, du trimestre et de l'année, progrès
    par activité et suivi de leurs actions, détaillés en F15 (section 4).
    Reportés le 27 décembre 2026, hors du lot 8 : rapport mensuel en PDF (il demande un composant de plus, et le
    bilan du mois se lit à l'écran) et prévision de la VFC du lendemain (elle réutilisera les calculs du
    lot 6b, pas avant mars 2027). Ensuite, dans le lot 8 : changements de fond (FC au repos, VFC et durée du sommeil :
    moyenne des 3 dernières semaines comparée aux 8 précédentes, signalée
    seulement si l'écart est net et régulier ; dans le rapport mensuel et
    dans Tendances ; le poids reste au lot 6), suivi des actions du bilan
    (ajouté le 16 décembre 2026 : le bilan suivant dit si les 2 actions de
    la semaine passée ont été suivies et si la rubrique visée a bougé ;
    l'app vérifie d'après la rubrique visée par chaque action, jamais
    d'après le texte écrit par le modèle, et le coach ne fait que le dire ;
    une semaine en période particulière n'est jamais comptée comme un
    échec).
18. **Lot 9 – Activités précisées et remplacement de séance** : zone travaillée (haut, bas, complet), remplacement
    d'une séance par une autre activité et rééquilibrage de la semaine. Détaillé en F16 (section 4). Après le test
    et la fusion du lot 8 ; documents et maquettes d'abord.

19. **Lot 10 – Sauvegarde automatique et notifications** (plan validé le 29 décembre 2026) : sauvegarde
    hebdomadaire dans un dossier choisi, nouvelles notifications et deux phrases de plus au récap. Détaillé
    en F17 (section 4). Documents et maquettes d'abord.
20. **Lot 11 – Gêne et prochains jours** (plan validé le 29 décembre 2026) : suivi d'une gêne dans le
    journal du matin, prise en compte par le programme ; effet du repos ou d'une séance sur la charge des
    prochains jours. Détaillé en F18 (section 4).

21. **Lot 12 – Programme au quotidien** (plan proposé le 30 décembre 2026) : ajouter une séance, séance du
    jour selon la forme, charges prévues dans « Ta séance », séance du jour dans le récap. Détaillé en F19.

**Corrections hors lot** (16 décembre 2026, avant la condition de passage du lot 5e) : ouverture pendant une synchro déjà en cours (section 4, F5), une seule lecture des séances et de leur FC dans l'onglet Sport, nombre de repas regroupés (F12, avancé du lot 6). Le 18 décembre 2026, coach (F6) : une question sur une notion que l'app ne calcule pas encore (dette de sommeil) reçoit une réponse de l'app, sans le modèle, avec les chiffres du sommeil ; une réponse à une question ou à un « Pourquoi ? » sans ligne « Action : » est refusée (nouvel essai, puis conseil de repli) ; « sommeil stable » ou « pas de dette » sont refusés quand le sommeil est sous la durée visée ; le « Oui » ou « Non » de tête est retiré quand la question n'attend ni oui ni non ; les chiffres utilisés s'affichent ouverts quand la question demande une valeur (« combien », « quelle est »). Le 22 décembre 2026, toutes les questions proposées par l’app, et les questions tapées de même sens, reçoivent une réponse écrite par l’app, sans le modèle, choisie d’après les verdicts du moment (textes relus : `docs/COACH_REPONSES.md`). Les autres questions tapées restent au modèle, qui reçoit une courte fiche par sujet ; s’il échoue, l’app affiche la réponse écrite la plus proche. Pendant une période « Malade » ou « Blessure », aucune réponse ne pousse à s’entraîner davantage. Coach (F6), décembre 2026 : le texte n'apparaît qu'une fois validé (plus de brouillon affiché puis effacé), et le bilan garde la synthèse du modèle quand seules ses actions sont refusées (actions de l'app à la place).

**En mars 2027 au plus tôt** : score de récupération ajusté à mon ressenti (lot 6b, étape 3) et prévision de la VFC du lendemain.

**Plus tard** (backlog : non planifié, à cadrer avant tout développement) : courbe d'énergie de la journée avec heure d'entraînement idéale ; séries par muscle et par semaine ; mes propres exercices de force ; stress de fond sur un mois ; rapport mensuel en PDF.

**Écartés** : voir la liste « Points écartés » de la section 8.

Chaque lot est livré sous forme d'APK utilisable seul. On ne passe au suivant que si la condition de passage est remplie. Le lot 5a est détaillé (F7, F8, section 5 ; aucune nouvelle permission). Le lot 5b est détaillé (sections 3, 4 F5, 5 et 8), les lots 5c et 5d le sont en F9 et F10 (validés le 2 décembre 2026), le lot 5e en F11 (validé le 9 décembre 2026), le lot 6 en F12 (cadré le 11 décembre 2026), le lot 6b en F13 (cadré le 22 décembre 2026). Le lot 7 sera détaillé (fonctionnalités, règles de calcul, permissions) dans ce cahier avant leur développement.

**Révision après le lot 0** : faite. Ce cahier intègre les constats du lot 0 (sections 2, 3 et 8). Les deux points bloquants pour le lot 1 (valeur par nuit, source du poids) sont tranchés.

## 8. Risques, points ouverts et prochaines étapes

Le risque HRV est levé : Zepp transmet la HRV. La Suunto, absente de Health Connect, passe par l'import de fichiers FIT (F14). Le point d'attention reste la façon de résumer les nombreuses mesures quotidiennes de HRV et de FC au repos.

| Risque | Impact | Parade |
| --- | --- | --- |
| HRV et FC au repos en nombreuses mesures par jour | Valeurs du matin instables, normes faussées | Une valeur par nuit (règle validée, section 3) |
| Suunto absente de Health Connect | Pas de GPS, de distance ni d'allure | Import manuel du fichier FIT (F14) ; sinon course suivie par la FC du Helio Strap (zones cardiaques). Si une appli passerelle (Health Sync ou FitnessSyncer) écrit un jour les séances Suunto dans Health Connect, elles seront lues comme une source de plus |
| Doublons ou trous de synchro | Charge et sommeil faux | Règles de fusion (section 3) et écran de diagnostic |
| Pas de charges ni de répétitions dans les données de musculation | Progression en force invisible | Saisie rapide des exercices clés (F3) |
| Seuils mal calibrés | Trop d'alertes, que je finis par ignorer | Calibration de 3 à 4 semaines, plafond de 2 alertes par jour, seuils réglables |
| Repas absents de Health Connect (Suivi macro non synchronisé, permission retirée) | Protéines et calories sous-estimées, fausses alertes | Jour sans repas affiché « aucune donnée » au lieu de 0, pas d'alerte protéines ce jour-là |
| Modèle du coach trop lent ou trop gourmand en mémoire sur le S21 | Coach inutilisable, app qui ferme | Test de faisabilité avant tout développement (lot 4) ; modèle chargé seulement à l'usage puis libéré |
| Le coach invente un chiffre | Conseil faux, perte de confiance | Le coach ne calcule rien : chaque nombre de la réponse est vérifié dans les données fournies, sinon nouvelle génération puis message de repli |
| Une réponse ressemble à un avis médical | Fausse réassurance ou inquiétude | Consignes du coach (aucun diagnostic) et mention permanente « Ce n'est pas un avis médical » |
| Fichier du modèle corrompu ou erroné | Coach qui plante ou répond mal | Vérification de la taille et de l'empreinte SHA-256 à l'import |
| Oubli de fermer une période | Normes amputées de jours normaux, alertes muettes trop longtemps | Bandeau permanent sur l'accueil avec « Terminer la période » ; notification au bout de 14 jours ; dates modifiables après coup (Mes périodes) |
| Journal du matin non rempli | Trous dans les analyses de comportements | Un jour sans journal compte comme « inconnu », jamais comme « non » ; rappel dans le récap du matin ; corrections possibles sur les 7 derniers jours |
| Faux liens quand on teste beaucoup de comportements | Conseils fondés sur le hasard | Seuil plus strict pour les comportements (lien au moins modéré, même sens sur les deux moitiés avec au moins 3 jours « oui » et 3 « non » dans chaque moitié) ; 3 liens affichés au plus ; rappel « Un lien observé n'est pas une preuve de cause » |

**Points ouverts**

- [x] Quels types de données arrivent réellement dans Health Connect depuis Suunto et Zepp ? (lot 0 : tout depuis Zepp sauf VO2max, rien depuis la Suunto, voir [RAPPORT_LOT_0.md](RAPPORT_LOT_0.md))
- [x] Plan B pour la Suunto : import manuel des fichiers FIT (F14, décision du 26 décembre 2026)
- [x] Voie d'accès aux séances Suunto : fichier FIT exporté à la main (F14)
- [ ] Connexion directe Suunto → Health Connect sur le téléphone actuel : à retester
- [x] HRV et FC au repos : règle « une valeur par nuit » validée (voir section 3 et décisions)
- [x] Poids : saisie manuelle prioritaire, Zepp en secours (voir section 3 et décisions)
- [x] VO2max (aucune source) : retirée du cahier des charges, comme l'allure à FC donnée (voir décisions)
- [x] Cibles personnelles : poids visé, protéines en g/kg, nombre de séances par semaine : saisies dans l'app (Réglages > Mes cibles), volontairement absentes du dépôt public
- [x] Exercices de musculation clés à suivre : squat, développé couché, soulevé de terre (voir décisions)
- [x] Nutrition : Suivi macro écrit les repas dans Health Connect (vérifié), plus besoin d'export JSON
- [x] **Contrôle qualité des données Zepp** (traité au lot 5b, étape 2 : séances fusionnées, nuits réunies, mesures écartées, charges estimées, repas de Suivi macro seulement ; noté le 16 novembre 2026) : vérifier ce que Zepp écrit réellement dans Health Connect, sur mes enregistrements (export CSV de l'app). Exemples à analyser : deux séances de même durée le même jour (vraies séances ou doublon / erreur de mesure de Zepp ?), nombreuses activités courtes détectées automatiquement (environ 100 en 28 jours), séances arrivées sans fréquence cardiaque. L'analyse se fait sur l'ordinateur, hors du dépôt ; le rapport ne garde que des comptages et des dates, jamais de valeurs. Selon le résultat : règles de nettoyage (section 3) et contrôles affichés dans « Contrôle des données ».

**Décisions prises**

- Le Helio Strap est porté en permanence : il devient la source de référence pour le sommeil, la HRV, la FC au repos, les pas et la FC des séances, lu via Health Connect.
- Suunto (décision d'origine, **remplacée le 26 décembre 2026** par l'import manuel des fichiers FIT, F14) : pas de Health Connect, abandonnée, hors périmètre. Si un jour une appli passerelle (Health Sync ou FitnessSyncer) écrit les séances Suunto dans Health Connect, elles seront lues comme une source de plus, sans autre changement que la table de fusion (section 3).
- Course : suivie sans GPS, par la FC du Helio Strap (durée, zones cardiaques, temps en zone 2). L'allure à FC donnée et la VO2max sont retirées (aucune source). Avec un fichier Suunto (F14), l'allure et la montée reviennent comme repères à surveiller ; la VO2max reste retirée.
- Musculation : 5 exercices clés suivis (squat, développé couché, soulevé de terre ; presse à cuisses et hip thrust ajoutés le 30 décembre 2026, avec plusieurs séries par exercice). Après chaque séance de musculation, saisie des séries (charge × répétitions). 1RM estimé par la formule d'Epley sur la meilleure série. Les deux nouveaux exercices peuvent être visés par le programme Force, avec la même hausse visée (repère non vérifié pour eux).
- Suggestions d'autres sports : elles comblent mes manques (endurance douce, mobilité…) et sont faciles à pratiquer à Paris. Le manque d'endurance douce se juge sur la zone 2 des 7 derniers jours glissants (et non depuis le lundi), pour éviter une suggestion systématique en début de semaine.
- Nutrition : lue dans Health Connect, app d'origine Suivi macro. L'import du fichier JSON est abandonné.
- Poids : la saisie manuelle dans l'app fait foi ; une valeur Zepp (Health Connect) n'est retenue que les jours sans saisie.
- HRV : une valeur par nuit, moyenne (sur le logarithme) des mesures du sommeil principal. FC au repos : moyenne des 5 valeurs les plus basses du sommeil principal. Sans sommeil enregistré : « non calculable ».
- Design : style sombre inspiré de Whoop, maquettes du lot 1 validées.
- Coach IA (lot 4) : 100 % local, sur le Galaxy S21 (pas de Gemini Nano) avec un petit modèle ouvert (environ 1 à 1,5 milliard de paramètres, quantifié), installé par import manuel du fichier. L'APK de production reste sans permission Internet. Le coach ne calcule rien, ne pose aucun diagnostic et dit quand il ne sait pas. Usages : bilan de la semaine, « Pourquoi ? », questions libres encadrées ; plan de semaine reporté.
- Coach IA, choix du modèle et partage des rôles (lot 4, 15 novembre 2026) : LFM2.5 1.2B avec llama.rn (voir [RAPPORT_LOT_4_MODELE.md](RAPPORT_LOT_4_MODELE.md)), et Luth-LFM2 1.2B (version française) accepté aussi ; un seul installé à la fois, interchangeables. Un modèle de cette taille déforme les verdicts même avec des consignes strictes : l'app écrit donc le constat chiffré et le modèle seulement l'explication et l'action, sans chiffre. Le bilan de la semaine est généré à l'ouverture de l'onglet Coach (et non de l'app), pour ne charger le modèle que là.
- Séances courtes (15 novembre 2026, remplacée le 18 novembre par la décision « Séances et activités », appliquée à l'étape 2 du lot 5b) : le Helio Strap enregistre toutes les activités détectées (marche rapide de quelques minutes…). Seules les séances d'au moins 20 minutes comptent dans les calculs (séances de la semaine, charge, zones, liens observés, suggestions) ; la musculation compte toujours. Seuil réglable dans `settings.ts`.
- Charge et fréquence cardiaque des séances (16 novembre 2026) : la charge affichait +300 % parce que la fréquence cardiaque de la plupart des séances n'avait pas été gardée à la synchro (séance arrivée après les mesures). Corrections : (1) rattrapage à chaque synchro : une séance comptée des 28 derniers jours sans aucune mesure est relue dans Health Connect sur sa durée ; (2) charge « non fiable » quand plus d'une séance comptée sur 4 (28 derniers jours) n'a pas assez de fréquence cardiaque : ni pourcentage, ni pastille, ni alerte de charge ; (3) carte « Charge : séances des 28 derniers jours » dans « Contrôle des données » (points ou raison du rejet de chaque séance). Seuil réglable dans `settings.ts`.
- Séances et activités (18 novembre 2026, remplace la règle des 20 minutes) : une activité = tout ce que le bracelet enregistre ; toutes les activités comptent dans les zones et la charge. Une séance = une activité d'au moins 45 minutes, ou une séance de musculation quelle que soit sa durée ; seules les séances comptent dans le nombre de séances de la semaine, les jours d'entraînement des liens observés et les suggestions. Exception (1er décembre 2026) : une activité de mobilité, de yoga ou d'étirements comble le manque de mobilité des suggestions quelle que soit sa durée. Charge non fiable quand plus d'un quart des minutes d'activité des 28 derniers jours manque de fréquence cardiaque.
- Référentiel des preuves (24 novembre 2026) : docs/PREUVES.md fixe la liste fermée des liens testés, leurs valeurs de départ et les garde-fous de plausibilité. Un lien absent du référentiel n'est jamais testé.

**Points écartés**

- Widget d'écran d'accueil, âge biologique, réveil intelligent.
- Météo et pollution (demandent Internet, or l'APK de production n'a pas cette permission).
- Effort et charge calculés par Zepp (absents de Health Connect).
- Indicateurs de la balance autres que poids et masse grasse.
- Agenda comme indicateur de stress.
- Évaluation du mouvement et des muscles par Zepp (à confirmer par l'inventaire).
- Réseau de neurones ou entraînement du coach (trop peu de données).

**Prochaines étapes**

1. ~~Rédiger DESIGN.md à partir des maquettes du lot 1.~~ Fait.
2. ~~Lot 1 : récap du matin.~~ Fait (PR #5).
3. ~~Lot 2 : alertes, charge et nutrition.~~ Fait (PR #8).
4. ~~Lot 3 : progression et corrélations.~~ Fait (PR #11).
5. ~~Lot 4 : coach IA local.~~ Fait (PR #14).
6. ~~Lot 4.1 : fiabilité.~~ Fait (PR #16). Les trois « idées pour plus tard » notées à la fin du lot 4 y sont intégrées (section 7).
7. ~~Lot 5a : collecter (F7, F8 ; règles en section 5).~~ Fait (PR #17).
8. ~~Lot 5a.1 : écriture et relief (textes et mise en forme, section 7).~~ Fait (PR #19). Pause d'usage en cours depuis le 16 novembre 2026 (section 7).
9. ~~Lot 5b : moteur d'analyses, en 4 étapes (section 7).~~ Fait (PR #22 à #25).
10. ~~Lot 5d : collecte complémentaire (F10), en 4 étapes.~~ Fait (PR #27 à #30). Fait pendant la pause, avant le lot 5c.
11. ~~Lot 5c : insights (F9), après la fin de la pause (au plus tôt le 7 décembre 2026) et la relecture des résultats réels.~~ Fait (PR #32 à #35). Condition de passage vérifiée le 8 décembre 2026 : cartes cohérentes avec Contrôle des données, ajustement testé sur l'alerte HRV basse (« Ajuster » puis « Rétablir l'ancien seuil »).
12. Lot 5e : expériences et cible d'effort (F11), en 5 étapes. Code terminé (PR #37 à #43) ; condition de passage à vérifier à l'usage.
13. Lot 6 : nutrition, nuit, corps et lumière (F12), en 6 étapes. Étape 0 (documents) le 11 décembre 2026 ; développement après la condition de passage du lot 5e.
