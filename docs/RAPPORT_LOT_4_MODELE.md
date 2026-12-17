# Rapport du lot 4 – Choix du moteur et du modèle du coach

Statut : **terminé**. Choix de l'utilisateur (15 novembre 2026) : **LFM2.5 1.2B Instruct, quantification Q4_K_M, avec llama.rn**.

| Fichier retenu | Valeur |
| --- | --- |
| Nom | `LFM2.5-1.2B-Instruct-Q4_K_M.gguf` |
| Taille | 730 895 168 octets |
| Empreinte SHA-256 | `b1b3de114215d9507409a662a501a631095a479a419584e8a2ded6304b19b4f5` |
| Adresse de téléchargement (version figée) | https://huggingface.co/LiquidAI/LFM2.5-1.2B-Instruct-GGUF/resolve/8ed288026e23958ad9dfa92d53ed773a8eee7125/LFM2.5-1.2B-Instruct-Q4_K_M.gguf |

L'empreinte a été vérifiée : elle est identique à celle publiée par Hugging Face.

Ce rapport ne contient que des informations techniques et des mesures faites sur des **données fictives**. Aucune donnée de santé réelle.

## 1. Contraintes

- Téléphone : Samsung Galaxy S21 5G, 8 Go de RAM, pas de Gemini Nano.
- 100 % local : aucun appel réseau, APK de production sans permission Internet.
- Modèle ouvert d'environ 1 à 1,5 milliard de paramètres, quantifié, fichier d'environ 1 Go, importé à la main.
- Projet : Expo SDK 58, React Native 0.88, nouvelle architecture, `react-native-worklets` 0.13.0.

## 2. Moteurs comparés

