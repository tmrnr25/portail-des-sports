# Portail des sports

Site statique généré à partir de la base Notion « Portail des sports » : tennis, cyclisme et Formule 1.
Chaque compétition, édition et joueur a sa page, et toutes les pages sont reliées entre elles.

## Comment ça marche

1. `scripts/fetch-notion.mjs` lit les bases Notion via l'API officielle, relie les éditions aux athlètes, équipes et compétitions, prépare les images et écrit un fichier par sport dans `src/data/`.
2. Astro fabrique une page HTML par compétition, édition et joueur (`src/pages/`).
3. Cloudflare héberge le résultat. Une action GitHub relance la construction chaque lundi.

Sans clé Notion, le site se construit avec un extrait de la base (`sample-data/tennis.json`), pratique pour tester.

## Hébergement sur Cloudflare (Workers)

Le site est hébergé comme fichiers statiques sur Cloudflare Workers (réglages dans `wrangler.jsonc`).

- Commande de construction : `npm run build`
- Commande de déploiement : `npx wrangler deploy`
- Variables de **construction** (Settings → Build → Variables and secrets) :
  - `NOTION_TOKEN` : la clé de l'intégration Notion (chiffrée)
  - `NODE_VERSION` : `22`

Chaque envoi de code sur la branche `main` reconstruit le site.

## Mise à jour

Le site se met à jour **automatiquement chaque lundi soir** (`.github/workflows/maj-hebdo.yml`) : il relit Notion et récupère le nouveau classement ATP.
Tu peux aussi lancer une mise à jour à la main : onglet **Actions → Mise à jour hebdomadaire → Run workflow** sur GitHub, ou depuis Cloudflare (Worker → Deployments → relancer la dernière construction).

Sans réglage supplémentaire, la tâche du lundi crée un commit vide que Cloudflare reconstruit. Pour éviter ces commits, on peut enregistrer un « deploy hook » :
1. Dans Cloudflare : Worker `portail-des-sports` → **Settings → Builds → Deploy Hooks**, créer un hook (branche `main`) et copier son adresse.
2. Dans GitHub : dépôt → **Settings → Secrets and variables → Actions → New repository secret**, nom `CLOUDFLARE_DEPLOY_HOOK`, valeur = l'adresse du hook.

### Classement ATP

Le classement vient de l'API BALLDONTLIE (offre gratuite), lu par `scripts/fetch-rankings.mjs` pendant la construction ; la clé est dans la variable de build Cloudflare `BALLDONTLIE_API_KEY`. Si la lecture échoue, le site se construit quand même, sans classement, et l'erreur s'affiche sur `/etat/`. Un joueur non retrouvé à cause de l'orthographe de son nom s'ajoute dans `scripts/classement-noms.mjs`.

GitHub met en pause les tâches planifiées d'un dépôt public sans activité depuis 60 jours ; il prévient par e-mail, et un clic dans l'onglet Actions les relance.

## Tes propres images

Les images de Notion sont récupérées automatiquement. Pour en remplacer ou en ajouter une, dépose un fichier dans :

- `images-perso/joueurs/<slug>.png` (par ex. `novak-djokovic.png`)
- `images-perso/tournois/<slug>.png` (par ex. `roland-garros.png`)

Le slug est la fin de l'adresse de la page (`/tennis/joueurs/novak-djokovic/`). Formats acceptés : png, jpg, jpeg, webp.

## Rapport de données

À chaque construction, le journal affiche le nombre de points à vérifier dans Notion (éditions sans date, sans vainqueur, liens vers des joueurs introuvables…). En local, le détail est dans `rapport-donnees.txt`.

## En local

```bash
npm install
npm run build        # avec NOTION_TOKEN=… pour les vraies données
npm run preview
```

