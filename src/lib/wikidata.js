// Profils des coureurs tirés de Wikidata (src/data/wikidata-cyclisme.json, écrit par scripts/fetch-wikidata-riders.mjs).
const files = import.meta.glob("../data/wikidata-cyclisme.json", { eager: true, import: "default" });
const W = Object.values(files)[0];
export const wikidataCycling = W || null;

const fr = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
const ageOf = (iso) => { const b = new Date(iso + "T12:00:00Z"), n = new Date(); let a = n.getUTCFullYear() - b.getUTCFullYear(); if (n.getUTCMonth() < b.getUTCMonth() || (n.getUTCMonth() === b.getUTCMonth() && n.getUTCDate() < b.getUTCDate())) a--; return a; };

// Nom d'une équipe une année donnée (noms officiels successifs), sinon son nom actuel
export function teamNameAt(q, year, fallback) {
  const names = W?.teams?.[q]?.names || [];
  if (!year || !names.length) return fallback;
  const n = names.filter((z) => z.start <= year && (z.end == null || z.end >= year)).sort((a, b) => b.start - a.start)[0];
  return n?.name || fallback;
}

// Éléments du profil : [libellé, valeur]
export function riderProfile(x) {
  const p = W?.byId?.[x.id];
  if (!p) return { items: [], teams: [] };
  const items = [];
  if (p.birth) items.push(["Naissance", `${fr(p.birth)}${x.retired ? "" : ` (${ageOf(p.birth)} ans)`}`]);
  if (!x.nat && p.countries?.length) items.push(["Nationalité", p.countries.join(", ")]);
  if (p.height) items.push(["Taille", `${p.height.toFixed(2).replace(".", ",")} m`]);
  if (p.weight) items.push(["Poids", `${Math.round(p.weight)} kg`]);
  // Équipes : années de/à ; une équipe sans date garde sa place dans l'ordre
  const teams = (p.teams || []).map((t) => ({ name: teamNameAt(t.q, t.start, t.name), q: t.q || null, years: t.start && t.end ? (t.start === t.end ? `${t.start}` : `${t.start}–${t.end}`) : t.start ? `depuis ${t.start}` : t.end ? `jusqu'en ${t.end}` : "" }));
  return { items, teams };
}
