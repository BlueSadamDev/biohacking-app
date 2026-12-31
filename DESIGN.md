# DESIGN.md – Aube

Référence visuelle : les maquettes du lot 1 et la rangée « Aube · identité » du canevas de maquettes. Ce fichier en fixe les règles pour le code. En cas de doute, il fait foi ; s'il doit changer, le modifier ici d'abord.

## Identité
- **Nom affiché** : « Aube » (dans `app.json` : `name`). Le mot-symbole s'écrit en minuscules : **aube**, Space Grotesk 600, espacement des lettres 0,04 em, couleur `text`.
- **Logo (monogramme)** : un « A » en trait épais blanc (`text`), extrémités et angle arrondis, dont la barre horizontale est un horizon ambre (`#F5B83D`) surmonté d'un petit demi-soleil ambre. Dessin de référence (viewBox 0 0 120 120) :
  - jambages : chemin `M24 98 L60 18 L96 98`, trait 12, bouts et jointures arrondis ;
  - soleil : demi-disque de rayon 12 centré en (60, 70) ;
  - horizon : rectangle 48 × 6 en (36, 72), coins arrondis 3.
  - En petit (≤ 48 px) : retirer le soleil, épaissir le trait à 14 et l'horizon à 8 (rectangle 52 × 8 en (34, 70)).
- **Icône Android** : logo centré sur fond `bg` (`#0B0F14`), icône adaptative (avant-plan = logo, arrière-plan = `bg`), le logo occupant environ 60 % de la zone sûre. Générer les fichiers à partir d'un SVG unique rangé dans `assets/brand/`.
- **Écran de démarrage** : fond `bg`, logo 132 px centré, « aube » en 44 px dessous, puis « Ton récap du matin » (15 px, `textMuted`). En bas : barre de progression fine (160 × 4 px) et « Synchronisation de ta nuit… » pendant la synchro Health Connect du lancement.
- **En-tête de l'accueil** : petit logo (18 px, version simplifiée) + « aube » (15 px) + « · date du jour » courte (« Dim. 14 déc. », pour ne jamais être coupée) en `textMuted`, sans titre dessous depuis la refonte de décembre 2026 : l'information principale vient tout de suite.
- L'ambre du logo est le seul usage non sémantique de `mid` : on ne l'utilise pas ailleurs comme couleur décorative.

