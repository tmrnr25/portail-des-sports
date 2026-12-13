// Champions du monde de F1 (donnees/f1-saisons.json, rempli par scripts/fetch-f1-seasons.mjs),
// reliés aux pilotes et constructeurs de la base quand le nom correspond.
import { getSport } from "./sport.js";
import { finder } from "./f1-api.js";

const files = import.meta.glob("../../donnees/f1-saisons.json", { eager: true, import: "default" });
const raw = Object.values(files)[0];
export const F1_CREDIT = { text: "Données des championnats F1 : Jolpica F1, licence CC BY-NC-SA 4.0", url: "https://github.com/jolpica/jolpica-f1" };

// Même règle de correspondance des noms que pour les résultats des Grands Prix
const matcher = (list) => { const d = finder(list, false), t = finder(list, true); return (name, loose = false) => (loose ? t : d)(name); };

export function f1Data() {
  const s = getSport("f1");
  const withGroup = (list) => (list || []).map((e) => s.ent.get(e.id)).filter(Boolean); // avec leur groupe, pour les liens
  const findDriver = matcher(withGroup(s.groups.main));
  const findTeam = matcher(withGroup(s.groups.second));
  const seasons = raw ? Object.values(raw.seasons).sort((a, b) => b.year - a.year).map((y) => ({
    ...y,
    drivers: y.drivers.map((d) => ({ ...d, ent: findDriver(d.name) })),
    constructors: y.constructors.map((c) => ({ ...c, ent: findTeam(c.name, true) })),
  })) : [];
  // Titres par pilote / constructeur (nom de l'API comme clé, pour compter aussi ceux sans fiche)
  const tally = (key) => {
    const m = new Map();
    for (const y of seasons) {
      if (!y.final) continue; // la saison en cours ne compte pas encore
      const c = y[key][0];
      if (!c) continue;
      if (!m.has(c.name)) m.set(c.name, { name: c.name, ent: c.ent, years: [] });
      m.get(c.name).years.push(y.year);
    }
    return [...m.values()].map((x) => ({ ...x, years: x.years.sort((a, b) => a - b) })).sort((a, b) => b.years.length - a.years.length || a.years[0] - b.years[0]);
  };
  const driverTitles = tally("drivers"), teamTitles = tally("constructors");
  const titlesOf = (ent) => [...driverTitles, ...teamTitles].find((x) => x.ent && x.ent.id === ent.id)?.years || [];
  return { s, seasons, driverTitles, teamTitles, titlesOf, updatedAt: raw?.updatedAt || null };
}
