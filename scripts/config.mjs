// Identifiants des bases Notion du « Portail des sports ».
// Ce sont les « data sources » (collection://…) visibles dans Notion.
export const TENNIS = {
  competitions: "2df0d481-baea-81d1-9067-000bd08e3b22", // COMPÉTITIONS (toutes disciplines)
  editions: "3100d481-baea-8109-9f60-000bfb4f59aa",     // Editions Tennis
  players: "3100d481-baea-8001-8c3b-000b8acb2f65",      // 🏆 Classement (joueurs)
  zones: "2a70d481-baea-8039-8001-000b130252c8",        // Zones Géographiques (pays)
  yearEnd: "33f0d481-baea-8010-a768-000b7a39f98b",      // Classement fin de saison (Archives — Top 10 de fin de saison)
};

// Noms des colonnes Notion utilisées. À modifier ici si une colonne est renommée.
export const COLS = {
  comp: {
    name: "Nom", category: "Catégorie actuelle", surface: "Surface actuelle",
    city: "Ville", created: "Création", disappeared: "Disparition", logo: "Logo", zone: "Zone Géographique",
    court: "Court Central", capacity: "Capacité", // fiche identité (facultatif)
  },
  edition: {
    name: "Tournoi", date: "Date", surface: "Surface", category: "Catégorie", comp: "Compétitions Tennis",
    winner: "Vainqueur", finalist: "Finaliste", semi: "Demi-finaliste", quarter: "Quart de finaliste", r16: "1/8 de finaliste", place: "Lieu",
    bronze: "Médaille de bronze", // facultatif (Jeux olympiques)
    finalStatus: "Statut finale", // facultatif : Non jouée, Abandon, Forfait, Disqualification
    // Scores et têtes de série (facultatif, utilisés quand la base Sackmann n'a pas l'édition)
    finalScore: "Score finale", seedW: "TdS vainqueur", seedF: "TdS finaliste", seeds: "Têtes de série",
    sfScores: "Scores 1/2 finales", qfScores: "Scores 1/4 de finale", r16Scores: "Scores 1/8 de finale",
  },
  player: {
    name: "Joueurs", best: "Meilleur classement", retired: "Retraité", photo: "Photo", nationality: "Nationalité",
    // Profil (facultatif)
    birth: "Date de naissance", height: "Taille", hand: "Main forte", backhand: "Revers", pro: "Début en pro", retiredYear: "Fin de carrière",
    // Chiffres de carrière (facultatif)
    wins: "Victoires", losses: "Défaites", weeksNo1: "Semaines n°1", weeksTop10: "Semaines Top 10",
  },
  zone: { name: "Nom" },
  yearEnd: { year: "Année", ranks: ["Premier", "Deuxième", "Troisième", "Quatrième", "Cinquième", "Sixième", "Septième", "Huitième", "Neuvième", "Dixième"] },
};