| Critère | llama.rn | react-native-executorch |
| --- | --- | --- |
| Version | 0.12.9 (stable, août 2026) ; 0.13.0-rc.11 (version d'essai, novembre 2026) | 0.11.0 (stable, octobre 2026) |
| Format des modèles | GGUF : un seul fichier, des milliers de modèles disponibles | `.pte` : modèle + 2 fichiers de tokenizer, seulement les modèles convertis par l'éditeur (Llama 3.2, Qwen 2.5 / 3 / 3.5, LFM2.5, SmolLM2, Phi-4 Mini…) |
| Compatibilité avec le projet | Aucune exigence de version déclarée ; plugin Expo fourni | `react-native-worklets` de 0.10 à 0.13 : notre 0.13.0 convient |
| Dépendances ajoutées | Aucune | `react-native-blob-util` (obligatoire, sert aux téléchargements), adaptateur Expo + `expo-asset`, `react-native-device-info` |
| Réseau | Aucun code de téléchargement | Contient du code de téléchargement, inutilisé si on donne un chemin local ; bloqué de toute façon en production (pas de permission Internet) |
| Import manuel | 1 fichier à choisir | 3 fichiers à choisir |

**Première lecture** : llama.rn colle mieux aux règles du projet (un seul fichier, aucune dépendance réseau, choix de modèles libre).

**Décision (15 novembre 2026)** : pour alléger le test, ExecuTorch est écarté sur dossier, sans mesure sur le téléphone. En plus des points ci-dessus, son installation a montré que `react-native-blob-util` ajoute des permissions réseau (à bloquer) et que la bibliothèque contient une télémétrie, active par défaut lors des téléchargements de modèles (coupée dans le banc d'essai). Il sera retiré du code après le choix du modèle.

## 3. Modèles candidats

| Modèle | Taille | Français | Licence (usage personnel) | Disponible pour |
| --- | --- | --- | --- | --- |
| Llama 3.2 1B Instruct (Meta) | 1,2 Md | Langue officiellement prise en charge ; légèrement devant Qwen 2.5 1.5B au banc d'essai français COLE | Llama 3.2 Community License : usage personnel autorisé. La restriction européenne ne vise que les modèles multimodaux (images), pas ce modèle texte | llama.rn et ExecuTorch |
| Qwen 2.5 1.5B Instruct (Alibaba) | 1,5 Md | Bon, multilingue | Apache 2.0 : libre | llama.rn et ExecuTorch |
| LFM2.5 1.2B Instruct (Liquid AI) | 1,2 Md | Français pris en charge officiellement ; conçu pour les téléphones | LFM Open License v1.0 : libre sauf pour les entreprises de plus de 10 M$ de chiffre d'affaires | llama.rn et ExecuTorch |

Écartés :
- **Gemma 3 1B** : licence propre à Google et aucune donnée sur son français à cette taille.
- **Gemma 4 E2B** et **Qwen 3.5 2B** : trop gros pour la cible (fichiers de 1,3 à 3 Go).
- **Qwen 3.5 0.8B** : en dessous de la taille visée.

**Retenus pour le test (15 novembre 2026)** : 2 modèles seulement, avec llama.rn, en quantification Q4_K_M :
- Llama 3.2 1B Instruct (`Llama-3.2-1B-Instruct-Q4_K_M.gguf`, 808 Mo) : le seul candidat avec un résultat publié en français ;
- LFM2.5 1.2B Instruct (`LFM2.5-1.2B-Instruct-Q4_K_M.gguf`, 731 Mo) : le plus léger, conçu pour les téléphones.

Qwen 2.5 1.5B est mis de côté : c'est le plus gros fichier (1,1 Go), donc probablement le plus lent.

Piste de secours si le français déçoit : **Luth-LFM2-1.2B**, une version de LFM2 spécialement entraînée en français (publiée à EACL 2026, licence LFM 1.0, disponible en GGUF pour llama.rn).

Les tailles et licences sont à reconfirmer sur la fiche officielle de chaque modèle au moment du téléchargement.

## 4. Mesures sur le S21

Méthode : écran temporaire « Banc d'essai du coach » (ouvert depuis le diagnostic) dans l'APK de développement. Réglages communs : contexte de 4 096 jetons, 4 fils de calcul, processeur seul (le GPU Mali du S21 n'est pas pris en charge par l'accélération OpenCL de llama.rn), température 0,3, au plus 300 jetons par réponse. La mémoire est celle de toute l'app (PSS Android). Le banc signale aussi les nombres de la réponse absents du résumé fictif (indice de chiffre inventé).

Connexion : par câble USB (`adb reverse tcp:8081 tcp:8081`), le Wi-Fi de l'ordinateur étant classé « Public » par Windows.

### Vitesse

| Mesure | Llama 3.2 1B | LFM2.5 1.2B |
| --- | --- | --- |
| Chargement du modèle | 5,5 s | 4,6 s |
| Écriture (bilan / pourquoi / question) | 7,5 / 13,4 / 21,5 mots/s | 17,6 / 18,5 / 14,9 mots/s |
| Écriture, en jetons | 11,5 à 21,5 jetons/s | 24 à 27 jetons/s |
| Lecture du résumé, 1re demande | 12,8 s | 8,4 s |
| Lecture du résumé, demandes suivantes | 0,7 à 1,0 s | 0,4 à 8,6 s |
| Durée totale du bilan | 26,6 s | 13,1 s |

Les réponses courtes de Llama (« Je ne sais pas. ») faussent sa vitesse sur les demandes 2 et 3 : la mesure utile est celle du bilan. La lecture des demandes suivantes est plus rapide quand llama.rn réutilise le début commun (consignes et résumé) gardé en mémoire.

**Mémoire** : 579 Mo (Llama) et 587 Mo (LFM2.5), identiques avant et après le chargement. La mesure (PSS du processus) ne compte manifestement pas le fichier du modèle, lu directement sur le stockage (« mmap ») : **chiffre non fiable**, à ne pas utiliser. Aucun des deux modèles n'a fermé l'app.

### Qualité (données fictives)

Aucun nombre absent du résumé dans les 6 réponses.

- **Llama 3.2 1B** :
  - bilan structuré, mais il mélange les chiffres (« jours sous 40 » attribué au sommeil alors que c'est le score de récupération ; « écart de coucher inférieur à 95 » alors qu'il vaut 95) ;
  - affirmation sans appui (« les séances de force ont été très efficaces ») et faute de français (« écartes ») ;
  - « Pourquoi ? » et question libre : simple « Je ne sais pas », alors que l'information était dans le résumé.
- **LFM2.5 1.2B** :
  - français fluide, tutoiement respecté, réponses aux 3 demandes ;
  - « Pourquoi ? » correct (charge en hausse, séance légère ou de mobilité demain) ;
  - mais réponses vagues, sans aucun chiffre, et deux erreurs de sens : « progression en récupération » (le score baisse, 58 contre 66) et « bonne nutrition en protéines » (1,5 g/kg pour une cible de 1,8, sous la cible 4 jours sur 7) ;
  - formules parasites (« Qu'dis-tu ? »).

**Leçon pour la suite** : la vérification des nombres ne suffit pas. Un nombre peut exister dans le résumé et être mal utilisé. Le résumé (étape C2) devra être écrit pour un petit modèle : des phrases courtes avec le verdict déjà calculé par l'app (« Protéines : sous la cible, 4 jours sur 7 ») plutôt que des noms de champs (`ecart_coucher_min`). Les consignes (étape C3) devront demander de citer ces verdicts.

### Point de départ avant l'étape C2 (15 novembre 2026)

Même banc d'essai, avec le modèle installé par l'écran « Modèle du coach » et l'ancien résumé fictif (noms de champs JSON). Chargement 5,4 s ; bilan 10,9 mots/s (16,6 s), « Pourquoi ? » 15,1 mots/s, question libre 12,6 mots/s : plus lent qu'au premier test (téléphone chaud ou mode économie d'énergie possibles, à surveiller).

Qualité : aucun nombre inventé, mais aucun chiffre cité ; erreurs de sens (« bonne gestion du sommeil » malgré 3 nuits sous 6 h ; protéines non signalées sous la cible) ; formules creuses et « consulte un professionnel » répété. Ce constat a guidé l'étape C2 : un résumé en phrases, avec le verdict déjà calculé par l'app.

## 5. Recommandation

**LFM2.5 1.2B avec llama.rn**, pour 3 raisons :
1. **Deux fois plus rapide** : un bilan en 13 s au lieu de 27 s, environ 17 mots/s.
2. **Utilisable sur les 3 usages** : Llama refuse 2 demandes sur 3.
3. **Meilleur français**, et le fichier le plus léger (731 Mo).

Ses erreurs de sens sont réelles. Elles se traitent par un résumé plus explicite (C2) et par les garde-fous (C3), et seront revérifiées sur le vrai résumé. Licence LFM Open License v1.0 : usage personnel autorisé.

Si le français reste insuffisant après C2 et C3 : essayer Luth-LFM2-1.2B, la version de LFM2 entraînée en français, même moteur, sans changement de code.

**Suite (15 novembre 2026, étape C6)** : Luth-LFM2-1.2B (quantification Q4_K_M de mradermacher, 731 Mo, empreinte dans le README) a été essayé sur les questions libres et jugé meilleur à l'usage par l'utilisateur. Décision : **les deux modèles restent acceptés**, un seul installé à la fois, pour pouvoir comparer leurs performances dans le temps (bouton « Changer de modèle »). Toute modification des consignes du coach se vérifie avec les deux.

## 6. Mémoire et libération du modèle (étape C8, 15 novembre 2026)

Mesure sur le S21 avec l'APK de développement et le modèle Luth-LFM2 1.2B, relevé toutes les 2 secondes depuis l'ordinateur (câble USB). Deux indicateurs : le fichier `.gguf` est-il ouvert en mémoire par l'app (carte mémoire du processus, `/proc/<pid>/maps`), et la mémoire totale de l'app (PSS, `dumpsys meminfo`). Cette fois, le PSS compte bien le modèle (contrairement à la mesure du test de faisabilité).

| Moment | Fichier du modèle en mémoire | Mémoire de l'app |
|---|---|---|
| Onglet Aujourd'hui, avant le coach | non | environ 0,4 Go |
| Question dans l'onglet Coach | oui | environ 1,9 Go |
| Onglet Coach quitté | non, en 10 s au plus | environ 0,4 Go |
| « Pourquoi ? » ouvert (Tendances) | oui | environ 1,9 Go |
| « Pourquoi ? » fermé | non, en 6 s au plus | environ 0,4 Go |
| Question, puis bouton d'accueil pendant la réponse | oui, puis non en 3 s au plus | environ 1,9 Go, puis 0,4 Go |

Conclusion : le modèle n'est chargé que sur l'onglet Coach ou pour un « Pourquoi ? », un seul à la fois, et il est libéré dans les trois cas de sortie, y compris quand l'app passe en arrière-plan. Pendant l'usage, l'app occupe environ 1,9 Go sur les 8 Go du téléphone (le fichier de 0,7 Go, la mémoire de travail du modèle pour 4 096 jetons de contexte et l'app elle-même) ; l'app ne s'est pas fermée. La version de production, sans les outils de développement, utilise un peu moins.

## 7. Essai de modèles plus gros (décembre 2026)

**Pourquoi** : depuis le 15 décembre 2026, le téléphone est un Google Pixel 11 (12 Go de mémoire vive, puce Tensor G6) au lieu du S21 (8 Go). Gemma 4 E2B et Qwen 3.5 2B avaient été écartés au lot 4 seulement pour leur taille (section 3). À l'usage, les modèles de 1,2 milliard de paramètres respectent mal le format du bilan (actions non numérotées, écrites au futur), se répètent et inventent des notions (« récupération douce ») : des défauts qu'un modèle plus gros fait en général moins.

**Fichiers acceptés** (liens figés et empreintes dans le README) :

| Modèle | Fichier | Taille | Licence |
| --- | --- | --- | --- |
| Gemma 4 E2B (Google), conversion Q4_0 de ggml-org | `gemma-4-E2B-it-Q4_0.gguf` | 2,8 Go | Apache 2.0 |
| Qwen 3.5 2B (Alibaba), quantification Q4_K_M d'Unsloth | `Qwen3.5-2B-Q4_K_M.gguf` | 1,3 Go | Apache 2.0 |

Le moteur déjà installé (llama.rn 0.12.9) prend en charge ces deux architectures : aucune nouvelle dépendance ni permission. Ces modèles « réfléchissent » d'abord par défaut : la réflexion préalable est coupée (`enable_thinking: false`), pour que la réponse tienne dans la longueur limitée.

**Méthode** : un modèle installé à la fois (« Changer de modèle »), quelques jours chacun, avec les mêmes usages (bilan, « Relancer le bilan », questions, « Pourquoi ? »). Mesure : carte **Essais du coach** de Contrôle des données, par modèle : rédactions acceptées du premier coup, après un nouvel essai, synthèse gardée avec les actions de l'app, remplacées par le texte de l'app, et durée moyenne (chargement compris). Jamais le texte ni une valeur de santé. Qualité d'écriture : jugement de l'utilisateur.

**Banc d'essai sur ordinateur (17 décembre 2026)** : mêmes consignes que l'app (extraites du code), résumé fictif des tests (`src/domain/__fixtures__/coach.ts`), même moteur que l'app (llama.cpp), processeur seul, température 0,3. Vitesses non comparables au téléphone.
- **LFM2.5 1.2B** : fautes (« ton semaine »), contresens (« porter un peu plus de charge » alors qu'elle est trop haute), format du bilan mal suivi (numéros sans point, actions en double, phrase finale ajoutée).
- **Gemma 4 E2B** : français propre, format respecté à chaque essai, actions à l'impératif ; mais synthèse courte et générique, et deux bilans sur trois disaient la charge en hausse « positive » (refusés par le contrôle de l'app).
- **Consignes revues** (synthèse de 3 ou 4 phrases : ce qui a marché, ce qui coince, pourquoi c'est important pour la récupération ou la progression ; verdicts jamais présentés comme positifs ; actions concrètes) : avec Gemma, 4 bilans sur 4 acceptés par le contrôle, sans phrase retirée, synthèse qui relie les points (« Ces éléments nuisent à ta récupération et freinent ta progression ») ; LFM2.5 : 1 bilan sur 3 accepté.

**Premier essai sur le téléphone avec Gemma (17 décembre 2026)** : synthèse plus longue mais hachée, une réussite inventée (« Tu as fait une séance d'entraînement ») une semaine où rien n'avait marché, un point de « ce qui coince » oublié, et une explication creuse (« Cela impacte ta récupération »). Reproduit au banc d'essai sur une semaine fictive équivalente (charge en baisse, sommeil court, zone 2 manquante). Corrections :
- une raison par point, écrite par l'app sans chiffre (`why` des règles `coach.weekly`, settings.ts), donnée au modèle ;
- une phrase par point, avec sa raison dans la même phrase ; sans rien qui ait marché, consigne de n'inventer aucune réussite ;
- contrôle : charge en baisse dite « équilibrée » ou « normale » refusée ; un objectif (« Priorise un sommeil suffisant ») n'est plus lu comme un verdict contredit ; bouts de consigne recopiés retirés (« Elles visent ce qui coince »).

Résultat au banc d'essai : Gemma, 7 bilans sur 7 acceptés sur les deux semaines fictives, par exemple « Ta charge d'entraînement est en baisse, ce qui risque de faire retomber ta forme. Ton sommeil reste sous la durée visée, ce qui empêche ton corps de récupérer et de consolider tes progrès. L'endurance douce manque, ce qui nuit à ton fond et à ta récupération entre les séances intenses. » LFM2.5 : bilans acceptés après retrait des phrases fautives, mais toujours confus (consignes recopiées, contresens).

**Réponses aux questions (17 décembre 2026)** : sur le téléphone, Gemma répondait « Oui. » à des questions en « Comment… », sans action, et présentait une baisse de charge comme une bonne nouvelle. Corrections : le modèle reçoit maintenant les verdicts de l'app (ce qui marche, ce qui coince) et leurs raisons pour les rubriques de la question ; une question ouverte (« Comment… », « Pourquoi… ») est demandée sans oui ni non, et un « Oui. » de tête y est retiré ; une réponse sans ligne « Action : » est refusée ; les relances proposées suivent le verdict (charge en baisse : « Comment reprendre l'entraînement progressivement ? »). Au banc d'essai, sur la semaine fictive à charge en baisse, Gemma répond par exemple « Cela laisse retomber la forme construite les semaines précédentes. Action : Augmente ta charge d'entraînement. »

**Résultat** : à compléter après l'essai sur le téléphone (mesures par modèle, choix retenu).

## Sources

- npm : `llama.rn`, `react-native-executorch`, `react-native-executorch-expo-resource-fetcher` (versions et dépendances déclarées, consultées le 14 novembre 2026)
- [Documentation react-native-executorch : prise en main](https://docs.swmansion.com/react-native-executorch/docs/fundamentals/getting-started) et [chargement des modèles](https://docs.swmansion.com/react-native-executorch/docs/fundamentals/loading-models)
- [Dépôt llama.rn](https://github.com/mybigday/llama.rn)
- [COLE, banc d'essai de compréhension du français](https://arxiv.org/pdf/2510.05046)
- [Luth : spécialisation française des petits modèles](https://arxiv.org/abs/2510.05846v2) et [Luth-LFM2-1.2B-GGUF](https://huggingface.co/kurakurai/Luth-LFM2-1.2B-GGUF)
- [FAQ Llama (restriction UE limitée aux modèles multimodaux)](https://www.llama.com/faq/)
- [Fiche LFM2.5 1.2B Instruct](https://huggingface.co/litert-community/LFM2.5-1.2B-Instruct)
- [Qwen 3.5 2B](https://huggingface.co/Qwen/Qwen3.5-2B), [Gemma 4 sous licence Apache 2.0](https://the-decoder.com/googles-gemma-4-is-now-available-with-apache-2-0-licensing-for-the-first-time/)