Les noms des bases et des colonnes Notion utilisées sont dans `scripts/config.mjs` (tennis) et `src/sports/config.js` (cyclisme, F1 ; d'autres sports peuvent y être ajoutés). Un sport dont la lecture échoue est affiché vide sans bloquer le reste du site.

Images perso des autres sports : `images-perso/<sport>/<dossier>/<slug>.png`, par ex. `images-perso/f1/pilotes/charles-leclerc.png`, `images-perso/cyclisme/competitions/tour-de-france.png`.

### Champions du monde de F1

Les classements finaux pilotes et constructeurs de chaque saison viennent de l'API Jolpica F1 (licence CC BY-NC-SA 4.0 : la mention de source en bas des pages F1 concernées est obligatoire). Ils sont lus par `scripts/fetch-f1-seasons.mjs`, lancé par GitHub (`.github/workflows/f1-saisons.yml`) chaque lundi soir, et gardés dans `donnees/f1-saisons.json` : les saisons terminées ne sont plus redemandées, seule la saison en cours est relue. Pour relancer à la main : onglet **Actions → Saisons F1 → Run workflow**.

### Résultats des Grands Prix de F1

`scripts/fetch-f1-races.mjs` (lancé par la même tâche GitHub) garde les résultats de chaque saison dans `donnees/f1/courses-AAAA.json`, avec les qualifications complètes (depuis 1994) et les courses sprint (depuis 2021). `scripts/fetch-f1-seasons.mjs` garde les classements pilotes et constructeurs complets. Un fichier au format v1 est complété une fois, puis n'est plus redemandé. Au moment de la construction, `src/lib/f1-api.js` :
- source principale : ses résultats remplacent ceux de la base dans les éditions existantes, et les éditions manquantes sont ajoutées, y compris le Championnat du monde saison par saison ;
- affiche par leur nom, sans fiche, les pilotes et constructeurs absents de la base ;
- calcule les chiffres de carrière (Grands Prix disputés, victoires, podiums, pole positions, meilleurs tours, points recalculés au barème actuel 25-18-15-12-10-8-6-4-2-1) et la page `/f1/records/` ;
- traduit en français les pays, villes et circuits (tables `COUNTRY_FR`, `CITY_FR`, `CIRCUIT_FR`).
Les noms anglais des Grands Prix sont traduits par la table `EN_FR` de `src/lib/f1-api.js` : un Grand Prix inconnu y garde son nom anglais.

Avant 1994 la pole est déduite de la grille ; pour les voitures partagées des années 1950 (deux pilotes en pole), la table `POLE_FIX` de `src/lib/f1-api.js` donne le vrai poleman.

`src/lib/f1-stats.js` calcule, à partir des mêmes résultats :
- les records d'âge (plus jeunes et plus âgés vainqueurs, polemen et champions ; sans les 500 miles d'Indianapolis), les séries (victoires, podiums, poles consécutifs, victoires consécutives d'un constructeur), les hat-tricks (pole, victoire, meilleur tour : connus depuis 2004) et les victoires parties de loin, affichés sur `/f1/records/` ;
- les pages saison `/f1/saisons/AAAA/` (classements complets, calendrier avec poleman, vainqueur et vainqueur du sprint, graphique des points cumulés course + sprint, composant `src/components/PointsChart.astro`) ;
- les pages circuits `/f1/circuits/` (lieu, Grands Prix accueillis, les plus victorieux, poles, toutes les courses) ;
- sur les fiches constructeurs : saison par saison (classement, points, victoires, podiums, poles, pilotes) et les pilotes passés par l'écurie ;
- sur les fiches pilotes : les duels avec chaque coéquipier, saison par saison (qualifications : positions de qualification depuis 1994, place sur la grille avant ; course : seulement quand les deux pilotes sont classés) ;
- les pages par pays `/f1/pays/` : nationalité du pilote ou du constructeur (table `NAT_CODE`), Grands Prix comptés selon le pays du circuit. La nationalité des fiches pilotes renvoie vers la page du pays.

### Profils des coureurs (Wikidata)

`scripts/fetch-wikidata-riders.mjs`, lancé pendant la construction, cherche chaque coureur de la base dans Wikidata (même nom, métier « coureur cycliste » ; un nom porté par plusieurs personnes est laissé de côté) et récupère sa date de naissance, sa nationalité, sa taille, son poids et ses équipes successives. Wikidata est sous licence CC0 : aucune mention de source n'est exigée. Le résultat s'affiche sur les fiches coureurs, et le nombre de coureurs retrouvés sur `/etat/`.

## Recherche, comparateur, « Ce jour-là » et accueil

`src/lib/site.js` prépare les données transverses :
- **Recherche globale** : `/recherche.json` (nom, type, sport, adresse, détail) est chargé par la barre de recherche de l'en-tête au premier usage (`src/layouts/Base.astro`).
- **Comparateur** `/comparer/` : `/comparer/tennis.json` et `/comparer/f1.json` (palmarès, carrière, face-à-face en finale pour le tennis ; face-à-face en course et duels de coéquipiers pour la F1). L'adresse garde la sélection (`?sport=f1&a=…&b=…`) ; les fiches joueurs et pilotes ont un lien « Comparer ».
- **Ce jour-là** : `/ce-jour/MM.json` donne, pour chaque jour du mois, les victoires (date de fin des éditions de tennis et de cyclisme, date des Grands Prix). La page d'accueil choisit le jour dans le navigateur ; s'il n'y a rien ce jour-là, elle montre les jours voisins.
- **Accueil** : derniers résultats (tous sports) et records récents (record de victoires dans une même compétition battu ou égalé dans les 12 derniers mois), calculés à chaque mise à jour.

## Saisons, époques, rivalités, cyclisme, prochain Grand Prix, fiabilité

- **Saisons** : `/tennis/saisons/AAAA/` (tous les tournois par catégorie, les plus titrés, top 10 de fin d'année) et `/cyclisme/saisons/AAAA/` (courses par type avec leurs podiums).
- **Tennis** : `/tennis/epoques/` (décennie par décennie), `/tennis/rivalites/` (duos les plus souvent opposés en finale), `/tennis/classement-atp/` (classement de la semaine et classement par pays).
- **Historique du classement ATP** : la tâche GitHub `.github/workflows/classement-atp.yml` (chaque mardi) lit `/tennis/classement-atp.json` sur le site et l'ajoute à `donnees/tennis-classements.json` ; la courbe apparaît sur les fiches dès deux semaines enregistrées.
- **Cyclisme** (`src/lib/cyc-stats.js`) : `/cyclisme/pays/`, `/cyclisme/records/` (âges des vainqueurs de Grands Tours et Monuments, dates de naissance Wikidata), `/cyclisme/equipes/` (équipes Wikidata où au moins trois coureurs du site sont passés), et le comparateur (`/comparer/cyclisme.json`).
- **F1** : `donnees/f1-calendrier.json` (saison en cours et suivante) alimente le compte à rebours du prochain Grand Prix (`src/components/NextGP.astro`, sur l'accueil et la page F1). Les résultats gardent le statut de fin de course (7e valeur) : arrivées et causes d'abandon sur les fiches, fiabilité sur `/f1/records/`. Les pilotes non qualifiés ou non partants ne comptent plus comme départs.

## Matchs et classements ATP (base de Jeff Sackmann)

`scripts/fetch-sackmann.mjs` (à relancer à la main) lit une copie d'archive de la base tennis_atp de Jeff Sackmann (licence CC BY-NC-SA 4.0, crédit en pied de page des pages qui l'utilisent) et écrit `donnees/tennis-sackmann/` : matchs du circuit principal depuis 1968 (un fichier par an), classement (semaines n° 1 et top 10 calculées sur la durée réelle, gel de 2020 non compté ; meilleur classement ; un point par mois pour la courbe) et joueurs.

`src/lib/tennis-sack.js` relie les fiches Notion (même nom, date de naissance pour les homonymes) et les éditions (même année, même vainqueur, même finaliste) : score de la finale, taille du tableau, têtes de série et scores des huitièmes à la finale sur les éditions ; bilans par catégorie et par surface, face-à-face complets, courbe de classement et plus longue série de victoires sur les fiches ; rivalités et comparateur sur tous les matchs. Les forfaits ne comptent pas. Semaines n° 1 et top 10 : le plus grand chiffre entre la fiche et la base ; bilan en matchs : celui de la fiche s'il existe.

Compléments automatiques (quand la fiche Notion ne les a pas) : demi-finalistes, quart-de-finalistes (phase de groupe pour les Finals) et huitièmes des Grands Chelems des éditions reliées (joueurs sans fiche affichés sans lien, `e.extra`), médaille de bronze olympique, statut de la finale d'après le score (abandon, forfait, disqualification), naissance, taille, main et nationalité des joueurs, top 10 de fin d'année 1973–2025 (ordre : base Notion « Classement fin de saison », puis Sackmann, puis l'API).

Pages éditions de tennis : quand l'édition est reliée à la base Sackmann, le tableau final est un tableau à élimination (`editionBracket` dans `src/lib/tennis-sack.js`, construit en remontant depuis la finale) avec les scores et les têtes de série : huitièmes pour les Grands Chelems, demi-finales pour les Finals (phase de groupe en dessous), quarts sinon ; match pour le bronze aux Jeux. Sinon, l'ancien tableau par colonnes (données Notion).

## Présentation du tennis (décembre 2026)
- Sous-menu tennis dans la barre du site (`src/layouts/Base.astro`, `TNAV`) : la rubrique active se déduit de l'adresse.
- Onglets entre pages sœurs (`src/components/Tabs.astro`) : Classements (classement-atp, classements, fin-de-saison) et Histoire (epoques, rivalites).
- `/tennis/tournois/` : liste complète des tournois ; l'accueil ne montre que les grandes catégories.
- Fiche joueur en quatre parties (Résumé, Palmarès, Matchs, Exploits) ; bilan par surface fusionné (titres, finales, matchs).
- Tableaux longs : attribut `data-limit="10"` → « Voir plus » (script dans Base) ; en-têtes collés sous les barres (`--stick`).
- Lexique du tennis : `/tennis/records/#lexique`, lié dans le pied de page des pages tennis.
- Piège du compilateur Astro : un `<b>` dans une cellule de tableau peut être « rouvert » après le tableau ; utiliser `<span class="b">`.
