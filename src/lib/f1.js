// Champions du monde de F1 (donnees/f1-saisons.json, rempli par scripts/fetch-f1-seasons.mjs),
// reliés aux pilotes et constructeurs de la base quand le nom correspond.
import { getSport } from "./sport.js";

const files = import.meta.glob("../../donnees/f1-saisons.json", { eager: true, import: "default" });
const raw = Object.values(files)[0];
export const F1_CREDIT = { text: "Données des championnats F1 : Jolpica F1, licence CC BY-NC-SA 4.0", url: "https://github.com/jolpica/jolpica-f1" };

const norm = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
function matcher(list) {
  const exact = new Map(), last = new Map();
  for (const e of list) {
    exact.set(norm(e.name), e);
    const w = norm(e.name).split(" ");
    const k = `${w.at(-1)} ${w[0]?.[0] || ""}`;
    last.set(k, last.has(k) ? null : e); // null : plusieurs candidats
  }
  return (name, loose = false) => {
    const n = norm(name);
    if (exact.has(n)) return exact.get(n);
    if (loose) { // constructeurs : « Red Bull » ↔ « Red Bull Racing »
      // un nom contient l'autre, mot pour mot (« Ferrari » ↔ « Scuderia Ferrari »)
      const has = (a, b) => ` ${a} `.includes(` ${b} `);
      const c = list.filter((e) => { const m = norm(e.name); return has(m, n) || has(n, m); });
      return c.length === 1 ? c[0] : null;
    }
    const w = n.split(" ");
    return last.get(`${w.at(-1)} ${w[0]?.[0] || ""}`) || null;
  };
}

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