## Principes
- **Sombre, sobre, orienté données** : fond presque noir, cartes anthracite, peu de couleurs. Inspiration Whoop pour l'ambiance, sans reprendre ses éléments propres (logo, noms, icônes).
- **Une information principale par écran** (sur l'accueil : le score de récupération), le reste en cartes secondaires.
- **La couleur porte un sens, jamais seule** : chaque couleur d'état est accompagnée d'un libellé texte (« En forme », « reçue », « absente »…).
- **Pas d'emoji, pas de dégradés décoratifs, pas d'ombres.** Icônes en trait fin (2 px), couleur du texte.
- Thème sombre uniquement.

## Couleurs (tokens)

| Token | Valeur | Usage |
| --- | --- | --- |
| `bg` | `#0B0F14` | Fond de tous les écrans |
| `surface` | `#151B23` | Cartes, champs secondaires, boutons ronds |
| `surfaceAlt` | `#1C2430` | Piste vide de l'anneau, séparateurs |
| `track` | `#232C38` | Fond des jauges, onglet sélectionné |
| `border` | `#2B3644` | Bordures de champs et de boutons secondaires |
| `text` | `#F2F5F8` | Texte principal, bouton principal (fond) |
| `textMuted` | `#9AA6B4` | Libellés, textes secondaires |
| `textSoft` | `#C9D2DC` | Texte secondaire sur fond teinté |
| `good` | `#3DDC97` | Récupération bonne (score ≥ 67), donnée reçue, valeur favorable |
| `mid` | `#F5B83D` | Récupération moyenne (34–66), à confirmer, valeur sous la plage |
| `low` | `#FF7A6B` | Récupération faible (≤ 33), donnée absente |
| `info` | `#4DA3FF` | Charge d'entraînement, calibration, liens (`#7DB8FF` pour le texte) |

Teintes d'état : la couleur à 14 % d'opacité (`rgba(…, 0.14)`) pour les fonds de pastilles et de la carte « Recommandation du jour ».
Contraste : tout texte doit atteindre 4,5:1 sur son fond (les valeurs ci-dessus le respectent sur `bg` et `surface`).

## Typographie
- **Space Grotesk** (500/600/700) : titres d'écran, chiffres (score, valeurs des indicateurs).
- **Inter** (400/500/600) : tout le reste.
- Polices chargées localement avec `expo-font` (fichiers dans `assets/fonts/`), jamais depuis Internet (l'APK de production n'a pas la permission Internet).

| Rôle | Police | Taille / graisse |
| --- | --- | --- |
| Score de récupération | Space Grotesk | 56 / 700 (« % » en 24, `textMuted`) |
| Valeur principale d'un détail | Space Grotesk | 48 / 700 |
| Titre d'écran | Space Grotesk | 20–22 / 600 |
| Valeur d'indicateur (tuile) | Space Grotesk | 22 / 600 (unité en 13, `textMuted`) |
| Texte important (recommandation) | Inter | 16 / 600 |
| Constat d'une carte (style « constat », lot 5a.1) | Inter | 16 / 500, interligne 22 |
| Passage en relief dans une phrase (lot 5a.1) | chiffre : Space Grotesk ; action : Inter | 600, couleur `text`, taille de la phrase |
| Texte courant | Inter | 13–15 / 400 |
| Libellé de section | Inter | 12 / 500, MAJUSCULES, espacement 0,08 em, `textMuted` |
| Petites mentions | Inter | 11–12 / 400 |

## Espacements et formes
- Marges d'écran : 20 px. Espacement entre blocs : 16–18 px. Grilles de tuiles : 10 px.
- Rayons : cartes 16 px, tuiles 14 px, champs et boutons 12–14 px, pastilles 999 px (pilule), boutons ronds 22 px (44 × 44).
- **Cibles tactiles ≥ 44 px** (boutons, notes 1–5, onglets).

## Composants
- **Anneau de récupération** : trois tailles, 196 px (trait 14), 132 px (trait 11, accueil du jour) et 72 px (trait 7, accueil du soir, sans libellé ni unité), piste `surfaceAlt`, arc dans la couleur d'état proportionnel au score. Au centre : score + « Récupération ». Dessous : pastille d'état (fond teinté, texte coloré, 14/600).
- **Carte « Recommandation du jour »** (remplacée par le bloc du jour, voir « Refonte des écrans ») : fond teinté de la couleur d'état, bordure 1 px de la couleur d'état, libellé de section dans la couleur d'état, phrase d'action en 16/600, justification courte en `textSoft`.
- **Tuile d'indicateur** : carte `surface`, libellé / valeur / écart à la norme (couleur `good` si favorable, `textMuted` si neutre, `mid` si défavorable). La couleur suit le texte affiché, avec la règle des graphiques, et non l'effet sur le score (décembre 2026, voir « Refonte des écrans »). Une tuile cliquable ouvre l'écran détail.
- **Jauge** (charge, calibration) : hauteur 8 px, piste `track`, remplissage `info`, bornes en 11 px `textMuted`.
- **Bouton principal** : fond `text`, texte `bg`, 52 px de haut, 15/600. Après validation : fond `good` + « Enregistré ✓ ».
- **Bouton secondaire** : contour `border`, fond transparent, texte `text`.
- **Sélecteur 1 à 5** : 5 boutons égaux de 44 px ; sélectionné = fond `text` / texte `bg` ; sinon contour `border`.
- **Onglets de période (7 j / 30 j / 90 j)** : groupe sur fond `surface`, onglet actif fond `track`.
- **Graphique de tendance** : barres arrondies en haut, `#5C6B7E` par défaut, `mid` pour les valeurs sous la plage, dernière barre (aujourd'hui) en `good` ; plage normale en bande `info` à 10 % avec bords pointillés.
- **Barre de navigation** : 72 px, 5 onglets (Aujourd'hui, Tendances, Sport, Programme, Coach), icône + libellé 11 px, actif en `text`, inactifs en `#8B97A6`. Libellés à taille fixe (ils ne suivent pas la police agrandie du téléphone, pour ne jamais être coupés).
- **Barre d'état** (décembre 2026) : bande de fond `bg` fixe en haut de chaque écran, de la hauteur de la zone sûre ; le contenu défile dessous sans se superposer à l'heure et aux icônes.
- **Synchro en cours** (décembre 2026) : petite pastille centrée en bas de l'écran, au-dessus de la barre de navigation (fond `surfaceAlt`, bordure `border`, petit indicateur + « Synchro en cours… » en 12 px `textMuted`), sur l'accueil, Tendances, Sport et Sources. Le gros rond blanc de rafraîchissement n'apparaît plus qu'après un geste « tirer vers le bas ». Pendant la synchro, les cartes Charge de la semaine, Cible d'effort du jour et Nutrition d'hier affichent « Mise à jour… » (12 px, `textMuted`) à droite de leur titre (à la place de « via Suivi macro » pour la nutrition) : leurs chiffres peuvent encore changer.

## Écrans du lot 1
0. **Démarrage** : voir « Identité ».
1. **Accueil – récap du matin** : en-tête aube + date, titre, accès au diagnostic (bouton rond), anneau + pastille, carte Recommandation, 3 tuiles (HRV, FC au repos, Sommeil), jauge de charge 7 j / 28 j, bouton « Saisir poids et ressenti », navigation.
2. **Détail d'un indicateur** (HRV d'abord, même gabarit pour FC au repos et sommeil) : retour, valeur + pastille d'état + moyenne 7 j, onglets de période, graphique avec plage normale et légende, carte « Ce qui fait ton score de récupération » (contributions +, =, −).
3. **Saisie du matin** : poids (champ numérique, kg), ressentis Énergie / Courbatures / Humeur (1 à 5), note libre facultative, bouton Enregistrer.
4. **Sources de données** : calibration des normes (jauge « n / 28 jours »), carte Helio Strap (dernière synchro, types reçus), carte Suunto (bouton « Importer de Suunto », lot 7), poids et Suivi macro (via Health Connect), bouton « Synchroniser maintenant ».

## Écrans du lot 2

### Nouveaux composants
- **Bouton Alertes (en-tête de l'accueil)** : rond 44 × 44, fond `surface`,
  icône cloche en trait. Pastille de 9 px en haut à droite, couleur du
  niveau de la dernière alerte non lue (`mid` ou `low`), absente s'il n'y
  en a pas. aria-label : « Alertes : n nouvelles ».
- **Carte alerte du jour** (accueil) : fond `surface`, rayon 14, point de
  8 px de la couleur du niveau, puis « Alerte · <thème> » (12/600, couleur
  du niveau), titre (14/600), constat en une ligne (13, `textMuted`),
  chevron à droite. Toute la carte ouvre l'historique.
- **Carte alerte (historique)** : fond `surface`, rayon 16. Ligne 1 :
  « <niveau> · <thème> » (12/600, couleur du niveau) et la date à droite.
  Puis titre (15/600), « Constat · … » et « Cause probable · … »
  (13, libellés en `textMuted`, texte en `textSoft`), et l'action en
  13/600 `text`.
- **Niveaux d'alerte** : « À surveiller » = `mid`, « Important » = `low`.
  Toujours écrits en toutes lettres.
- **Filtres** (pastilles) : hauteur 36, rayon pilule. Actif : fond `text`,
  texte `bg`. Inactif : contour `border`, texte `textSoft`.
- **Barre de progression nutrition** : comme la jauge, couleur selon la
  cible : `good` si atteinte (au moins 90 % de la cible), `mid` si en
  dessous, avec une ligne d'état sous la barre (« Dans la cible »,
  « Sous la cible · n jours sur 7 cette semaine »). Calories (depuis le
  16 novembre 2026) : la cible est un plafond. `good` à la cible ou en
  dessous (« Dans ta cible (177 kcal de marge) »), `mid` au-dessus, même de
  peu (« Au-dessus de ta cible : *+177 kcal* »).
- **Ligne de réglage** : hauteur minimale 52, libellé à gauche (14),
  valeur à droite : champ numérique 96 × 40 (contour `border`, fond `bg`,
  aligné à droite) suivi de l'unité (13, `textMuted`), ou valeur en
  Space Grotesk 15/600. Séparateur 1 px `surfaceAlt` entre les lignes,
  lignes regroupées dans une carte `surface` de rayon 16, titre de groupe
  en libellé de section au-dessus.
- **Interrupteur** : 52 × 32, rayon 16, bouton rond de 24 px `text` ;
  activé = piste `good`, bouton à droite ; désactivé = piste `border`.
  role="switch" et aria-checked.

### Accueil (lot 2)
*Remplacé sur l'accueil par la refonte de décembre 2026, étape 2 (voir « Refonte des écrans »).*

L'écran défile. Ordre : en-tête (aube + date, bouton Alertes) → anneau et
pastille → Recommandation du jour → carte alerte du jour (seulement s'il
y en a une, et jamais pendant la calibration) → 3 tuiles de la nuit →
jauge de charge 7 j / 28 j (texte d'état coloré : `good` équilibrée,
`mid` en hausse ou sous-charge, `low` au-dessus de 1,5) → carte
« Nutrition d'hier » (protéines puis calories avec leurs barres, puis
glucides, lipides et nombre de repas en petit ; mention « via Suivi
macro » en haut à droite) → bouton « Saisir poids et ressenti » →
navigation.
Le bouton Alertes remplace le bouton rond du diagnostic du lot 1 : le
diagnostic s'ouvre depuis l'écran Sources. La carte alerte du jour écrit
aussi le niveau en toutes lettres après le thème (« Alerte · Charge ·
Important »), pour que la couleur ne porte jamais seule le sens.

### Historique des alertes
Retour + titre « Alertes », filtres Toutes / Récupération / Charge /
Nutrition, liste des cartes alerte de la plus récente à la plus ancienne.
En bas, centré (12, `textMuted`) : « Au plus 2 alertes par jour · silence
de <plage> » et « Ces alertes ne remplacent pas un avis médical. »
Pendant la calibration, un message unique à la place de la liste :
« Les alertes s'activeront après 28 jours de données (n / 28). »

### Réglages
Accessible par l'onglet Réglages. Groupes, dans l'ordre :
1. **Mes cibles** : poids visé (kg, vide = « à définir »), protéines
   (g/kg, défaut 1,8), calories par jour (kcal), séances par semaine,
   zone 2 par semaine (min, défaut 120 ; ajoutée au lot 3).
   Sous le groupe : « Soit <n> g de protéines par jour avec ton poids
   actuel (moyenne 7 j). »
2. **Profil cardiaque** : année de naissance (sert à estimer la FC max),
   sexe (pastilles Homme / Femme, « à définir » par défaut ; choisit le
   coefficient du calcul de charge), FC max (bpm), estimée par défaut
   (l'estimation s'affiche en indication dans le champ vide). Sous le
   groupe : « Sert au calcul de la charge. Laisse la valeur estimée si tu
   ne connais pas la tienne. »
3. **Notifications** : heure du récap (défaut 7:30), plage silencieuse
   (défaut 22:00 – 7:00), interrupteur « Alertes ». Les heures se règlent
   avec des boutons − et + de 44 px de part et d'autre de la valeur
   (pas de 15 min pour le récap, 30 min pour la plage silencieuse).
   Les autorisations (notifications, lecture en arrière-plan) restent
   sur l'écran Sources.
4. **Données** : « Sources de données » (ouvre l'écran Sources),
   « Exporter mes données (CSV) », « Restaurer une sauvegarde »
   (décembre 2026 : message d'explication, choix des fichiers de la
   sauvegarde dans le sélecteur de fichiers (menu ⋮ > « Tout sélectionner »),
   contrôle de tous les fichiers, puis
   confirmation qui nomme la date de la sauvegarde et dit que les données
   actuelles seront remplacées ; message de résultat sous les boutons),
   « Effacer toutes les données » en `low` avec une confirmation obligatoire.

## Écrans du lot 3

### Nouveaux composants
- **Barre des zones cardiaques** : barre empilée de 12 px, rayon 6, 2 px
  entre les segments, largeur de chaque segment = part du temps.
  Couleurs : Z1 `#5C6B7E`, Z2 `info`, Z3 `mid`, Z4-5 `low`. Légende en
  dessous sur 4 colonnes (11 px, `textMuted`, Z2 en `#7DB8FF`), puis une
  ligne d'état : « Zone 2 : <n> min sur <cible> min visées » en `good` si
  la cible est atteinte, sinon `mid`.
- **Ligne d'exercice (force)** : hauteur minimale 52, séparateur
  `surfaceAlt` au-dessus. À gauche : nom (14/600) et tendance (12 ;
  `good` si en hausse, `mid` si stable depuis 6 semaines, `textMuted`
  sinon). Au centre : mini-barres des 12 dernières semaines (largeur 5,
  hauteur 8 à 32 px, `#5C6B7E`, la dernière dans la couleur de la
  tendance). À droite : 1RM estimé en Space Grotesk 20/600 + « kg ».
- **Sélecteur − / +** : champ de 48 px de haut, contour `border`, fond
  `bg`, rayon 12 ; boutons − et + de 44 × 44 de part et d'autre de la
  valeur (Space Grotesk 17/600 + unité 12 `textMuted`). Pas de 2,5 kg
  pour la charge, de 1 pour les répétitions (1 à 12). Chaque bouton a un
  aria-label (« Plus 2,5 kg »…).
- **Carte suggestion** : fond `info` à 10 %, bordure 1 px `info`, rayon 16.
  Libellé « À essayer cette semaine » (12/600, `#7DB8FF`, majuscules),
  proposition en 16/600, puis le manque comblé et où le faire à Paris
  (13, `textSoft`), puis éventuellement un second manque en 12 `textMuted`.
- **Carte lien observé** : fond `surface`, rayon 16. Ligne 1 :
  « Lien fort | modéré | faible » (12/600) et « <n> jours comparés »
  (12, `textMuted`). Couleur du libellé et de la barre mise en avant :
  `good` si le lien est favorable, `mid` s'il est défavorable, `info` si
  le lien est faible. Puis la phrase (15/600), deux barres de comparaison
  (situation de référence en `#5C6B7E`, situation étudiée dans la
  couleur du lien, valeurs à droite), puis l'action conseillée (13,
  `textSoft`).

### Sport (onglet Sport)
L'écran défile. Ordre : « Semaine du … au … » + titre « Ta progression » →
carte « Cette semaine » (séances faites / cible, temps d'activité, charge
7 j / 28 j, puis barre des zones cardiaques) → carte « Force · 1RM estimé »
(3 lignes d'exercice : squat, développé couché, soulevé de terre ;
« sur 12 semaines ») → carte « Composition corporelle » (poids moyen 7 j
en Space Grotesk 28/600, tendance en kg/semaine, courbe du poids lissé
avec la cible en pointillé, puis une phrase d'interprétation) → carte
suggestion → bouton « Saisir ma séance de musculation » → navigation.
Chargement (décembre 2026) : à la première ouverture, petit indicateur +
« Chargement de tes séances… » (`textMuted`) à la place des cartes ; ensuite,
tant que l'app reste ouverte, les dernières cartes s'affichent tout de suite
et sont remplacées par la relecture.

### Saisie de séance de musculation
Retour + titre « Ta séance » + « Tes séries, exercice par exercice ».
Carte de la séance détectée (type, durée, date, « détectée par le Helio
Strap », FC moyenne). Puis une carte par exercice clé (squat, développé
couché, soulevé de terre, presse à cuisses, hip thrust) : nom et bouton
« Je l’ai fait ». Tant qu’il n’est pas touché, la carte reste à 60 %
d’opacité, sans saisie : rien n’est supposé fait. Ouverte : « Série <n> »
(avec « Retirer » dès la deuxième), sélecteurs charge et répétitions côte à
côte, bouton « Ajouter une série » (copie de la précédente), puis
« Meilleure série, 1RM estimé <n> kg » avec l’écart à ton niveau (`good` +
« record » si au-dessus) ; « Pas fait » la referme. Les séries proposées
sont celles de la dernière fois. « Enregistrer la séance » en bas.

### Tendances (onglet Tendances)
« Calculé sur tes 90 derniers jours » + titre « Ce que tes données
disent ». Pastilles vers les détails (HRV, FC au repos, Sommeil, Poids).
Libellé « Liens observés » puis les cartes lien observé, du plus fort au
plus faible (3 au plus). En bas, centré (12, `textMuted`) : « Un lien
observé n'est pas une preuve de cause. » et « Seuls les liens assez
réguliers sur au moins 20 jours sont affichés. » S'il n'y en a aucun :
« Pas encore assez de données pour repérer des liens fiables. »

## Écrans du lot 4

### Navigation
La barre de navigation passe à 5 onglets : Aujourd'hui, Tendances, Sport,
Coach, Réglages. Icône Coach : bulle de dialogue en trait avec deux lignes.

### Nouveaux composants
- **Badge « 100 % sur ton téléphone »** : pilule de 32 px, fond `surface`,
  icône cadenas 14 px + texte 12 `textSoft`. Il ouvre l'écran Modèle.
- **Carte bilan de la semaine** : fond `surface`, rayon 16. Libellé
  « Bilan de la semaine » (12/600, `#7DB8FF`, majuscules) et dates à
  droite ; phrase de synthèse (15/600) ; « Ce qui a marché · … » (libellé
  `good`) et « Ce qui coince · … » (libellé `mid`), texte 13 `textSoft` ;
  séparateur, « Tes 2 actions pour la semaine » (12 `textMuted`) puis
  2 actions numérotées en 14/600 ; en bas, le lien « Voir les chiffres
  utilisés » (comme dans les bulles de réponse, ci-dessous) : les chiffres
  (11, `#8B97A6`) sont repliés par défaut (depuis le lot 4.1).
- **Bulles de conversation** : question à droite, fond `track`, rayon
  16 16 4 16 ; réponse à gauche, fond `surface`, rayon 16 16 16 4, texte
  14, l'action conseillée en 14/600, puis un lien « Voir les chiffres
  utilisés » (12/600, `#7DB8FF`) : les chiffres (11, `#8B97A6`) sont
  repliés par défaut et s'affichent à l'appui (« Masquer les chiffres
  utilisés » pour les replier). Largeur maximale 80 % (question) et 88 %
  (réponse).
- **Questions suggérées** : mêmes pastilles que les filtres (contour
  `border`, texte `textSoft`).
- **Champ de question** : champ de 48 px (contour `border`, fond
  `surface`, rayon 14) + bouton carré 48 × 48 fond `text`, flèche `bg`,
  aria-label « Envoyer ». Pendant la génération, le bouton devient
  « Arrêter ». Mention dessous (11, `#8B97A6`, centrée) : « Le coach
  explique tes chiffres, il n'en invente pas. Ce n'est pas un avis
  médical. »
- **Lien « Pourquoi ? »** : sur les cartes alerte et lien observé, texte
  13/600 `#7DB8FF` en bas de carte. Il ouvre un panneau du bas avec
  l'explication du coach (même style que la bulle de réponse). Masqué si
  le modèle n'est pas installé ou si le coach est désactivé.

### Réglages (groupe Coach)
Interrupteur « Coach » en tête du groupe (activé par défaut), puis
« Modèle du coach » et « Effacer la conversation ». Désactivé : ni bilan,
ni question, ni « Pourquoi ? » ; le modèle reste installé et la
conversation est gardée.

### Coach (onglet Coach)
En-tête « Ton coach Aube » + titre « Coach » + badge à droite. Carte bilan
de la semaine (la plus récente) → questions suggérées → conversation →
champ de question en bas → navigation. Si le modèle n'est pas installé :
une carte unique qui explique le coach et renvoie vers l'écran Modèle.
Si le coach est désactivé : une carte unique « Le coach est désactivé »
avec un bouton secondaire « Ouvrir les Réglages ».
Chiffres utilisés d'une réponse : repliés (« Voir les chiffres utilisés »), sauf quand la question
demande une valeur (« combien », « quelle est ») : ouverts d'emblée (correction du 18 décembre 2026).

### Modèle du coach
Retour + titre « Modèle du coach ». Carte « Tout reste sur ton téléphone »
(cadenas `good`). Sans modèle : « Installer en 3 étapes » (télécharger le
fichier depuis l'ordinateur, le copier dans Téléchargements, le choisir
dans Aube), taille et espace nécessaires, bouton « Choisir le fichier du
modèle ». Avec modèle : lignes de réglage État (« Installé · prêt » en
`good`), Fichier (nom + taille), Vitesse mesurée (mots / s), Bilan de la
semaine (« dimanche, à l'ouverture du coach »), puis bouton secondaire « Supprimer
le modèle » en `low` avec confirmation.

## Écrans du lot 4.1

### Accueil : carte « Ouvrir Zepp »
Sous l'en-tête (et le bandeau d'accès s'il y en a un), seulement quand la
nuit du jour n'est pas encore arrivée dans Health Connect, que l'accès à
Health Connect est accordé et que l'app Zepp est installée. Carte `surface`
(rayon 16) : « Ta nuit n'est pas encore arrivée » (texte important), une
phrase d'explication (13, `textSoft`), puis un bouton secondaire « Ouvrir
Zepp ». Il ouvre Zepp ; au retour dans Aube, la synchro se relance.

## Écrans du lot 5a

### Nouveaux composants
- **Bouton Période (en-tête de l'accueil)** : rond 44 × 44, fond `surface`,
  icône drapeau en trait, à côté du bouton Alertes.
  aria-label « Signaler une période ».
- **Panneau « Signaler une période »** : panneau du bas, fond `surface`,
  rayon 20 en haut, poignée 40 × 4 `border`, voile `rgba(0,0,0,0.55)`.
  Titre (Space Grotesk 18/600), phrase « Ces jours seront exclus de tes
  normes, et les alertes seront mises en pause. » (13, `textMuted`),
  grille de 2 colonnes de boutons de 48 px (contour `border`) : Malade,
  Blessure, Voyage, Vacances, Autre. Puis la date de début (aujourd'hui
  par défaut, modifiable jusqu'à 14 jours en arrière), un bouton
  principal « Commencer la période » et un bouton « Annuler ».
- **Bandeau de période** (accueil) : fond `info` à 10 %, bordure `info`,
  rayon 16. « Période · <type> » (12/600, `#7DB8FF`, majuscules) et
  « depuis n jours » à droite ; « Tes normes et tes alertes sont en
  pause. » (14/600) ; une phrase propre au type (13, `textSoft`) ;
  bouton pilule « Terminer la période » (contour `info`). Pendant une
  période, l'anneau de récupération passe en `#4A5A6E` et sa pastille
  affiche « En pause » : pas de jugement de couleur.
- **Pastilles de comportement** (journal) : hauteur 40, rayon pilule.
  Cochée : fond `text`, texte `bg`. Non cochée : contour `border`, texte
  `textSoft`.

### Accueil (lot 5a)
*Remplacé sur l'accueil par la refonte de décembre 2026, étape 2 (voir « Refonte des écrans »).*

En-tête : boutons Période et Alertes. Sous l'anneau, le bandeau de période
s'il y en a une ouverte (la carte alerte du jour est alors masquée). Le
bouton « Saisir poids et ressenti » devient « Journal du matin » ; une
fois le journal du jour enregistré, il devient un bouton secondaire
« Journal rempli ✓ » (qui permet de le modifier).

### Journal du matin (remplace l'écran Saisie du matin)
Retour + titre « Journal du matin » + « 15 secondes pour comprendre ta
nuit ». « Hier, tu as… » + lien « Gérer la liste », pastilles de
comportement, puis « Rien coché = rien de particulier. » Puis les champs
existants : poids, ressenti (énergie, courbatures, humeur), note libre
« Autre chose à noter ? ». Bouton « Enregistrer ». Sélecteur de jour en
haut (« Aujourd'hui » et les 7 jours précédents) pour corriger un jour
passé.

États du formulaire et du bouton (fiabilité, décembre 2026) :
- pendant la relecture du jour choisi : sous le sélecteur de jour, petit
  indicateur + « Chargement de ton journal… » (`textMuted`) à la place du
  formulaire, pour qu'un appui ne soit jamais écrasé ;
- journal déjà enregistré et pas modifié : bouton vert « Enregistré ✓ »,
  inactif ; dès qu'une réponse change, il redevient « Enregistrer » ;
- enregistrement réussi : retour à l'accueil (« Journal rempli ✓ ») ;
- échec (après un nouvel essai automatique) : le bouton redevient
  « Enregistrer » et « Pas enregistré. *Réessaie dans un instant.* »
  s'affiche au-dessus, en `low`.
- échelles de 1 à 5 (énergie, courbatures, humeur) : sous les 5 boutons,
  ce que veulent dire les extrémités, en 12 px `textMuted` (« 1 · Très
  basse » à gauche, « Excellente · 5 » à droite ; courbatures : « Aucune »,
  « Très fortes », plus le rappel « Attention, ici c'est l'inverse »).

### Gérer la liste des comportements
Liste en lignes de réglage : nom, interrupteur « Affiché », possibilité de
renommer. Bouton « Ajouter un comportement » (40 caractères au plus).
Pas de suppression : un comportement masqué garde son historique.

### Mes périodes (Réglages > Données)
Liste des périodes, de la plus récente à la plus ancienne : type, dates,
nombre de jours. Toucher une période permet de modifier ses dates ou de
la supprimer (avec confirmation).

## Écrans du lot 5a.1 (écriture et relief)
Ces points remplacent les descriptions plus anciennes ci-dessus. Les règles d'écriture sont dans
« Textes », en fin de fichier ; les textes eux-mêmes dans `src/domain/texts/`.

### Accueil
- Pastille sous l'anneau, sans répéter « Récupération » (déjà au centre de l'anneau) :
  « En forme », « Forme moyenne », « Corps fatigué » ; « Norme en construction » pendant la
  calibration ; « Nuit manquante » ou « Récap incomplet » sans score ; aucune pastille pendant
  une période (le bandeau dit déjà « en pause »).
- Nuit décalée (décembre 2026 : sommeil d'au moins 5 h terminé entre 14 h et 18 h, compté comme
  la nuit du jour) : sous l'anneau, au-dessus de la pastille, « Nuit décalée : sommeil terminé à
  15 h 05. » en 12 px `textMuted`, centré.
- Carte « Recommandation du jour » : le pourquoi en petit (`textSoft`), puis l'action en dernière
  ligne, style « constat » avec relief. Nuit absente : pas de raison (la carte « Ouvrir Zepp »
  l'explique déjà).
- Carte « Charge récente » (au lieu de « Charge 7 j / 28 j » ; « de la semaine » jusqu'en décembre
  2026, mais le calcul porte sur des jours glissants, pas sur la semaine du lundi) : pastille d'état à droite du
  titre (« Équilibrée » `good`, « En hausse » et « En baisse » `mid`, « Trop haute » `low`),
  phrase en style « constat » (« Tu t'entraînes *45 % de plus* que d'habitude ces derniers jours »),
  jauge bornée « −100 % » / « +100 % », détail en petit (séances, charge par jour).
- Charge non fiable (plus d'un quart des minutes d'activité des 28 derniers jours sans fréquence
  cardiaque, depuis le lot 5b) : ni pastille ni jauge ; phrase « *95 min sur 600* d'activité des
  28 derniers jours n'ont pas de fréquence cardiaque : ta charge serait faussée. » et bouton
  secondaire « Voir les activités » (ouvre « Contrôle des données », carte « Charge : activités des
  28 derniers jours »). Carte Sport : « Non fiable ». Charges estimées (lot 5b) : une ligne de plus
  dans le détail en petit (« 2 activités sans fréquence cardiaque : charge estimée d'après leur
  durée. »). Détail réécrit en décembre 2026, une phrase courte par ligne : « Sur les 7 derniers
  jours : 1 séance. » / « Charge de 32 par jour, contre 45 d'habitude. » / activités estimées /
  « 1 séance sans assez de fréquence cardiaque : pas comptée dans la charge. »
- Erreur de lecture : message simple (« Tire l'écran vers le bas pour réessayer »), jamais le
  détail technique.

### Alertes
Carte de l'historique : titre (15/600), constat (15/400, chiffre en relief), pourquoi en petit
(`textSoft`), action en dernière ligne (14/500, relief en gras). Plus de libellés « Constat · » ni
« Cause probable · ». Les alertes enregistrées avant le lot 5a.1 gardent leur texte d'origine.

### Journal du matin et « Gérer la liste »
- Chaque ressenti a son échelle en phrase sous les boutons 1 à 5 (« De 1 (aucune) à 5 (très
  fortes) : plus la note est haute, plus tu as mal »).
- « Gérer la liste » : en modifiant ou en ajoutant un comportement, champ facultatif « En phrase »
  (80 caractères au plus) ; vide, l'exemple affiché est la phrase utilisée.

### Coach
- Carte « Bilan de la semaine » : « Ce qui a marché : … » et « Ce qui coince : … » en phrases
  (propositions reliées par « et »). Le bilan écrit par l'app quand le modèle n'a pas pu formuler de
  conseil sûr se lit comme les autres (« … En revanche, … ») : plus de mention « Rédigé par l'app ».
  Un point déjà dit mot pour mot par la synthèse n'est pas répété dans « Ce qui a marché » ou « Ce
  qui coince » (décembre 2026) ; une ligne vide de ce fait n'est pas affichée.
- Modèle du coach : « Le coach est *prêt*. » (style « constat ») au-dessus du groupe « Modèle
  installé », à la place de la ligne « État · Installé · prêt ».

### Sport et écrans de détail
- Carte « Cette semaine » : la case « Charge » affiche l'état en mots (« En hausse », couleur
  d'état) et la ligne dessous la phrase de l'accueil (« Tu t'entraînes 45 % de plus… »).
- Graphique de tendance : la bande s'appelle « Ta norme » ; les barres défavorables « Sous ta
  norme » (HRV), « Au-dessus de ta moyenne » (FC au repos), « Nuit courte » (sommeil).
- Composition corporelle sans poids visé : « Indique ton poids visé dans Réglages. »

### Réglages, Sources, Mes périodes
- Notifications : « Heures de silence : début » et « Heures de silence : fin ».
- Champ vide : « à indiquer » (au lieu de « à définir ») ; Sexe non choisi : « Choisis ».
- L'écran technique « Diagnostic » s'appelle « Contrôle des données » (titre et bouton de Sources).
- Erreur d'enregistrement : « Pas enregistré. *Réessaie dans un instant.* », jamais le détail technique.

### Liens observés
En-tête en mots : « Effet marqué | net | léger », suivi de « qui t'aide » ou « qui te dessert »
(sauf effet léger). La phrase passe en style « constat » avec l'écart en relief et son repère
(« que les autres nuits »).

## Écrans du lot 5b (étape 2 : qualité des données)

### Avis sur les alertes
- Sur la carte alerte du jour (accueil, sous la carte cliquable) et sur chaque carte de l'écran
  Alertes (sous l'action) : trois pastilles discrètes « Utile », « Pas utile », « Fausse alerte ».
- Pastille : hauteur 32 (zone tactile agrandie à 44+), rayon pilule, texte Inter 12/500. Choisie :
  fond `text`, texte `bg` (reste en surbrillance) ; sinon contour `border`, texte `textSoft`.
  Toucher le choix fait le retire. role « radiogroup » / « radio ».

### Journal du matin
- « Repas tardif » peut apparaître déjà coché d'après Suivi macro ; une ligne en petit sous les
  pastilles le dit : « « Repas tardif » est rempli d'après Suivi macro : corrige-le si besoin. »

### Contrôle des données
- Cartes « Séances fusionnées », « Nuits réunies », « Mesures écartées » (90 jours), « Charges
  estimées » (28 jours) et, pendant 2 semaines, « Charge de la semaine : ancien et nouveau calcul »
  (retirée au lot 5c).
  Dates et comptages seulement, même présentation que les autres cartes de cet écran.
- Étape 4 (moteur statistique, jusqu'au lot 5c) : cartes « Analyses en préparation » (une ligne par
  analyse : statut, jours, estimation, fourchette, certitude), « Historique des découvertes » (dernier
  état de chaque lien) et « Liens observés : avant et après les corrections » (temporaire, retirée au lot 5c). Aucun
  nouvel écran ni nouvelle carte sur l'accueil.
- Listes repliées (décembre 2026) : les listes datées qui s'allongent (charge des séances, séances
  fusionnées, nuits réunies, mesures écartées, charges estimées, jours d'une expérience, expériences
  finies, dernières synchros) montrent les 4 éléments les plus récents, du plus récent au plus ancien
  (réglage `display.diagnosticListShown`). Dessous, un lien 13 px `#7DB8FF` « Voir les N éléments plus
  anciens » déplie le reste ; « Replier » le referme.

## Écrans du lot 5b

### Alertes
- Deux groupes : « Aujourd'hui », puis « Ces 7 derniers jours ». Une alerte
  qui persiste reste visible tant qu'elle est active.
- Sur chaque carte, sous l'action : les trois choix d'avis, en pastilles
  discrètes (« Utile », « Pas utile », « Fausse alerte ») ; le choix fait
  reste en surbrillance.
- En bas de l'écran : une ligne « Historique · N alertes » avec un chevron.
- Une alerte passe en historique après 7 jours, ou dès l'avis « Fausse
  alerte ».

### Historique des alertes
- Groupé par mois, du plus récent au plus ancien, avec le filtre par thème.
- Cartes compactes : niveau et thème, date, titre, avis donné. Toucher une
  carte la déplie (constat, cause, action).
- Chargement mois par mois en descendant.

### Coach : bilan
- La carte du bilan affiche sous son titre « Rédigé le [jour] à [heure] ».
  Un bilan à la demande en cours de semaine porte la mention « provisoire ».
- Si des données sont arrivées depuis : une ligne info « De nouvelles
  données sont arrivées depuis ce bilan ».
- Un bouton secondaire « Relancer le bilan ». Pendant la rédaction : la
  roue qui tourne, « Rédaction de ton bilan… » et « Arrêter » ; à partir du
  deuxième essai du modèle, une ligne « 2ᵉ essai, pour respecter les
  consignes ». Le texte n'apparaît qu'une fois validé, jamais en brouillon
  (décembre 2026) ; même règle pour les questions et les « Pourquoi ? ».
- Sous la carte : « Bilans précédents » avec un chevron.

### Bilans précédents
- Une ligne par semaine (« Semaine du 16 au 22 novembre »), le bilan du
  dimanche d'abord ; un bilan à la demande de la même semaine apparaît en
  dessous, marqué « à la demande ».
- Ouvrir un bilan : lecture seule, chiffres utilisés repliables.

### Coach : conversation
- Affiche les échanges du jour, ou les 5 derniers s'il n'y en a pas
  aujourd'hui.
- Au-dessus : « Conversations précédentes » avec un chevron, qui ouvre les
  échanges groupés par jour, en lecture seule.

## Écrans du lot 5d

### Note ta séance (étape 2)
- Ouvert par la notification « Note ta séance » (environ 30 minutes après
  la fin d'une séance, jusqu'à 6 heures après, jamais pendant les heures de
  silence) ou par la carte « Séances à noter » de l'onglet Sport.
- Retour + « Note ta séance », sous-titre « Effort ressenti sur toute la
  séance ». Carte de la séance : type et durée (16/600), jour et heure
  (`textSoft`).
- Carte « Effort de la séance » : échelle de 0 à 10 en deux rangées de
  boutons égaux de 44 px (0 à 5, puis 6 à 10), même style que le sélecteur
  1 à 5 ; le libellé de la note choisie en dessous (« 7 · Très dur »,
  libellés de l'échelle de Foster).
- Bouton principal « Enregistrer » (« Enregistré ✓ » après). Une note déjà
  donnée est présélectionnée et peut être corrigée.
- Musculation : pas de notification à part. Le rappel de saisie des séries
  ouvre l'écran « Ta séance », qui affiche la même carte « Effort de la
  séance » sous la carte de la séance détectée ; la note s'enregistre avec
  les séries.

### Onglet Sport : séances à noter
- Première carte sous le titre, seulement s'il reste des séances des 7
  derniers jours sans note : « Séances à noter », une phrase d'aide, puis
  une ligne avec chevron par séance (« Course à pied · 1 h · 02/12 à
  17:00 »), la plus récente d'abord. Elle disparaît quand tout est noté.

### Journal du matin : écran après 21 h (étape 3)
- Après les comportements, avant le poids : « Écran après 21 h » (même
  style de question), quatre pastilles à choix unique (« Rien », « Moins
  d'1 h », « 1 à 2 h », « Plus de 2 h »), même style que les pastilles de
  comportement ; toucher la pastille choisie l'efface.
- Pré-rempli d'après le téléphone : la pastille est cochée et la ligne
  d'aide devient « Rempli d'après ton téléphone : corrige-le si besoin. ».
  Un choix à la main prime toujours. Sinon, ligne d'aide « Téléphone,
  tablette ou ordinateur, entre 21 h et le coucher. ».

### Sources : temps d'écran du soir (étape 3)
- Dans la carte « Autorisations », une ligne « Temps d'écran du soir » avec
  sa pastille (« autorisé » / « non autorisé »), un bouton secondaire
  « Autoriser » (ouvre « Accès aux données d'utilisation » d'Android) et une
  phrase qui dit ce qui est gardé (le total de minutes par soir, jamais les
  apps).

### Contrôle des données : charge cardiaque et charge perçue (étape 4)
- Carte sous « Charge : activités des 28 derniers jours », même style que
  les autres cartes de contrôle (texte nu, pas de relief).
- Moins de 10 séances d'endurance notées : « En attente : n séances notées
  sur 10. ». Ensuite : lien entre les deux charges (−1 à 1), facteur
  personnel, règle active ou non ; pendant 14 jours après l'activation, la
  charge des 7 derniers jours sans et avec les notes.

## Écrans du lot 5c

Maquettes : rangée « Lot 5c · Insights » du canevas de maquettes (valeurs fictives).

### Tendances : « Ce que tes données montrent » (étape 2)
- Libellé de section (12/500, MAJUSCULES) au-dessus de « Liens observés », sous les pastilles
  des indicateurs.
- Une carte `surface` par analyse calculée de certitude au moins « moyenne » :
  - en-tête : nom de l'analyse (12/600, `#7DB8FF`) à gauche, jours étudiés en petit `textMuted`
    à droite (« 41 jours, dont 9 « oui » ») ;
  - constat en style « constat », le chiffre clé en relief ;
  - fourchette et certitude en mots en `textSoft` 13 (« Entre 1 et 3 battements. C'est net sur
    tes données. ») ;
  - action en dernière ligne (14), en relief ;
  - « Pourquoi ? » (étape 3) : lien texte `#7DB8FF` 13/600, zone tactile de 44 px.
    Masqué si le coach est désactivé ou le modèle absent. Il ouvre le même panneau que pour un lien
    observé : « Chiffres utilisés » = constat, fourchette et certitude de la carte ; le modèle explique
    à partir du résumé « Ce que dit la recherche » de la fiche (`src/domain/coachResearch.ts`, sans chiffre).
- Résultat inattendu : à la place de l'action, la mention « Contraire à ce que dit la recherche :
  à confirmer. » sur fond `mid` à 14 %, texte `mid`, rayon 10.
- Analyses en attente : sous les cartes, titre « En préparation » (style label), puis une ligne par
  analyse en 13 `textMuted` (« · Calories de maintien, 4 pesées sur 8 ») ; une liste plutôt qu'un
  paragraphe depuis décembre 2026. Une analyse sans aucun jour concerné le dit
  (« séance intense tardive : aucun soir concerné »).
- **État vide** (aucune carte) : « Pas encore de résultat assez sûr. » suivi de la ligne « En
  préparation ».
- Une analyse calculée dont aucune estimation n'atteint « moyenne » n'a pas de carte : elle va sur la
  ligne « En préparation » (« repas tardif : encore incertain »). Avant le tout premier calcul :
  « Pas encore calculé : ce sera fait après la première synchro du matin. »
- Validation du score : « bien » à partir d'une corrélation de 0,3 (`insights.scoreGoodR`), sinon « peu ».
- Puis une ligne « Découvertes · N liens suivis » (fond `surface`, rayon 14, 52 px, chevron), et le
  rappel centré « Un lien observé n'est pas une preuve de cause. » (12, `textMuted`). Ce rappel n'est plus répété
  en bas des liens observés (seule reste « Seuls les liens assez réguliers… »). « N liens suivis » :
  les liens du groupe « Suivis » de l'écran Découvertes.

### Découvertes (étape 2)
- Retour + « Découvertes », phrase d'aide « Le parcours de chaque lien depuis son premier calcul.
  Rien n'est effacé. ». Lecture seule.
- Deux groupes : « Suivis », puis « Disparus ». Une carte par lien : nom (15/600) et pastille d'état
  à droite, dernière phrase du lien (14), puis le parcours daté en petit (« 08/11 observé »).
- Pastilles (fond teinté à 14 %, texte coloré) : « Confirmé » `good`, « Probable » `info`,
  « Probable · inattendu » `mid`, « Observé » et « Disparu » neutres (`textMuted`, fond
  `surfaceAlt` ou contour `border`).
- En bas, en petit : le sens de chaque état et le rappel « Un lien observé n'est pas une preuve
  de cause. ».

### Réglages > Notifications : ajustement d'une alerte (étape 4)
- Sous les réglages de notification, seulement quand un type d'alerte atteint le seuil : carte au
  style de la carte « Recommandation du jour », en `info` (fond à 14 %, bordure 1 px). Libellé
  « Ajuster l'alerte HRV basse ? », constat avec le nombre d'avis en relief, explication en
  `textSoft`, seuil avant → après en petit, puis « Ajuster » (bouton principal) et « Garder tel
  quel » (bouton secondaire) côte à côte. Rien n'est appliqué sans « Ajuster ».
- Groupe « Alertes ajustées » : une ligne par ajustement (seuil avant → après, date, avis qui
  l'ont motivé, prochain ajustement possible) et un bouton secondaire « Rétablir l'ancien seuil ».

### Contrôle des données (étape 1)
- Cartes retirées : « Charge de la semaine : ancien et nouveau calcul » et « Liens observés : avant
  et après les corrections ». « Historique des découvertes » est retirée à l'étape 2 (remplacée par
  l'écran Découvertes).
- Nouvelle carte « Avis sur les alertes (60 jours) », même style que les autres cartes de contrôle :
  une ligne par type d'alerte avec un avis (nombre d'avis, puis « Utile », « Pas utile », « Fausse
  alerte »), et « Seuil de proposition atteint » ou « pas atteint ». Comptages seulement.
- Étape 4, APK de développement seulement : carte « Tester l'ajustement d'une alerte », un bouton par
  alerte qu'on peut assouplir (grisé au cran maximal). La proposition forcée s'affiche dans Réglages >
  Notifications avec un constat sans relief (« Proposition de test… »).

## Écrans du lot 5e

Maquettes : rangée « Lot 5e · Expériences et cible d'effort » du canevas de maquettes (valeurs
fictives). Elle remplace les pistes « Expériences personnelles » et « cible d'effort » de la rangée
« Lot 5 · Habitudes et pilotage » (calendrier du plan visible, magnésium : écartés par F11).

### Accueil : carte « Expérience du jour » (étape 2)
*Remplacé sur l'accueil par la refonte de décembre 2026, étape 2 (voir « Refonte des écrans ») : une ligne du plan.*

- Sous l'anneau (et sous le bandeau de période s'il y en a un), seulement quand une expérience est
  en cours. Style de la carte « Recommandation du jour » en `info` : fond à 14 %, bordure 1 px.
- Libellé « Expérience du jour » (12/500, MAJUSCULES, `#7DB8FF`) et « jour n sur 20 » à droite
  (12, `textSoft`) ; constat (16/500) avec la consigne en relief (« Aujourd’hui : *aucune caféine
  après 14 h*. ») ; ligne en `textSoft` 13 (« Tiré au sort pour l’expérience « … ». Rappel à
  13 h 30. ») ; lien « Voir l’expérience » (13/600, zone tactile de 44 px).
- Pendant une période : « Ton expérience est *en pause* pendant ta période « Voyage ». » et « Les
  jours prévus reprendront à la fin de la période. ». Jamais le plan des jours suivants.

- Autres états (étape 2) : « Ton expérience commence demain : tu découvriras la consigne le matin. »
  la veille du premier jour ; « Toutes les consignes sont données : le résultat arrive après la
  dernière nuit. » en attendant le résultat ; puis, pendant 3 jours après la fin, la carte entière est
  un lien « Ton expérience est terminée : *voir le résultat*. » (pas de notification en plus).

### Accueil : carte « Cible d’effort du jour » (étape 3)
*Remplacé sur l'accueil par la refonte de décembre 2026, étape 2 (voir « Refonte des écrans ») : une ligne du plan ; la carte,
inchangée, est dans l'écran « Ton effort ».*

- Carte `surface` sous la carte d'expérience (ou sous l'anneau). Libellé « Cible d’effort du jour ».
- Constat : « Vise entre *60 et 90* de charge aujourd’hui. » (chiffres en Space Grotesk 600).
  Puis, en `textSoft` 13 : l'équivalent en minutes et la raison en mots (« Environ 40 à 60 min
  d’effort modéré. Ta récupération est bonne : un peu plus que ton rythme habituel reste
  raisonnable. »).
- Jauge (composant « Jauge ») : remplissage `info` = charge déjà faite ; la fourchette de la cible
  en cadre pointillé `#7DB8FF` de 14 px de haut sur la piste ; bornes 0 et maximum de l'échelle en
  11 `textMuted`, « Déjà fait : n » au milieu.
- Dernière ligne, toujours : « Un repère de prudence, pas un objectif à atteindre. » (12,
  `textMuted`). Jamais « objectif », « à atteindre » seul, ni risque de blessure (fiche L17).
- Pas de cible : la raison en une phrase avec l'action (« Pas de cible aujourd’hui : ta charge
  n’est *pas assez mesurée*. » + « Porte le bracelet pendant tes séances. »). Calibration : « Pas de
  cible avant 28 jours de données : n / 28. ». Période : la phrase du type (F7) remplace la cible.
- *Décisions de l'étape 3 (10 décembre 2026)* :
  - nuit pas encore synchronisée (pas de score) : « Pas de cible tant que ta nuit n’est pas
    synchronisée. » ;
  - tranche basse du score (33 ou moins) : « Vise *25 au plus* de charge aujourd’hui. » (fourchette de 0 à base × 0,5) ;
  - semaine déjà très chargée (plafond à 0) : « Tu as beaucoup forcé ces derniers jours : *repos ou
    effort très léger* aujourd’hui. » ; plafond qui coupe la fourchette : la raison devient « Tes derniers jours sont
    plus chargés que d’habitude : la cible évite une hausse brutale. » ;
  - avancement, sous la raison : rien en dessous de la fourchette (la jauge dit « Déjà fait : n ») ;
    « Tu es *dans ta fourchette* du jour. » ; « Tu as dépassé le haut de ta fourchette : *repos*
    pour le reste de la journée. » ;
  - jauge : graduation de 0 au plus grand de « haut de la fourchette × 1,25 » et « déjà fait »,
    arrondi à 10 ; la fourchette en pointillés est une option du composant « Jauge » ;
  - effort modéré : fréquence cardiaque à 60 % de la réserve (entre FC au repos et FC max) ;
  - récap du matin : « Cible d’effort : 60 à 90 (environ 50 à 75 min d’effort modéré). » après la
    consigne d'expérience, seulement quand il y a une cible ;
  - la phrase de prudence reste en dernière ligne, même sans cible.

### Mes expériences (étape 2)
- Ouvert depuis Tendances, ligne « Mes expériences » sous la ligne « Découvertes » (même style :
  fond `surface`, rayon 14, 52 px, chevron, « · 1 en cours » en `textMuted`).
- Retour « Tendances », titre « Mes expériences », phrase d'aide « Teste un comportement sur toi :
  chaque jour est tiré au sort « avec » ou « sans ». ».
- **En cours** : carte `surface` : nom et heure testée (12/600, `#7DB8FF`), « jour n sur N » à
  droite ; consigne du jour en constat ; « Mesure principale : … » (`textSoft` 13) ; jauge de
  progression (jours écoulés) et comptages en 12 `textMuted` (« Jours valables : 4 avec, 3 sans · 1
  retiré (consigne non suivie) ») ; phrase « Le résultat s’affichera à la fin : regarder en cours de
  route ferait prendre le hasard pour un effet. » ; bouton secondaire « Arrêter l’expérience »
  (confirmation : « Les jours déjà notés sont gardés, mais tu n’auras pas de résultat si le minimum
  n’est pas atteint. »). Jamais d'effet ni de valeur pendant l'expérience.
- **Terminées** : une ligne par expérience (64 px, chevron) : nom (14/600), date de fin en petit,
  pastille à droite : « Net » `good`, « Probable » `info`, « Probable · inattendu » `mid`, « Pas
  d’effet notable » contour `border` texte `textSoft`, « Pas de conclusion », « Pas assez de jours »
  et « Arrêtée » neutres (`surfaceAlt`, `textMuted`). Une ligne ouvre l'écran Résultat.
- **Choisir une expérience** : les 5 expériences de F11 (nom 14/600, « mesure : … · durée » en
  12). Grisées (opacité 0,6, non cliquables) quand une expérience est en cours, avec la phrase
  « Une expérience à la fois : termine ou arrête celle en cours pour en lancer une autre. ».
- En bas, centré (12, `textMuted`) : « Un résultat d’expérience vaut pour toi, sur cette période :
  ce n’est pas une preuve. »

### Présentation d’une expérience (étape 2)
- Retour « Mes expériences », titre = nom de l'expérience, phrase d'aide (ce qu'on cherche à savoir).
- Caféine seulement : « Heure testée », 3 boutons égaux de 44 px (12 h, 14 h, 16 h ; choisi = fond
  `text`, texte `bg`), puis la phrase sur l'heure suivante proposée.
- Cartes `surface`, libellés de section :
  - « Ce que tu vas faire » : pastilles « avec » (fond `info`, texte `bg`) et « sans » (contour
    `info`, texte `#7DB8FF`), 52 × 24, suivies de la consigne (la partie qui change en relief) ;
    puis le tirage (« Chaque jour est tiré au sort : 10 jours avec, 10 sans… Tu découvres la
    consigne le matin même. ») et la saisie (« Chaque matin, le journal te demande si tu as suivi la
    consigne de la veille. ») ;
  - « Ce qui est mesuré » : la mesure principale en relief, les mesures d'information en `textMuted` ;
  - « Ce que dit la recherche » : résumé de la fiche en `textSoft`, sans chiffre.
- Alcool : consigne « avec » écrite « Verre permis ce soir (1 à 2 au plus), si tu en as envie. ».
  Séance intense tardive : « Si tu fais une séance intense aujourd’hui : finis-la … ».
- Phrase sur les périodes (pause automatique), puis bouton principal « Commencer demain ». APK de
  développement seulement : bouton secondaire « Commencer aujourd’hui (test) ».

### Résultat d’une expérience (étape 2)
- Retour, date de fin et durée en `textMuted`, titre = nom, rappel des deux consignes et de la mesure.
- Carte « Résultat » au style des cartes de 5c : libellé `#7DB8FF` et pastille d'état à droite ;
  constat (chiffre clé en relief), fourchette et certitude en mots en `textSoft` 13 (formulations de
  F11), action en dernière ligne, « Pourquoi ? » (masqué sans coach).
- Variantes :
  - « Pas d’effet notable » : constat « … *ne change pas* de façon notable », action « *Pas besoin
    de changer* cette habitude … » ;
  - « Pas assez de jours » : constat avec les jours manquants, bouton principal « Prolonger de 10
    jours » (une seule fois) ;
  - contraire à la recherche : mention « Contraire à ce que dit la recherche : à confirmer. » sur
    fond `mid` à 14 %, texte `mid`, rayon 10, à la place de l'action ;
  - résultat fragile (plus d'un quart des jours retirés) : même encadré `mid`, « Résultat fragile :
    plus d’un quart des jours ont été retirés. ».
- Carte « <mesure principale> : écart à ta moyenne » : deux barres « Avec » (`#5C6B7E`) et « Sans »
  (`info`), écart moyen à la moyenne des 30 nuits d'avant (« +12 min », « −3 ms »), valeur en Space
  Grotesk 600 à droite. Absente si pas de résultat. *(Étape 2 : l'écart remplace la valeur moyenne,
  pour que les deux barres se lisent comme le calcul.)*
- Carte « Jours utilisés » : comptages en phrase, puis les mesures d'information en `textMuted`
  (« À titre d’information, sans verdict : … »).
- En bas, le rappel « Un résultat d’expérience vaut pour toi, sur cette période : ce n’est pas une
  preuve. ».

### Journal du matin : consigne d’hier suivie ? (étape 2)
- En haut du journal, avant « Hier, tu as… », seulement si la veille avait une consigne. Carte
  `info` à 10 %, bordure `info`, rayon 16 : libellé « Expérience · <nom court> », question
  « Consigne d’hier suivie ? » (15/600), rappel de la consigne (« Hier : un café entre 14 h et
  16 h. », `textSoft` 13), deux pastilles « Oui » / « Non » (style des pastilles de comportement,
  choix unique).
- Pré-rempli : ligne d'aide « Rempli parce que « Caféine après 14 h » est cochée : corrige-le si
  besoin. » (ou « d’après Suivi macro », « d’après ton téléphone », « d’après ta séance »). Sinon :
  « Réponds pour que ce jour compte dans l’expérience. ».

### Réglages > Notifications (étape 2)
- Nouvelle ligne sous « Alertes » : interrupteur « Rappel d’expérience » (actif par défaut) et, en
  12 `textMuted`, « Une fois par jour, avant le moment qui compte (aujourd’hui à 13 h 30). Jamais
  pendant les heures de silence. ». Sans expérience en cours : « Aucune expérience en cours. ».
  Alcool : rappel les jours « sans » seulement. Un rappel qui tomberait dans les heures de silence
  n'est pas envoyé (ni décalé : après le silence, le moment qui compte serait passé).

### Contrôle des données (étapes 2 et 3)
- Carte « Expériences » (texte nu, sans relief) : expérience en cours, tirage (blocs, graine),
  jours valables et retirés par motif, valeur p (« calculée à la fin de l’expérience » tant
  qu'elle est en cours), résultats terminés (effet, fourchette, valeur p, jours). APK de
  développement seulement : bouton secondaire « Calculer maintenant » et la phrase « Calcule sur
  les vrais jours déjà notés, sans rien inventer. » ; le calcul s'affiche dans cette carte
  seulement, jamais sur l'écran de l'expérience.
- Carte « Cible d’effort du jour » : charge habituelle par jour, score et coefficients, plafond,
  cible et charge déjà faite ; ou la raison de l'absence de cible.

## Écrans du lot 6

Maquettes : rangée « Lot 6 · Nutrition, nuit, corps et lumière » du canevas de maquettes (valeurs
fictives). Règles de calcul : F12 du cahier des charges.

### Accueil : carte « Ta nuit » (étape 1)
*Remplacé sur l'accueil par la refonte de décembre 2026, étape 2 (voir « Refonte des écrans ») : une ligne du plan et l'écran « Ta nuit ».*

- Carte `surface` sous la carte « Cible d’effort du jour » (ou sous l'anneau). Libellé « Ta nuit »
  (12/500, MAJUSCULES, `textMuted`) et « 7 dernières nuits » à droite (12, `textSoft`).
- Constat : « Couche-toi vers *22 h 50* ce soir. » (heure en Space Grotesk 600). Puis, en `textSoft`
  13 : la dette et la raison (« Il te manque 2 h 10 de sommeil sur tes 7 dernières nuits. Demain, tu
  te lèves vers 7 h 05 : ce coucher te donne tes 7 h 30 visées et 30 min de rattrapage. »).
- Barres des 7 nuits (hauteur 64 px, une colonne par nuit, initiales du jour en 11 `textMuted`) :
  durée dormie en `#5C6B7E`, en `info` quand elle atteint le sommeil visé ; le sommeil visé en
  ligne pointillée `#7DB8FF`, légende « Pointillés : 7 h 30 visées. ». Pas de couleur d'état
  (vert, ambre, corail) : la dette n'est pas un verdict.
- Dernière ligne : « Rappel à 22 h 20. » (12, `textMuted`), seulement si le rappel du coucher est
  actif et part ce soir.
- Variantes :
  - dette nulle : « Ta dette de sommeil est *rattrapée*. » + « Demain, tu te lèves vers 7 h 05.
    Couche-toi vers 23 h 20 pour garder tes 7 h 30 visées. » ;
  - pas d'heure de lever connue : « Pas d’heure conseillée ce soir : il faut *5 nuits* de semaine
    pour connaître ton heure de lever. » + « 3 nuits de semaine sur les 14 derniers jours. Porte le
    bracelet la nuit. » (barres absentes) ;
  - dette non calculable (moins de 5 nuits sur 7) : « Pas de dette calculable : il manque des nuits
    cette semaine. », l'heure conseillée reste affichée si elle est connue, sans part de rattrapage ;
  - heure conseillée limitée (plus d'1 h avant le coucher habituel) : la raison ajoute « Plus tôt,
    ton coucher deviendrait irrégulier : rattrape le reste les soirs suivants. » ;
  - période (F7) : dette et heure conseillée affichées, anneau gris, aucun rappel.
- Jamais de pourcentage ni de vocabulaire médical ; « dette » et « rattrapage » toujours en heures
  et minutes.

### Accueil : lumière du jour (étape 4)
*Même ligne, déplacée en bas de l'écran « Ta nuit » (refonte, étape 2).*

- Ligne sans carte sous la carte « Ta nuit » : icône d'horizon (trait, `textSoft`) et « Le soleil se
  lève à 8 h 42 et se couche à 16 h 55 : *8 h 13* de jour, 1 min de moins qu’hier. » (13,
  `textSoft`, durée en Space Grotesk 600, `text`). Variation à 0 : « autant qu’hier ». Aucun conseil.

### Récap du matin (étapes 1 et 3)
- Après la ligne de la cible d'effort : « Ce soir : couche-toi vers 22 h 50 (dette de 2 h 10). »,
  seulement quand il y a une heure conseillée ; sans dette : « Ce soir : couche-toi vers 23 h 20. ».
- Tour de taille, quand la dernière mesure date de plus de 30 jours (ou n'existe pas) : « Pense à
  mesurer ton tour de taille ce mois-ci. ». Pas de notification en plus.

### Rappel du coucher (étape 1)
- Notification à part (identifiant propre) : titre « Bientôt l’heure de dormir », texte « Couche-toi
  vers 22 h 50 pour rattraper ta dette de sommeil. » (sans dette : « … pour garder tes 7 h 30. »).
  Ouvre l'accueil.
- Seule notification permise pendant les heures de silence (décision du 11 décembre 2026, F12).

### Nutrition : repas protéinés (étape 2)
- Écran de détail Nutrition, sous la carte des protéines du jour (inchangée). Carte `surface`,
  libellé « Repas protéinés ».
- Constat : « Hier, *2 repas sur 4* t’ont apporté assez de protéines. ». Puis en `textSoft` 13 :
  « Un repas compte à partir de 31 g (0,4 g par kg de ton poids). Repère : 3 repas par jour. Sur 7
  jours : 2,3 repas par jour en moyenne. ».
- Une ligne par repas d'hier (grille : heure en 13 `textSoft`, barre de 10 px, grammes en Space
  Grotesk 600 à droite) : barre `info` à partir du seuil, `#5C6B7E` en dessous, seuil en trait
  pointillé `#7DB8FF` ; échelle de 0 au plus grand de 50 g et du plus gros repas. Légende 11
  `textMuted` : « Pointillés : 31 g. Repas regroupés quand ils sont écrits à moins de 45 min
  d’écart. ».
- Action : « Ajoute environ *20 g de protéines à ton premier repas*. » (le repas le plus pauvre :
  « premier repas », « dernier repas » ou « repas de 16 h »). Rien quand le repère est atteint :
  « Tes protéines sont *bien réparties*. ».
- Dernière ligne, toujours : « Un repère, pas un verdict : c’est surtout ton total du jour qui
  compte. » (12, `textMuted`). Pas de couleur d'état.
- Sans poids des 7 derniers jours : « Indique ton poids pour *calculer tes repas protéinés*. » +
  « Aucune pesée ces 7 derniers jours : le seuil d’un repas dépend de ton poids. ». Sans repas
  hier : « Aucun repas reçu de Suivi macro hier. ».

### Journal du matin : pesée (étape 3)
- La carte du poids devient « Pesée » : deux champs côte à côte, « Poids (kg) » et « Masse grasse
  (%) » (facultatif, texte d'aide « facultatif »), 48 px, chiffres en Space Grotesk 600.
- Sous les champs : « Pèse-toi *au réveil, à jeun*, avant de boire et de t’entraîner. » (13,
  `textSoft`) et « La masse grasse d’une balance est une estimation : seule sa tendance sur 2
  semaines compte. » (12, `textMuted`). Masse grasse acceptée de 3 à 60 %.

### Sport : composition corporelle (étape 3)
- La carte Composition du lot 3 garde sa phrase de règle et ajoute trois lignes séparées par un
  filet `border` :
  - « Poids » : valeur lissée sur 7 jours et variation sur 4 semaines, courbe `info` ; légende
    « Moyenne sur 7 jours. 9 pesées sur 14 jours, 2 écartées (prises après le premier repas). »
    (la mention des pesées écartées seulement s'il y en a) ;
  - « Masse grasse » suivi de « estimation » (11, `textMuted`) : « environ 17 % · stable »
    (arrondi à l'unité), courbe pointillée `#5C6B7E` ; légende « Moyenne sur 14 jours. Un écart de
    moins d’1 point ne compte pas. » ; sans assez de saisies : « Pas assez de mesures : 2 sur 4 en
    14 jours. » ;
  - « Tour de taille » : dernière mesure et sa date, un point `info` par mois relié par un trait
    `border`, mois en 11 `textMuted` ; bouton secondaire « Mesurer mon tour de taille ».
- Constat ajouté en tête seulement quand la masse grasse ou le tour de taille change au-delà de son
  seuil sur 4 semaines : « Ton tour de taille a baissé de *2 cm* en un mois. ». Jamais « muscle » ou
  « gras » conclu d'une seule mesure.
- Feuille « Tour de taille » (bas d'écran) : champ « Tour de taille (cm) » (40 à 200), protocole
  « Mesure *au niveau du nombril*, debout, en fin d’expiration normale, le matin à jeun. Ruban à
  plat, sans serrer. », « Une fois par mois suffit : toujours au même endroit, de la même façon. »,
  bouton principal « Enregistrer ». Une mesure par jour au plus (la dernière remplace).

### Tendances : « Ce que tes données montrent » (étape 4)
- Nouvelle carte « Écran du soir et coucher », au style des cartes du lot 5c : « Chaque heure
  d’écran après 21 h décale ton coucher de *15 min*. », fourchette et certitude, action « *Pose ton
  téléphone plus tôt* les soirs où tu veux te coucher tôt. », « Pourquoi ? ».
- « Durée du jour et sommeil » : dans la ligne « En préparation » tant que le minimum n'est pas
  atteint (« durée du jour et sommeil, 41 jours sur 120 ») ; ensuite même carte : « Chaque heure de
  jour en plus allonge (ou raccourcit) ta nuit de *N min*. » et l'action « Rien à changer : c’est
  l’effet de la saison. ». Si les nuits ne couvrent pas au moins 3 h d'écart de durée du jour, la
  ligne dit « il faut des jours plus courts et plus longs (au moins 3 h d’écart) ».
- L'écart du coucher se lit « décale » ou « avance » ton coucher ; à heure de coucher égale, une
  deuxième estimation « allonge » ou « raccourcit » ta nuit (sans effet attendu : valeur de départ 0).

### Réglages (étapes 1, 4)
- Mes cibles : ligne « Sommeil visé » (7 h 30, sélecteur par quarts d'heure de 6 h à 10 h) et aide
  « Sert à calculer ta dette de sommeil et ton heure de coucher conseillée. ».
- Mes cibles : ligne « Ville » (liste courte de 14 villes, Paris par défaut) avec le sélecteur − / +
  des autres lignes (ville précédente, ville suivante), aide « Sert à calculer les heures du soleil, sur
  ton téléphone seulement. Aucune localisation n’est utilisée. » (décision d'écriture de l'étape 4 : une
  ligne de « Mes cibles » plutôt qu'un groupe pour une seule ligne).
- Notifications : interrupteur « Rappel du coucher » (actif par défaut), aide « 30 min avant ton
  heure de coucher conseillée (ce soir à 22 h 20), même pendant les heures de silence. » ; sans heure conseillée : « Pas d’heure
  conseillée ce soir. ».

### Contrôle des données (étapes 1 à 4)
- Cartes en texte nu, sans relief :
  - « Nuit » : sommeil visé, nuits mesurées, calcul de la dette nuit par nuit, heure de lever
    prévue (type de jour, nombre de nuits), coucher habituel, rattrapage, heure conseillée ;
  - « Repas » : enregistrements Suivi macro d'hier et repas regroupés, poids moyen et seuil d'un
    repas protéiné ;
  - « Pesées (14 jours) » : saisies du journal, pesées Zepp gardées et écartées avec le motif,
    saisies de masse grasse ;
  - « Soleil » : ville et coordonnées, lever, coucher et durée du jour calculés.

## Refonte des écrans (décembre 2026)
Maquettes : canevas « Aube – Refonte des écrans » (valeurs fictives). Principe : **une décision par
écran, le détail à un toucher**. Quand une étape est faite, ses règles remplacent celles des lots.

### Étape 1 : un seul conseil, des couleurs accordées au texte
- **Conseil unique** : la carte « Recommandation du jour » réunit la nuit, la semaine et l'effort déjà
  fait (cible d'effort). La prudence l'emporte. L'anneau et sa pastille gardent l'état de la nuit.
  - semaine chargée : « Tu es en forme, mais tu as beaucoup forcé ces derniers jours. » puis, selon la place qui
    reste, « Garde une séance *modérée ou technique* aujourd'hui. », « Garde une *séance légère*
    aujourd'hui. » ou « Choisis le *repos ou un effort très léger* aujourd'hui. » ;
  - effort du jour dans la cible : « C'est *suffisant* pour aujourd'hui. » ; dépassé : « Passe au
    *repos* pour le reste de la journée. » ;
  - conseil adouci : carte `surface`, bordure `border`, sans vert (il voudrait dire « feu vert »).
- **Couleur des tuiles et pastille du détail** : HRV `mid` sous la norme, `good` au-dessus, neutre
  dedans ; FC au repos neutre à 3 bpm près de la moyenne ; sommeil `good` à l'objectif, `mid` sous
  6 h, neutre entre les deux (« Sous ton objectif »). Les signes + / − de « Ce qui fait ton score »
  continuent de suivre le score.

### Étape 2 : accueil, « Ta nuit » et « Ton effort »
- **Lignes groupées** : titre de section (12/500, MAJUSCULES), carte `surface` rayon 16, une ligne par
  information (52 px au moins) : icône en trait 20 px, libellé 15/500 et détail 12 `textMuted` à gauche,
  valeur 15/600 à droite, chevron si la ligne ouvre un écran ; traits `surfaceAlt`. Coche `good` =
  fait ou atteint. Point de couleur = niveau d'une alerte, toujours écrit aussi en mots.
- **Accueil du jour**, dans l'ordre :
  1. anneau de 132 px à gauche ; à droite, la pastille de la nuit et le conseil (style « constat ») ;
     dessous, la raison (13, `textSoft`) et la mention « Nuit décalée » s'il y a lieu ;
  2. « Ton plan du jour » : Effort (ouvre « Ton effort »), Expérience s'il y en a une (consigne du jour,
     « Expérience · jour 5 sur 20 · rappel à 13 h 30 », rappel omis une fois passé), Coucher (ouvre
     « Ta nuit ») ;
  3. « Ta nuit » : les 3 tuiles ;
  4. « À savoir » : alerte du jour (l'avis « Utile / Pas utile » se donne dans Alertes), protéines
     d'hier, journal une fois rempli ;
  5. bouton « Journal du matin », seulement tant qu'il n'est pas rempli.
- **Échelle de l'effort déjà fait** (23 décembre 2026), d'après le bas de la cible : rien de fait, « Effort
  conseillé · 40 à 60 min » (détail « En effort modéré ») et conseil du matin ; moins de la moitié, « À faire
  encore » et « *Il est temps de bouger* : tu es loin de ta cible. » ; de la moitié au bas, « Presque » et
  « *Tu y es presque* : une petite séance modérée suffit. » (détail des deux : « Déjà fait : 55 sur 60 à 90 ») ;
  dans la cible, « C'est fait » et « *Tu as bien bougé* aujourd'hui. » ; au-dessus, « Repos » et « *Place à la
  récupération* pour le reste de la journée. ». Corps fatigué ou semaine chargée : aucun encouragement (ligne
  « Effort restant » si la semaine est chargée).
- **Ligne Effort** : « Effort conseillé · 25 à 40 min », « 30 min au plus » ; « Repos » (derniers jours
  chargés ou cible dépassée) ; « C’est fait » ; « Très léger » ; « Calibration 12 / 28 », « Après ta
  nuit », « Pas assez mesuré », « À compléter », « En pause ».
- **Accueil du soir** (dès 18 h, réglage `display.eveningFromHour`, si une heure est conseillée et hors
  période) : « Ce soir » / « Couche-toi vers 22 h 45 » (Space Grotesk 600, 32) / « Tu te lèves vers
  6 h 30 demain. », qui ouvre « Ta nuit » ; « Ton plan » sans la ligne Coucher ; « Ce matin » (anneau
  de 72 px, état et raison, puis les tuiles) ; « À savoir ».
- **Période** : anneau gris centré, puis le bandeau de période à la place du conseil.
- **Écran « Ta nuit »** : heure conseillée (48), rappel de ce soir, barres des 7 nuits (96 px), « D’où
  vient cette heure » (lever prévu, sommeil visé, temps pour t’endormir, rattrapage, dette), phrase
  quand l'heure est limitée ou la dette non calculable, lumière du jour. Sans heure : la raison et l'action.
- **Écran « Ton effort »** : cartes « Cible d’effort du jour » et « Charge récente ».

### Étape 3 : Tendances et Sport
- **Tendances**, dans l'ordre :
  1. « Tes mesures » : 4 tuiles sur 2 colonnes (HRV, FC au repos, Sommeil, Poids) : libellé, moyenne sur
     7 jours, mot de tendance (« En hausse », « Stable », « En baisse », 13 `textSoft`, sans jugement ni
     couleur) et courbe de 30 jours sans axe (40 px, trait `bar` 2,5, dernier point `text`, interrompue les
     jours sans mesure). Un toucher ouvre le détail. Dessous : « Moyenne sur 7 jours, courbe sur 30 » ;
  2. « Ce que l'app a remarqué » : un seul résultat (son constat le plus sûr), « Pourquoi ? », puis le
     rappel « Un lien observé n'est pas une preuve de cause. ». Analyse nette, sinon probable, sinon lien
     observé le plus fort ; jamais un résultat contraire à la recherche ;
  3. trois lignes : « Toutes les découvertes » (nombre de résultats), « Mes expériences » (« Jour 6 sur 20 »),
     « Analyses en préparation » (nombre ; ligne absente s'il n'y en a pas).
- **Mot de tendance** : moyenne 7 jours comparée à la moyenne 30 jours ; « Stable » jusqu'à 20 min d'écart
  (sommeil), 1 bpm (FC au repos), 3 % (HRV) ; le poids garde sa règle sur 28 jours. Pas de mot avec moins de
  3 nuits sur 7 ou de 14 nuits sur 30, ni si une période touche les 7 derniers jours.
- **Découvertes** : « Ce que tes données montrent » (toutes les cartes), « Liens observés », puis « Parcours des
  liens » (Suivis, Disparus) et le sens des états.
- **Analyses en préparation** : une ligne par analyse, avec ce qu'il lui manque.
- **Sport** (titre « Sport », semaine au-dessus), dans l'ordre :
  1. « Séances à noter », seulement s'il y en a : une ligne par séance ;
  2. résumé de la semaine : « Séances » et « Zone 2 » (Space Grotesk 24/600, cible en petit, jauge `info` de
     8 px), puis la charge en une phrase (15, `textSoft`), **sans conseil** : le conseil du jour est à
     l'accueil. Ouvre « Ta semaine » ;
  3. « Force » : une ligne par exercice (1RM, tendance écrite en détail) ;
  4. « Corps » : poids, masse grasse (toujours « Estimation »), tour de taille (« Mesurer » sans mesure) ; le
     constat « Ton tour de taille a baissé de *2 cm* en un mois. » au-dessus quand il y en a un ;
  5. « Idée de la semaine », absente s'il ne manque rien ;
  6. bouton « Saisir ma séance de musculation ».
- **Écrans de détail de Sport** : « Ta semaine » (séances, activité, zones cardiaques, carte « Charge
  récente ») ; un écran par exercice (1RM en 48, tendance, une barre par semaine sur 12 semaines avec sa
  valeur, dernière barre dans la couleur de la tendance) ; Poids (avec la courbe lissée sur 8 semaines et les
  pesées écartées) ; Masse grasse ; Tour de taille (bouton de mesure) ; Idée de la semaine (carte suggestion).

### Étape 4 : Coach et Réglages
- **Navigation** : 4 onglets (Aujourd'hui, Tendances, Sport, Coach ; 5 depuis le lot 7, avec Programme). Réglages s'ouvre depuis l'en-tête de
  l'accueil (bouton rond 44 px, icône à curseurs), à côté des Alertes ; il remplace le drapeau.
- **Réglages**, un sommaire en lignes groupées (icône, titre, état en détail, chevron) :
  1. « Mettre en pause » seule dans sa carte : ouvre le panneau « Signaler une période » ; pendant une pause,
     le détail la nomme et la ligne ouvre « Mes périodes » ;
  2. « Mes cibles » (poids, protéines, calories, séances, zone 2, sommeil visé), « Mon profil » (année de
     naissance, sexe, FC max, ville ; détail « À compléter pour calculer ta charge » s'il manque), « Notifications »
     (récap, heures de silence, alertes, rappels, propositions d'ajustement ; le détail signale une
     proposition en attente), « Coach » (interrupteur, modèle, effacer la conversation), « Mes données »
     (sources, périodes, export, restauration, effacement).
  Chaque écran : retour, titre, les mêmes groupes et composants qu'avant.
- **Liens** : les cartes Charge et Cible d'effort ouvrent « Mon profil », la carte Nutrition « Mes cibles »,
  la carte « Le coach est désactivé » ouvre « Coach » dans les Réglages.
- **Coach** : titre « Coach » et bouton « historique » (masqué sans modèle ou coach désactivé), puis :
  1. « Ta semaine » (dates, « · provisoire » pour un bilan à la demande) : synthèse (Space Grotesk 21/600),
     « À faire cette semaine », actions numérotées, puis « Voir les chiffres » qui ouvre le bilan complet
     (ce qui a marché, ce qui coince, chiffres ouverts, « Relancer le bilan ») ;
  2. « De nouvelles données… » et « Relancer le bilan » seulement s'il y a du nouveau ou aucun bilan ;
  3. conversation, puis « Demande-lui » (pastilles de 44 px), champ de question en bas et une seule mention
     dessous : « Tout reste sur ton téléphone. Il n'invente pas de chiffre, et ce n'est pas un avis médical. »
  Le badge « 100 % sur ton téléphone » est retiré.
- **Historique** (coach) : deux lignes, « Bilans précédents » et « Conversations précédentes ».

## Écrans du lot 6b
Maquettes : canevas « Aube – Lot 6b, apprendre de mes données » (valeurs fictives). Aucun nouvel écran : des cartes
dans les écrans existants. Rien n'est lancé ni appliqué sans accord.

### Mes expériences : « Proposée pour toi » (étape 1)
- En haut de l'écran, sous la phrase d'aide ; absente sans candidat, pendant une expérience en cours ou une période.
- Carte au style de l'ajustement d'une alerte (`info` à 14 %, bordure 1 px) : libellé « Proposée pour toi », constat
  avec « semble » (« Le repas tardif *semble accélérer ton cœur* la nuit. On le vérifie ? »), certitude en mots et
  jours étudiés, nom et durée de l'expérience (`textSoft` 13), puis « Lancer » (principal, ouvre la présentation de
  l'expérience) et « Pas maintenant » (secondaire) côte à côte. Dessous, 12 : « « Pas maintenant » la met de côté
  pendant 60 jours. »
- Carte du lien concerné (Découvertes et Tendances) : dernière ligne « À vérifier par une expérience » (lien `#7DB8FF` 14/600,
  chevron, 44 px), qui ouvre Mes expériences.

### Découvertes : habitudes ensemble (étape 2)
- Carte d'une analyse dont l'effet a changé : sous la fourchette, encadré `surfaceAlt` (rayon 10, 13) «
  En tenant compte aussi du repas tardif, l'effet de l'alcool est *plus faible*. » (ou « plus fort », « change de
  sens »). Pas sur la carte résumée de Tendances.
- Habitudes impossibles à séparer : une carte à la place des deux, titre « Alcool et repas tardif », à droite
  « Ensemble 8 soirs sur 10 », constat, action « *Teste-les séparément* : une expérience ne change qu'une habitude à
  la fois. », puis le lien vers l'expérience.
- Contrôle des données : pour chaque habitude, effet avant et après la prise en compte des autres.

### Réglages > Mon profil : score ajusté (étape 3, pas avant mars 2027)
- Groupe « Ton score de récupération », seulement quand il y a une proposition ou un ajustement. Proposition : même
  carte que ci-dessus, gain en mots, trois lignes « avant → après » (HRV, FC au repos, Sommeil), « Tes scores passés
  ne changent pas. », « Appliquer » et « Garder l'actuel ».
- Une fois appliqué : date, poids choisis et bouton secondaire « Rétablir les poids d'origine ».

### Découvertes : récupération par sport (étape 4)
- Une seule carte pour tous les sports : constat, une ligne par sport (nom, nombre de séances, jours à droite, jauge de
  3 segments : 1 segment = 1 jour), certitude en mots, action, « Pourquoi ? ».
- Un sport sans assez de séances ou de nuits va dans « Analyses en préparation ».

### Coach (étape 5)
- Pas de nouvel élément : le résumé fourni au modèle s'enrichit.

### Levers choisis (23 décembre 2026)
- Réglages > Mes cibles, groupe « Mes levers » : une ligne par jour (lundi d'abord), heure réglable par quarts
  d'heure (− et +), « Auto » par défaut ; un jour réglé a un lien « Auto » pour revenir aux habitudes.
- « Ta nuit », groupe « Lever de demain » : « Demain, je me lève à » (ce seul jour, passe avant le semainier),
  lien « Revenir au réglage habituel ». La ligne « Lever prévu demain » devient « Lever choisi demain ».
- Rappel du coucher : « Couche-toi vers 22 h 45 pour un lever à 6 h 30. » ; le toucher ouvre « Ta nuit ».

### Cible d'effort atteinte (notification)
- « Cible d'effort du jour atteinte », « Tu as bien bougé aujourd'hui. » ; la toucher ouvre « Ton effort ».
- Réglages > Notifications : interrupteur « Cible d'effort atteinte » (activé par défaut).

## Écrans du lot 7
Maquettes : canevas « Aube – Lot 7, Programme » (valeurs fictives). Rien n'est appliqué sans accord.

### Barre de navigation (étape 3)
- 5 onglets : Aujourd'hui, Tendances, Sport, **Programme**, Coach. Icône de Programme : une montagne en trait fin.

### Onglet Programme (étapes 3 et 4)
- En tête : nom de l'objectif, pastille du verdict (« Dans les temps » `good`, « Un peu en retard » `mid`, « À revoir »
  `low`), « J-104 » en 48/700, puis phase et semaine (13, `textMuted`). C'est l'information principale de l'écran.
- « Cette semaine » : un constat, puis une ligne par séance (but et durée ; jour et activité faite ; pastille
  « Équivalent » `good`, « En partie » `mid`, « Autre apport » ou « À faire » neutre). La ligne ouvre l'analyse.
- « Mes cibles de la phase » : au plus 4 jauges `info`, « valeur sur cible » à droite.
- Deux lignes : « Rétroplanning » (prochaine étape) et « À préparer ».
- Sans programme : une phrase, le bouton « Créer un programme » et rien d'autre (sauf les programmes précédents, s'il y en a).
  Questionnaire commencé : son nom, « Reprendre » et « Abandonner cette préparation » (avec confirmation).
- « À compléter » (`infoText`) : montée, note d'effort ou séries manquantes. « Passée » (neutre) : plus de 2 jours après
  le jour prévu ; la sortie longue reste « À faire » jusqu'à dimanche.
- Verdict et cibles seulement une fois le programme commencé ; pas de verdict avant une semaine complète, ni pendant une
  période (« Programme en pause »).
- Séance faite en plus (elle ne sert aucune séance prévue) : dans la même liste, à sa date, pastille « En plus » ; le
  compte dit « N en plus ». Sous la liste, une phrase `mid` si elle met des jambes la veille de la sortie longue, ou si
  elle fait passer plus d'un quart de l'endurance en intense.
- Accueil : une ligne dans « Ton plan du jour » (montagne, but, durée, coche si faite), seulement s'il y a une séance ce
  jour-là. Si la récupération est basse ou la cible d'effort dépassée, elle rappelle que la cible passe d'abord.

### Questionnaire et résumé (étapes 3 et 6)
- Une question par écran, barre d'avancement, une phrase qui dit à quoi sert la réponse, choix d'au moins 56 px,
  « Suivant » (principal) et « Je ne sais pas » (secondaire).
- Résumé : avis (carte `info`, pastille « Réaliste » `good`, « Serré » `mid`, « Peu réaliste » `low`) avec sa raison et ce
  qui redonnerait de la marge ; réponses modifiables ; « Démarrer le programme » et « Garder pour plus tard ».
- Réponses gardées à chaque « Suivant » : on peut quitter et reprendre. Quand toutes les réponses sont là, « Voir le
  résumé » évite de tout reparcourir. Le bouton retour d'Android revient à la question précédente.
- Sans l'accord d'un médecin quand il en faut un : ni avis ni plan, une carte « Avant de commencer » et un bouton vers la
  question. Le choix unique ou multiple utilise `ChoiceOption` (56 px, contour et coche `info`).
- Étape 6 : la première question est l'objectif ; les suivantes, le résumé, les séances et les cibles en dépendent. Un
  champ lié à une réponse (trail, temps visé) apparaît sous le choix, sur le même écran. Force : séries sur la ligne de la
  séance (« squat 4 × 5 à 80 kg »), cible « 1RM estimé » montrée dès la première série notée.

### Rétroplanning (étape 3)
- Frise verticale : phase passée (point plein gris), en cours (point `info` et pastille), à venir (point vide) ; dates,
  but, étapes de contrôle avec leur état (« Fait » `good`, « À venir » neutre, « Pas atteinte » et « Montée manquante »
  `mid`). Dessous, « À préparer » : cases à cocher, puis « Modifier mes réponses » et « Arrêter le programme ».

### Analyse d'une séance (étape 4)
- Activité, verdict, une phrase ; « Pour ton programme » : prévu, ce qui est couvert, puis quoi garder dans la semaine.
- Lignes : « Corriger l'activité », « Rattacher à une autre séance », « Ajouter le fichier Suunto », « Changer la note
  d'effort » (musculation : « Saisir mes séries »). Jamais de pourcentage.
- Séance pas encore faite : ce qui est demandé, « Comment faire » en une phrase, « Compte aussi » (activités équivalentes).
- « Rattacher » ouvre la liste des séances de la semaine sous les lignes, avec « Aucune séance prévue » et, après un choix
  à la main, « Laisser Aube choisir ».

### Corriger l'activité (étape 1)
- Type d'origine toujours visible ; 7 types fréquents (le type choisi en tête s'il n'y est pas), puis « Voir tous les
  types » ; montée et poids du sac facultatifs pour la marche, la course et la montée ; « Toujours classer ainsi »
  (à la deuxième correction identique) ; « Enregistrer » et « Revenir au type d'origine ».
- Ouvert depuis « Note ta séance », la saisie des séries et « Ta semaine » (activités des 7 derniers jours).
- Réglages > Mes données, « Activités reclassées » : une ligne par règle, un toucher l'annule (absent sans règle).

### Séance Suunto (étape 2)
- **Importer de Suunto** (depuis Ta semaine, Sources de données et « Corriger l'activité ») : une phrase, « Choisir des
  fichiers FIT » (plusieurs à la fois), le résultat (importées, déjà importées, fichiers refusés avec leur raison) et les
  10 dernières séances. Un seul fichier lu ouvre directement sa séance.
- **Séance Suunto** : totaux lus (allure pour la course, vitesse de montée sinon, pauses comprises), puis « Réunie avec ton
  bracelet » : qui donne quoi, ou « Pas réunie ». Poids du sac facultatif. La séance est gardée dès l'import :
  « Enregistrer » garde le poids du sac. « Séparer les deux » (puis « Réunir avec le bracelet »), « Supprimer cette séance
  Suunto » (avec confirmation). Mention : « Aube garde ces totaux, jamais ton tracé GPS. »
- Ta semaine : totaux de la montre dans la ligne de l'activité ; « Montée manquante » sur une randonnée sans montée.

### Ajustement (étape 5)
- Même carte que l'ajustement d'une alerte : raison, lignes « avant → après », effet sur la date, « Appliquer » et
  « Garder le plan ». Pause pendant une période : « rien n'est compté en retard ».
- Onglet Programme : la carte (fond `info` teinté, raison, « Voir la proposition ») passe avant « Cette semaine » ;
  l'écran « Ajuster ton programme » montre seulement ce qui change, étapes de contrôle comprises. Retard important :
  « Viser des étapes plus courtes », « Garder le plan », puis « Autres choix » (date, temps).
- Résumé : carte « Augmenter ton volume ? » sous l'avis, plus longue sortie avant et après, « Passer à 8 h » (secondaire).
- **Changer de jour** (séance pas encore faite) : la ligne ouvre la liste des jours, « Vendredi · libre » ou « Jeudi ·
  échange avec force des jambes » ; un toucher suffit, la semaine se met à jour.
- **Organiser ma semaine** (ligne de l'onglet) : jours, interrupteur « Garder le week-end pour l'endurance », jour long,
  date d'effet, « Enregistrer ». Mêmes composants que la question « Jours » (`WeekPicker`).

## Écrans du lot 8
Bilans sportifs (F15). Valeurs des maquettes fictives ; textes et règles dans docs/BILANS_SPORT.md.

### Bilan sportif (écran commun)
- Retour, titre (« Mai », « Avril à juin », « 2027 », « Semaine 9 sur 24 »), dates en petit. Ordre fixe : En bref, actions
  précédentes, progrès par activité, ce qui marche, à améliorer, chiffres repliés.
- **Progrès par activité** : une ligne par activité (56 px au moins), nom et mesure « avant → après » à gauche, pastille à
  droite : « En progrès » `good`, « Stable » neutre, « En baisse » `mid`, « Pas assez de données » neutre. Pratique seule :
  « Plus de pratique » ou « Moins de pratique », neutre : jamais de vert sans niveau mesuré.
- **À améliorer** : une carte par point : constat (style « constat »), « À faire » en relief, « Réussi si » en petit, puis le
  bouton secondaire vers le bon écran quand il existe.
- **Actions précédentes** : pastille « Réussie » `good`, « En partie » `mid`, « En cours », « Pas encore » et « Impossible à
  vérifier » neutres.

- **Trimestre et année** : « Temps forts » ou « Records », puis « Équilibre », avant « Ce qui marche » ; « Tes priorités » remplace
  « À améliorer ». En bas : « Mettre à jour ce bilan » (bouton secondaire), dernier bilan de chaque type seulement.

### Onglet Programme : « Ta semaine »
- Carte entre le verdict et « Cette semaine » : une phrase, l'action, chevron vers le bilan. Une proposition d'ajustement
  passe avant. Détail : progrès, ce qui marche, à améliorer, prochaine étape, chiffres repliés.

### Coach
- Bilan long non lu : carte `info` teintée en haut, « Ton mois de mai », pastille « Nouveau », une phrase, « Lire le bilan ».
  Les autres bilans du même jour : une ligne chacun dans la même carte. Une fois lu, il va dans « Bilans précédents ».
- « Ta semaine » : partie « Sport » sous la synthèse (une phrase, pastilles des activités dont l'état a changé), puis les deux
  actions, celle du sport d'abord. Bilan ouvert : la même partie, suivie du constat qui justifie l'action sport.
- **Bilans précédents** : filtre Semaines, Mois, Trimestres, Années.

### Bilan du dimanche écrit par l'app, et « Tes questions »

- Carte « Ta semaine » : le titre en grand (21/600), deux phrases au plus en texte courant (15, interligne 22, relief
  possible), puis la partie « Sport » et les actions. Les anciens bilans gardent leur présentation.
- La pratique des activités tient en une phrase (« Ce mois-ci, tu fais plus de cross training. ») ; les lignes avec
  pastille restent pour les niveaux mesurés.
- Trait de séparation, puis section « Tes questions » (« Aujourd’hui ») : seuls les échanges du jour, et la ligne
  « Conversations précédentes ». Ensuite « Demande-lui ».
- Le bilan ne demande plus de modèle : sans modèle, il s'affiche, et la carte d'installation est dans « Tes questions ».
- Questions tapées : la réponse arrive en général tout de suite ; plus d’essais successifs affichés. Contrôle des
  données : carte « Questions sans réponse ».
- Textes et choix des phrases : docs/BILAN_SEMAINE_TEXTES.md.

### Actions de la semaine dernière

- Partie « Sport » du bilan du dimanche, après les activités : « Tes actions de la semaine dernière. Vérifié avec tes
  données. », une ligne par action avec sa pastille (Réussie, En partie, Pas encore, Impossible à vérifier).

### Changements de fond

- Tendances : section « Changements de fond » sous les mesures. Une phrase par changement, puis la mention « 3 dernières
  semaines, comparées aux 8 semaines d'avant ». Sinon une ligne en gris : aucun changement, ou pas assez de nuits.
- Bilan du mois : la même section, après les progrès ; absente si la comparaison est impossible.


## Écrans du lot 9
Maquettes : canevas « Aube – Lot 9, zone travaillée et remplacement » (valeurs fictives). Règles : F16.

### Zone travaillée (étape 1)
- « Ta séance » et « Note ta séance » : carte « Zone travaillée » au-dessus de l'effort, trois choix égaux de 56 px
  (« Haut », « Bas », « Complet »), sélection comme le sélecteur 1 à 5. Dessous, en petit, d'où vient la proposition et
  « Facultatif ». Un second toucher retire la réponse. Absente pour les autres activités.
- La même carte est en tête de « Corriger l’activité » (liste des activités de « Ta semaine ») : une séance déjà notée
  peut ainsi recevoir ou changer sa zone ; « Enregistrer » la garde.

### Remplacer une séance (étape 2)
- Séance pas encore faite : bouton secondaire « Remplacer cette séance » (absent si elle ne se remplace pas).
- Écran « Remplacer la séance » : la séance prévue en une phrase, « Par quoi ? » (6 activités fréquentes et « Voir tous les
  types »), « Intensité » (« Douce », « Intense »), puis « Ce que ça vaut » : pastille « Équivalent » `good`, « En partie »
  `mid`, « Pas équivalent » neutre, une phrase, la durée à viser. « Remplacer » (principal), « Garder la séance prévue ».
- Onglet Programme : la ligne de la séance dit « à la place : cross training », et « Revenir à la séance prévue » dans
  l'analyse.

### Rééquilibrer la semaine (étape 3)
- Un constat, puis les choix en cartes à un seul choix (deux au plus, et « La laisser passer »), « Valider ». Rien n'est
  changé sans ce toucher. Alerte du quart : une phrase en `mid` sous le verdict.

## Écrans du lot 10
Règles : F17. Aucun nouvel écran : deux écrans des Réglages gagnent des lignes. Valeurs fictives.

### Réglages > Mes données (étape 1)
Nouveau groupe « Sauvegarde automatique », au-dessus de « Tes données » :

```
SAUVEGARDE AUTOMATIQUE
  Sauvegarde chaque semaine            [ activée ]
  Dossier                              Choisir ›
  Dernière sauvegarde : dimanche 3 janvier
  Fichiers non chiffrés. Un dossier du téléphone ne protège pas
  d’une perte : copie-le aussi ailleurs.
```
- Sans dossier : toucher l’interrupteur affiche « Choisis d’abord un dossier. »
- Échec : la ligne de date devient « La dernière sauvegarde a échoué. Choisis de nouveau le dossier. »

### Réglages > Notifications (étapes 1 à 4)
Trois groupes remplacent le groupe « Rappels » ; les lignes existantes ne changent pas de texte.

```
HEURES
  Heure du récap · Début des heures de silence · Fin
RÉCAP DU MATIN
  Fatigue légère                       [ activée ]
  Bonne nouvelle                       [ activée ]
NOTIFICATIONS
  Alertes · Cible d’effort · Expérience · Coucher
  Bracelet silencieux                  [ activée ]
  Protéines du soir                    [ activée ]
  Séances restantes                    [ activée ]
  Bilan de la semaine prêt             [ activée ]
  Sauvegarde                           [ activée ]
```
- Chaque nouvelle ligne a une phrase d’aide qui dit quand elle part.
- Toucher une notification ouvre l’écran utile : bracelet silencieux → Sources de données ; protéines →
  accueil ; séances → Programme ; bilan → Coach ; sauvegarde → Mes données.

## Écrans du lot 11
Règles : F18. Aucun nouvel écran. Valeurs fictives.

### Journal du matin (étape 1)
Carte « Gêne » sous le ressenti, facultative :

```
UNE GÊNE QUELQUE PART ?
  [ Genou ] [ Pied ou cheville ] [ Hanche ]
  [ Dos ]   [ Épaule ]           [ Autre ]
  Genou      [ Légère ] [ Forte ]
```
- Zones : pastilles de choix, plusieurs possibles ; un second toucher retire la zone.
- Gêne de la veille : « Genou, depuis 4 jours » et deux choix égaux « Toujours là » et « Partie ».
- « Enregistrer » le journal enregistre la gêne.

### Programme (étape 2)
- Ligne d’une séance concernée : pastille « Genou » en `mid` à côté de « À faire ».
- Au-dessus de la liste, une seule carte : « Ton genou te gêne depuis 4 jours. » ; gêne légère : « *Reste doux*
  sur les séances signalées. » ; forte ou depuis 3 jours : bouton « Voir le remplacement » (écran « Remplacer
  la séance » du lot 9, avec « Garder la séance prévue ») ; depuis 14 jours : « Parles-en à un professionnel de
  santé. »

### « Ton effort » : les prochains jours (étape 3)
```
LES PROCHAINS JOURS
  Si demain tu…               Dans 3 jours, ta charge sera
  te reposes                  plus légère que d’habitude
  fais une séance douce       proche de ton rythme habituel
  fais une séance habituelle  un peu au-dessus de ton rythme
  Avec ton programme : proche de ton rythme dimanche.
  C’est un repère de charge, pas une prévision de ta forme.
```
- Charge non fiable ou trop peu de séances : une phrase à la place du tableau.

## Écrans du lot 12
Règles : F19. Valeurs fictives.

### Ajouter une séance (étape 1)
Bouton secondaire « Ajouter une séance » sous « Cette semaine ». Écran : type (fréquents, puis « Tous »),
jour en pastilles (aujourd’hui à dimanche), durée (− / +, pas de 5 min), « Douce » ou « Intense »,
avertissement en `mid` s’il y en a un, bouton « Ajouter ». Dans la semaine : ligne habituelle avec la
pastille « Ajoutée » (`infoText`) ; la toucher ouvre « Retirer la séance ».

### « Ta séance » et récap (étape 2)
- Carte d’exercice fermée : « Prévu : 4 × 5 à 80 kg » (13, `textSoft`) sous le nom.
- Récap du matin : « Prévu aujourd’hui : force des jambes, 45 min. »

### Séance du jour (étape 3)
```
AUJOURD’HUI
  Ta nuit conseille d’y aller doucement, et ta séance du jour (force des jambes) est exigeante.
  Je te propose de l’échanger avec jeudi (endurance douce).
  [ Échanger ]   [ Garder ]
```
Carte en teinte `info` en haut de l’onglet Programme. Sans jour possible : « *Fais-la en douceur*, ou
laisse-la passer. », sans bouton. Accueil : la ligne du programme ajoute « une proposition t’attend ».

## États à toujours prévoir
- **Calibration en cours** (< 28 jours) : pas de score coloré ; afficher « Calibration : n / 28 jours » et les valeurs brutes, sans jugement.
- **Donnée manquante** (nuit non synchronisée, Health Connect absent, permission refusée) : message clair et action proposée, jamais une valeur inventée.
- **Valeurs fictives** : uniquement dans les tests et les maquettes, jamais dans l'app livrée.

## Textes

Aube parle comme un coach qui te connaît : une phrase complète, un fait, une
action. Français, tutoiement.

### Règles
1. Une phrase avec un verbe, pas une étiquette. Les étiquettes courtes
   restent permises pour les titres de carte et les pastilles.
2. Constat, puis pourquoi, puis action, dans cet ordre ; l'action toujours
   en dernière ligne.
3. Un seul élément en relief par phrase : le chiffre qui compte ou
   l'action (composant d'emphase, voir « Relief »).
4. Le nom en clair d'abord, le sigle ensuite, à sa première apparition sur
   un écran : « variabilité cardiaque (HRV) ».
5. Ratios et écarts traduits en mots : « 45 % de plus que d'habitude »
   plutôt que « ratio 1,45 ».
6. Parler du signal, jamais d'une cause médicale : « ton corps montre des
   signes de fatigue », pas « infection qui commence ». Jamais de
   vocabulaire de diagnostic.
7. Pas de machinerie visible : vrais pluriels (jamais « (s) »), aucun
   message d'erreur technique (réservé à l'écran de diagnostic), pas de
   « à définir » mais une invitation (« Indique ton poids visé »).
8. Typographie française : apostrophe ’, guillemets « », espace insécable
   avant : ; ! ?

### Glossaire (un mot par notion)
| Notion | Mot retenu | À abandonner |
| --- | --- | --- |
| Plage de valeurs habituelle calculée sur tes nuits | ta norme (« dans ta norme », « sous ta norme ») | plage, plage normale, plage habituelle |
| Moyenne simple sur une période | ta moyenne sur N jours (toujours avec la durée) | « ta moyenne » seule |
| HRV | variabilité cardiaque (HRV), puis HRV | — |
| FC au repos | fréquence cardiaque au repos, puis FC au repos | FC seule |
| Charge aiguë / chronique | ta charge de la semaine comparée à ton rythme habituel | 7 j / 28 j, ratio |
| 1RM | force estimée (1RM), puis 1RM | — |
| Plage silencieuse | heures de silence | silence à partir de / jusqu'à |
| Poids | kg partout | kilos |
| Tout ce que le bracelet enregistre (marche, course, séance…) | activité | — |
| Activité d'au moins 45 minutes, ou musculation quelle que soit sa durée | séance | — |
| Avis donné sur une alerte | avis (« Utile », « Pas utile », « Fausse alerte ») | note, retour |
| Test sur soi avec jours tirés au sort (lot 5e) | expérience | essai, test, protocole |
| Ce que l'app demande de faire un jour d'expérience | consigne (« consigne du jour », « consigne suivie ») | instruction, règle |
| Fourchette de charge proposée pour la journée (lot 5e) | cible d'effort (un repère) | objectif, quota, strain |
| Somme sur 7 nuits de ce qui manque au sommeil visé (lot 6) | dette de sommeil (en heures et minutes) | déficit, retard, manque |
| Heure de coucher calculée pour ce soir (lot 6) | heure de coucher conseillée | heure idéale, objectif |
| Durée de sommeil réglée dans Mes cibles (lot 6) | sommeil visé | besoin, objectif de sommeil |
| Repas d'au moins 0,4 g de protéines par kg (lot 6) | repas protéiné | repas complet, bon repas |
| % de masse grasse d'une balance (lot 6) | masse grasse (estimation) | taux de gras, body fat |
| Plan daté vers un objectif (lot 7) | programme | plan d'entraînement, coaching |
| Étape mesurable du programme (lot 7) | étape de contrôle | jalon, milestone |
| Mètres montés (lot 7) | montée | dénivelé positif, D+ |
| Capacité mesurée dans une activité (lot 8) | niveau (« en progrès », « stable », « en baisse ») | performance, forme |
| Temps passé et nombre de séances (lot 8) | pratique (« plus de pratique ») | progrès, volume |
| Comparaison à même fréquence cardiaque (lot 8) | à fréquence cardiaque égale ; « à FC égale » sur une ligne courte | efficience, rendement |

### Relief
- Trois étages par carte : le constat en style « constat » (15–16 px),
  le chiffre clé ou l'action en relief, le détail en petit gris.
- Relief = gras (Inter 600) pour une action, police des chiffres
  (Space Grotesk 600) pour un chiffre, dans la couleur du texte principal.
  Jamais plus d'un élément en relief par phrase.
- Un même message n'apparaît qu'une fois par écran (pas d'état répété
  entre la pastille, la carte et le libellé).

### Exemples avant / après (le relief est entre astérisques)
| Avant | Après |
| --- | --- |
| Séance lourde OK | *Feu vert* pour une séance lourde aujourd'hui. |
| Récap incomplet · Synchronise ta nuit pour obtenir ton récap | Ta nuit n'est pas encore arrivée. *Ouvre Zepp* pour l'envoyer. |
| Pic de charge (au-dessus de 1,5) | Tu t'entraînes *45 % de plus* que d'habitude cette semaine. |
| Ta FC au repos est à +6 bpm de ta moyenne depuis 2 jours. Fatigue accumulée ou infection qui débute. | Ta fréquence cardiaque au repos est *6 battements au-dessus* de ta moyenne sur 30 jours depuis 2 jours : ton corps récupère moins bien. *Évite l'intensité aujourd'hui.* |
| Les jours avec alcool, tu dors 12 % de moins la nuit suivante. | Les soirs où tu bois de l'alcool, tu dors *12 % de moins*. |
| Bons points de la semaine : récupération 64 sur 100 en moyenne, zone 2 : 45 min pour 90 visées. | Ta récupération a tenu à *64 en moyenne*. En revanche, l'endurance douce manque : *45 min sur les 90 visées*. |
| Installé · prêt | Le coach est *prêt*. |
| L'enregistrement a échoué : <erreur technique> | Pas enregistré. *Réessaie dans un instant.* |

## Marche du quotidien (27 décembre 2026)

Courtes activités (« Autre entraînement » ou « Marche » : moins de 15 min, ou moins de 45 min au cœur calme). Détail de la semaine, liste des
activités : une seule ligne « Marche du quotidien », « N fois · durée », après les autres ; un toucher la déplie. Une
phrase `small` dit qu'elles comptent dans la charge, pas dans les bilans. Sur « Corriger l'activité », elles portent ce
nom ; « Enregistrer » les fait compter de nouveau, même sans changer le type.
