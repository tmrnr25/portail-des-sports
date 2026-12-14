// Charge les données tennis et prépare tout ce dont les pages ont besoin.
import data from "../data/tennis.json";
import { rankingOf, playerMatches, rankingsLast, pidOfSack } from "./tennis-sack.js";

export const meta = data.meta;

// Classement ATP actuel (scripts/fetch-rankings.mjs) : absent ou vide si la lecture a échoué
const rk = Object.values(import.meta.glob("../data/classement.json", { eager: true, import: "default" }))[0];
export const ranking = rk?.ok ? { date: rk.rankingDate, rows: rk.rows } : null;
export const rankByPlayer = new Map((ranking?.rows || []).filter((r) => r.pid).map((r) => [r.pid, r]));
export const frShortDate = (iso) => (iso ? new Date(iso + "T12:00:00Z").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "");
export const competitions = data.competitions;
export const editions = data.editions.map((e) => Object.assign(e, { r16: e.r16 || [], b: e.b || [] })); // triées de la plus récente à la plus ancienne
export const players = data.players;

export const compById = new Map(competitions.map((c) => [c.id, c]));
export const playerById = new Map(players.map((p) => [p.id, p]));
export const sackPid = (sid) => playerById.get(pidOfSack.get(sid)) || null; // fiche d'un joueur de la base Sackmann

export const SURFACES = {
  "Terre Battue": { label: "Terre battue", color: "var(--terre)" },
  "Gazon": { label: "Gazon", color: "var(--gazon)" },
  "Dur": { label: "Dur", color: "var(--dur)" },
  "Indoor": { label: "Indoor", color: "var(--indoor)" },
  "Moquette": { label: "Moquette", color: "var(--moquette)" },
};
export const surf = (s) => (SURFACES[s] ? { ...SURFACES[s], known: true } : { label: s || "", color: "var(--court)", known: !!s });
// Bandeau d'une page tournoi : couleur de la surface, or pour les Jeux olympiques
export const isOlympic = (c) => c.category === "JO" || /olympi/i.test(c.name);
// ATP Finals et Next Gen ATP Finals : les « quarts » correspondent à la phase de groupe
export const isGroupStage = (c) => c.category === "ATP Finals" || /finals/i.test(c.name);
/** Libellés des tours selon le tournoi (pluriel, singulier) */
export const roundLabels = (c) => ({
  v: isOlympic(c) ? "Médaille d'or" : "Vainqueur",
  f: isOlympic(c) ? "Médaille d'argent" : "Finaliste",
  sf: "Demi-finalistes",
  qf: isGroupStage(c) ? "Phase de groupe" : "Quart-de-finalistes",
  qfCol: isGroupStage(c) ? "Phase de groupe" : "Quarts de finale",
  r16: "Huitièmes de finaliste",
  r16Col: "Huitièmes de finale",
  fCol: isOlympic(c) ? "Médaille d'argent" : "Finale",
  vCol: isOlympic(c) ? "Médaille d'or" : "Vainqueur",
});
export const heroBg = (c, S) => {
  const col = isOlympic(c) ? "#c9a227" : isOtherComp(c) ? compColor(c) : S.color;
  return `background:linear-gradient(160deg,color-mix(in srgb,${col} 85%,#fff),color-mix(in srgb,${col} 80%,#000))`;
};

export const ROLES = { V: "Titre", F: "Finale", SF: "Demi-finale", QF: "Quart", R16: "Huitième" };
const ROLE_KEYS = [["v", "V"], ["f", "F"], ["sf", "SF"], ["qf", "QF"], ["r16", "R16"]];

// Catégories d'édition (colonne « Catégorie » des éditions)
export const isGC = (e) => e.category === "Grand Chelem";
export const isM1000 = (e) => e.category === "Masters 1000";
export const isFinals = (e) => e.category === "Masters";
export const isJO = (e) => e.category === "JO";
export const catLabel = (c) => (c === "Masters" ? "ATP Finals" : c === "JO" ? "Jeux Olympiques" : c || "—");

export const MAIN_ED_CATS = ["Grand Chelem", "Masters 1000", "Masters", "JO", "ATP 500", "ATP 250", "Super Series", "Regular Series"];

// Index : éditions par compétition, résultats par joueur
export const editionsByComp = new Map();
export const resultsByPlayer = new Map();
for (const e of editions) {
  if (!editionsByComp.has(e.compId)) editionsByComp.set(e.compId, []);
  editionsByComp.get(e.compId).push(e);
  for (const [k, r] of ROLE_KEYS) {
    for (const pid of e[k]) {
      if (!resultsByPlayer.has(pid)) resultsByPlayer.set(pid, []);
      resultsByPlayer.get(pid).push({ e, r });
    }
  }
}

export function playerStats(pid) {
  const res = resultsByPlayer.get(pid) || [];
  const V = res.filter((x) => x.r === "V").map((x) => x.e);
  return {
    results: res,
    titles: V.length,
    gc: V.filter(isGC).length,
    m1000: V.filter(isM1000).length,
    finals: V.filter(isFinals).length,
    jo: V.filter(isJO).length,
    a500: V.filter((e) => e.category === "ATP 500").length,
    a250: V.filter((e) => e.category === "ATP 250").length,
    superS: V.filter((e) => e.category === "Super Series").length,
    regularS: V.filter((e) => e.category === "Regular Series").length,
    other: V.filter((e) => !MAIN_ED_CATS.includes(e.category)).length, // anciennes catégories, hors circuit…
    lostFinals: res.filter((x) => x.r === "F").length,
    semis: res.filter((x) => x.r === "SF").length,
    quarters: res.filter((x) => x.r === "QF").length,
    r16: res.filter((x) => x.r === "R16").length,
  };
}

export const statsById = new Map(players.map((p) => [p.id, playerStats(p.id)]));

// Les quatre Grands Chelems, dans l'ordre du calendrier
export const slams = competitions
  .filter((c) => c.category === "Grand Chelem")
  .map((c) => {
    const months = (editionsByComp.get(c.id) || []).filter((e) => e.start).map((e) => Number(e.start.slice(5, 7)));
    months.sort((a, b) => a - b);
    return { c, m: months.length ? months[Math.floor(months.length / 2)] : 13 };
  })
  .sort((a, b) => a.m - b.m)
  .map((x) => x.c);

// Anciens noms des catégories ATP. La base utilise partout les noms mis en place en 2009.
export const CAT_HISTORY = {
  "Masters 1000": [["1990–1992", "ATP Championship Series Single Week"], ["1993–1999", "ATP Super 9"], ["2000–2003", "ATP Tennis Masters Series"], ["2004–2008", "ATP Masters Series"], ["2009–2018", "ATP World Tour Masters 1000"], ["depuis 2019", "ATP Masters 1000"]],
  "ATP 500": [["1990–1997", "ATP Championship Series"], ["1998–2008", "ATP International Series Gold"], ["2009–2018", "ATP World Tour 500"], ["depuis 2019", "ATP 500"]],
  "ATP 250": [["1990–1997", "ATP World Series"], ["1998–2008", "ATP International Series"], ["2009–2018", "ATP World Tour 250"], ["depuis 2019", "ATP 250"]],
};
export const catHistoryText = (cat) => (CAT_HISTORY[cat] ? CAT_HISTORY[cat].map(([y, n]) => `${y} : ${n}`).join(" · ") : "");

// Ordre d'affichage des catégories de compétitions (comme les vues Notion)
export const COMP_GROUPS = [
  { title: "Grands Chelems", match: (c) => c.category === "Grand Chelem" },
  { title: "ATP Finals et Jeux Olympiques", match: (c) => c.category === "ATP Finals" || c.category === "JO" },
  { title: "Masters 1000", match: (c) => c.category === "Masters 1000" },
  { title: "ATP 500", match: (c) => c.category === "ATP 500" },
  { title: "ATP 250", match: (c) => c.category === "ATP 250" },
  { title: "Autres tournois", match: () => true },
];
// Les tournois du groupe « Autres tournois » (pas de logo)
const MAIN_CATS = ["Grand Chelem", "ATP Finals", "JO", "Masters 1000", "ATP 500", "ATP 250"];
export const isOtherComp = (c) => !MAIN_CATS.includes(c.category);
/** Surface sur laquelle le tournoi s'est le plus joué ; à égalité, celle jouée le plus récemment. */
export function mainSurface(c) {
  const by = {};
  for (const e of editionsByComp.get(c.id) || []) {
    const s = e.surface || c.surface; if (!s) continue;
    by[s] = by[s] || { n: 0, last: 0 }; by[s].n++; by[s].last = Math.max(by[s].last, e.year);
  }
  const best = Object.entries(by).sort((a, b) => b[1].n - a[1].n || b[1].last - a[1].last)[0];
  return best ? best[0] : c.surface;
}
/** Couleur d'un tournoi : surface la plus jouée pour les « Autres tournois », surface actuelle sinon. */
export const compColor = (c) => surf(isOtherComp(c) ? mainSurface(c) : c.surface).color;

export function groupCompetitions() {
  const left = new Set(competitions);
  return COMP_GROUPS.map((g) => {
    const items = [...left].filter(g.match);
    items.forEach((c) => left.delete(c));
    return { title: g.title, items, history: CAT_HISTORY[g.title] };
  }).filter((g) => g.items.length);
}

export const initials = (s) =>
  String(s).replace(/🟥/g, "").split(/[\s-]+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

export const frDate = (s, withYear = false) =>
  s ? new Date(s + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", ...(withYear ? { year: "numeric" } : {}) }) : "";

export const plural = (n, one, many) => `${n} ${n > 1 ? many || one + "s" : one}`;

export const dataDate = new Date(meta.generatedAt).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

// Liens
export const url = {
  tennis: "/tennis/",
  comp: (c) => `/tennis/tournois/${c.slug}/`,
  edition: (e) => `/tennis/editions/${e.slug}/`,
  player: (p) => `/tennis/joueurs/${p.slug}/`,
  players: "/tennis/joueurs/",
  records: "/tennis/records/",
  countries: "/tennis/pays/",
  rankings: "/tennis/classements/",
  yearEnd: "/tennis/fin-de-saison/",
  coverage: "/tennis/couverture/",
  country: (c) => `/tennis/pays/${c.slug}/`,
  seasons: "/tennis/saisons/",
  season: (y) => `/tennis/saisons/${y}/`,
  eras: "/tennis/epoques/",
  rivalries: "/tennis/rivalites/",
  atp: "/tennis/classement-atp/",
};

// ---------- Records et exploits ----------
const when = (e) => e.start || `${e.year}`;
const byDate = (a, b) => when(a).localeCompare(when(b));
const nameOfComp = (id) => compById.get(id)?.name || "";

// Séries de titres consécutifs sur un même tournoi (éditions successives de la base)
export const streaks = [];
for (const [cid, list] of editionsByComp) {
  // Une édition sans vainqueur unique, ou un trou de plus de 2 ans dans la base, coupe la série
  // (2 ans : une édition annulée, comme Wimbledon 2020, ne la coupe pas).
  const eds = list.slice().sort(byDate);
  let run = [];
  const flush = () => { if (run.length >= 2) streaks.push({ pid: run[0].v[0], compId: cid, n: run.length, from: run[0], to: run.at(-1) }); };
  for (const e of eds) {
    if (e.v.length !== 1) { flush(); run = []; continue; }
    if (run.length && run[0].v[0] === e.v[0] && e.year - run.at(-1).year <= 2) run.push(e);
    else { flush(); run = [e]; }
  }
  flush();
}
streaks.sort((a, b) => b.n - a.n || byDate(a.from, b.from));
export const streaksByPlayer = new Map();
export const streaksByComp = new Map();
for (const s of streaks) {
  if (!streaksByPlayer.has(s.pid)) streaksByPlayer.set(s.pid, []);
  streaksByPlayer.get(s.pid).push(s);
  if (!streaksByComp.has(s.compId)) streaksByComp.set(s.compId, []);
  streaksByComp.get(s.compId).push(s);
}

// Exploits en Grand Chelem
const slamEds = editions.filter((e) => isGC(e) && e.v.length === 1 && slams.some((c) => c.id === e.compId)).sort(byDate);
function slamFeats(pid) {
  const won = slamEds.filter((e) => e.v[0] === pid);
  if (!won.length) return [];
  const feats = [];
  const N = slams.length; // 4
  // Grand Chelem en carrière : l'année où il gagne le dernier des quatre
  const seen = new Set();
  let career = null;
  for (const e of won) { seen.add(e.compId); if (!career && seen.size === N) career = e; }
  if (career) feats.push({ key: "career", label: "Grand Chelem en carrière", detail: `complété à ${nameOfComp(career.compId)} ${career.year}`, year: career.year, e: career });
  // Grand Chelem calendaire : les quatre la même année
  const byYear = new Map();
  for (const e of won) { if (!byYear.has(e.year)) byYear.set(e.year, new Set()); byYear.get(e.year).add(e.compId); }
  const cal = [...byYear].filter(([, s]) => s.size === N).map(([y]) => y);
  if (cal.length) feats.push({ key: "calendar", label: "Grand Chelem calendaire", detail: cal.join(", "), year: cal[0] });
  // Golden Slam en carrière : les quatre + l'or olympique
  const gold = editions.filter((e) => isJO(e) && e.v.includes(pid)).sort(byDate);
  if (career && gold.length) {
    const y = Math.max(career.year, gold[0].year);
    feats.push({ key: "golden", label: "Golden Slam en carrière", detail: `Grand Chelem en carrière + or olympique (${gold.map((e) => e.year).join(", ")})`, year: y });
    if (cal.some((yy) => gold.some((g) => g.year === yy))) feats.push({ key: "golden-cal", label: "Golden Slam calendaire", detail: cal.filter((yy) => gold.some((g) => g.year === yy)).join(", "), year: cal[0] });
  }
  // Quatre Grands Chelems d'affilée (hors année calendaire)
  let run = [];
  const runs = [];
  for (const e of slamEds) {
    if (e.v[0] === pid) run.push(e);
    else { if (run.length >= N) runs.push(run); run = []; }
  }
  if (run.length >= N) runs.push(run);
  for (const r of runs) {
    if (r.length === N && r.every((e) => e.year === r[0].year)) continue; // déjà compté en calendaire
    feats.push({ key: "row", label: `${r.length} Grands Chelems d'affilée`, detail: `de ${nameOfComp(r[0].compId)} ${r[0].year} à ${nameOfComp(r.at(-1).compId)} ${r.at(-1).year}`, year: r.at(-1).year });
  }
  return feats;
}
export const featsByPlayer = new Map(players.map((p) => [p.id, slamFeats(p.id)]).filter(([, f]) => f.length));

// ---------- Statut de la finale (colonne « Statut finale », facultative) ----------
export const FINAL_STATUS = {
  Abandon: { short: "ab.", label: "Abandon", text: "Finale gagnée sur abandon du finaliste" },
  Forfait: { short: "w.o.", label: "Forfait", text: "Finale non disputée : forfait du finaliste" },
  Disqualification: { short: "disq.", label: "Disqualification", text: "Finale gagnée sur disqualification du finaliste" },
  "Non jouée": { short: "n.j.", label: "Non jouée", text: "Finale non jouée" },
};
export const fsInfo = (e) => (e?.fs ? FINAL_STATUS[e.fs] || { short: e.fs, label: e.fs, text: `Finale : ${e.fs}` } : null);
// Une finale sans match (forfait, non jouée) ne compte pas dans les face-à-face
export const finalPlayed = (e) => !["Forfait", "Non jouée"].includes(e.fs);

// ---------- Face-à-face en finale ----------
// Chaque finale disputée avec un vainqueur et un finaliste uniques (finale olympique comprise)
export const finals = editions.filter((e) => e.v.length === 1 && e.f.length === 1 && finalPlayed(e));
export const h2hByPlayer = new Map(); // pid -> Map(adversaire -> { w, l, eds: [{ e, won }] })
const addH2H = (a, b, e, won) => {
  if (!h2hByPlayer.has(a)) h2hByPlayer.set(a, new Map());
  const m = h2hByPlayer.get(a);
  if (!m.has(b)) m.set(b, { w: 0, l: 0, eds: [] });
  const x = m.get(b);
  won ? x.w++ : x.l++;
  x.eds.push({ e, won });
};
for (const e of finals) { addH2H(e.v[0], e.f[0], e, true); addH2H(e.f[0], e.v[0], e, false); }
// Rivalités : les paires qui se sont le plus affrontées en finale
export const rivalries = [];
for (const [a, m] of h2hByPlayer) for (const [b, x] of m) if (a < b) rivalries.push({ a, b, n: x.w + x.l, w: x.w, l: x.l, eds: x.eds });
rivalries.sort((p, q) => q.n - p.n);

// ---------- Bilan par surface ----------
export const surfaceOf = (e) => e.surface || compById.get(e.compId)?.surface || "";
export function surfaceRecord(pid) {
  const by = {};
  for (const { e, r } of resultsByPlayer.get(pid) || []) {
    const k = surfaceOf(e) || "?";
    const s = (by[k] ||= { V: 0, F: 0, SF: 0, QF: 0, R16: 0 });
    s[r]++;
  }
  return by;
}

// ---------- Profil des joueurs ----------
// Notion d'abord (date de naissance, taille, main, revers, début en pro), BALLDONTLIE pour compléter (top 500).
const handFr = (s) => (!s ? null : /left/i.test(s) ? "Gaucher" : /right/i.test(s) ? "Droitier" : null);
const backhandFr = (s) => (!s ? null : /two/i.test(s) || /deux/i.test(s) ? "deux mains" : /one/i.test(s) || /une/i.test(s) ? "une main" : null);
// Taille saisie librement dans Notion : « 1m91 », « 1 m 91 », « 1,91 m », « 1.91 », « 191 cm », « 191 »…
function heightFr(v) {
  if (v == null || v === "") return null;
  const s = String(v).toLowerCase().replace(/,/g, ".");
  let m = null;
  const mx = s.match(/(\d)\s*m\s*(\d{1,2})\b/);
  if (mx) m = Number(mx[1]) + Number(mx[2].padEnd(2, "0")) / 100;
  else {
    const n = parseFloat(s.match(/\d+(\.\d+)?/)?.[0]);
    if (isFinite(n)) m = n > 3 ? n / 100 : n;
  }
  if (!m || m < 1.4 || m > 2.4) return String(v); // valeur inattendue : affichée telle quelle
  return `${m.toFixed(2).replace(".", ",")} m`;
}
// Pays de naissance : l'API donne le nom anglais (« Germany », « Hamburg, Germany ») -> nom français
const COUNTRY_FR = (() => {
  const m = new Map();
  try {
    const en = new Intl.DisplayNames(["en"], { type: "region" }), fr = new Intl.DisplayNames(["fr"], { type: "region" });
    for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) {
      const code = String.fromCharCode(a, b);
      const n = en.of(code);
      if (n && n !== code) m.set(n.toLowerCase(), fr.of(code));
    }
    for (const [k, v] of [["usa", "États-Unis"], ["united states of america", "États-Unis"], ["great britain", "Royaume-Uni"], ["russia", "Russie"], ["czech republic", "Tchéquie"], ["korea, republic of", "Corée du Sud"], ["chinese taipei", "Taïwan"]]) m.set(k, v);
  } catch {}
  return m;
})();
const countryFr = (s) => { if (!s) return null; const last = s.split(",").pop().trim(); return COUNTRY_FR.get(last.toLowerCase()) || last; };
const ageAt = (birth, when = new Date()) => { const b = new Date(birth + "T12:00:00Z"); let a = when.getUTCFullYear() - b.getUTCFullYear(); const m = when.getUTCMonth() - b.getUTCMonth(); if (m < 0 || (m === 0 && when.getUTCDate() < b.getUTCDate())) a--; return a; };

export function profileOf(p) {
  // BALLDONTLIE d'abord (joueurs du top 500), Notion pour compléter ce que l'API ne donne pas
  const x = rankByPlayer.get(p.id)?.profile || {};
  const items = [];
  const age = x.age || (p.birth && !p.retired ? ageAt(p.birth) : null);
  if (p.birth) items.push(["Naissance", `${frShortDate(p.birth)}${age ? ` (${age} ans)` : ""}`]);
  else if (age) items.push(["Âge", `${age} ans`]);
  const h = heightFr(x.height) || heightFr(p.height);
  if (h) items.push(["Taille", h]);
  if (x.weight) items.push(["Poids", `${x.weight} kg`]);
  const hand = handFr(x.plays) || p.hand;
  const bh = backhandFr(x.plays) || backhandFr(p.backhand);
  if (hand || bh) items.push(["Jeu", hand ? [hand, bh && `revers à ${bh}`].filter(Boolean).join(" · ") : `Revers à ${bh}`]);
  const pro = x.turnedPro || p.pro;
  if (pro) items.push(["Passage pro", String(pro)]);
  if (p.retiredYear) items.push(["Retraite", `${p.retiredYear}${pro && p.retiredYear >= pro ? ` (${p.retiredYear - pro} ans de carrière)` : ""}`]);
  return items.length ? items : null;
}

// ---------- Pays ----------
const slugifyFr = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const SUMS = ["titles", "gc", "finals", "jo", "m1000", "a500", "a250", "superS", "regularS", "other", "lostFinals"];
export const countries = (() => {
  const m = new Map();
  for (const p of players) {
    if (!p.nat?.name) continue;
    const k = p.nat.name;
    if (!m.has(k)) m.set(k, { name: k, emoji: p.nat.emoji || "", slug: slugifyFr(k), players: [], tot: Object.fromEntries(SUMS.map((x) => [x, 0])) });
    const c = m.get(k);
    c.players.push(p);
    const s = statsById.get(p.id);
    for (const x of SUMS) c.tot[x] += s[x] || 0;
  }
  for (const c of m.values()) {
    c.ranked = c.players.map((p) => rankByPlayer.get(p.id)).filter(Boolean).sort((a, b) => a.rank - b.rank);
    c.gcWinners = c.players.filter((p) => statsById.get(p.id).gc > 0).length;
  }
  return [...m.values()].sort((a, b) => b.tot.gc - a.tot.gc || b.tot.titles - a.tot.titles || a.name.localeCompare(b.name, "fr"));
})();
export const countryOf = (p) => (p?.nat?.name ? countries.find((c) => c.name === p.nat.name) : null);

// ---------- Top 10 de fin de saison ----------
// Notion (base « Classement fin de saison ») d'abord ; l'API complète les saisons qui n'y sont pas encore.
// Chaque place est une liste de { pid, name } (pid null : joueur sans fiche dans la base).
const yeNotion = (data.yearEnd || []).map((y) => ({ year: y.year, source: "notion", top: y.top.map((ids) => ids.map((pid) => ({ pid, name: playerById.get(pid)?.name || "" }))) }));
const yeApi = (rk?.yearEnd || [])
  .filter((y) => !yeNotion.some((n) => n.year === y.year))
  .map((y) => ({ year: y.year, source: "api", date: y.date, top: Array.from({ length: 10 }, (_, i) => y.top.filter((r) => r.rank === i + 1).map((r) => ({ pid: r.pid && playerById.has(r.pid) ? r.pid : null, name: r.name }))) }));
export const yearEnd = [...yeNotion, ...yeApi].sort((a, b) => b.year - a.year);
// Meilleur classement : celui de la fiche, amélioré par le classement ATP actuel
// ou un classement de fin de saison s'ils sont meilleurs
for (const p of players) {
  // Base Sackmann : semaines n° 1 et top 10 (on garde le plus grand des deux chiffres : les semaines ne font que s'ajouter),
  // bilan en matchs seulement si la fiche n'en a pas
  const sr = rankingOf(p.id);
  if (sr) {
    if (sr.weeksNo1 > (p.weeksNo1 || 0)) { p.weeksNo1 = sr.weeksNo1; p.weeksAsOf = rankingsLast; }
    if (sr.weeksTop10 > (p.weeksTop10 || 0)) { p.weeksTop10 = sr.weeksTop10; p.weeksAsOf = rankingsLast; }
  }
  const sm = p.wins == null && p.losses == null ? playerMatches(p.id) : null;
  if (sm) { p.wins = sm.w; p.losses = sm.l; p.wlTour = true; }
  const cands = [p.best, sr?.best, rankByPlayer.get(p.id)?.rank, ...yearEnd.flatMap((y) => y.top.map((l, i) => (l.some((x) => x.pid === p.id) ? i + 1 : null)))].filter((r) => r > 0);
  const best = cands.length ? Math.min(...cands) : null;
  p.bestNow = best != null && rankByPlayer.get(p.id)?.rank === best; // atteint avec le classement actuel
  p.best = best;
}
export const yearEndByPlayer = new Map(); // pid -> [{ year, rank }]
for (const y of yearEnd) y.top.forEach((slot, i) => slot.forEach(({ pid }) => {
  if (!pid) return;
  if (!yearEndByPlayer.has(pid)) yearEndByPlayer.set(pid, []);
  yearEndByPlayer.get(pid).push({ year: y.year, rank: i + 1 });
}));
for (const l of yearEndByPlayer.values()) l.sort((a, b) => a.year - b.year);
export const yearEndOf = (pid) => {
  const l = yearEndByPlayer.get(pid) || [];
  return { no1: l.filter((x) => x.rank === 1).map((x) => x.year), top10: l.map((x) => x.year), best: l.length ? Math.min(...l.map((x) => x.rank)) : null };
};

// ---------- Âge des vainqueurs ----------
// Âge le jour de la finale (date de fin de l'édition, sinon date de début), en années et jours.
export function ageOn(birth, iso) {
  if (!birth || !iso) return null;
  const b = new Date(birth + "T12:00:00Z"), d = new Date(iso + "T12:00:00Z");
  let y = d.getUTCFullYear() - b.getUTCFullYear();
  let last = new Date(Date.UTC(b.getUTCFullYear() + y, b.getUTCMonth(), b.getUTCDate(), 12));
  if (last > d) { y--; last = new Date(Date.UTC(b.getUTCFullYear() + y, b.getUTCMonth(), b.getUTCDate(), 12)); }
  const days = Math.round((d - last) / 86400000);
  return y >= 0 ? { y, d: days, total: (d - b) / 86400000 } : null;
}
export const winnerAge = (e, pid) => ageOn(playerById.get(pid)?.birth, e.end || e.start);
export const ageLabel = (a, long = false) => (!a ? "" : long ? `${a.y} ans${a.d ? ` et ${a.d} jour${a.d > 1 ? "s" : ""}` : ""}` : `${a.y} ans`);
// Tous les titres dont l'âge du vainqueur est connu
export const titleAges = editions.flatMap((e) => e.v.map((pid) => ({ e, pid, a: winnerAge(e, pid) }))).filter((x) => x.a);
// Plus jeune et plus âgé vainqueur d'un tournoi
export function ageExtremes(compId) {
  const l = titleAges.filter((x) => x.e.compId === compId).sort((a, b) => a.a.total - b.a.total);
  return l.length ? { young: l[0], old: l.at(-1) } : null;
}

// ---------- Couverture des données ----------
// Pour un ensemble d'éditions : années couvertes et, pour chaque tour, depuis quand il est renseigné sans trou.
export const ROUNDS = [["v", "Vainqueur"], ["f", "Finaliste"], ["sf", "Demi-finales"], ["qf", "Quarts de finale"], ["r16", "Huitièmes de finale"]];
export function coverage(list) {
  const eds = list.filter((e) => e.year).slice().sort((a, b) => a.year - b.year);
  if (!eds.length) return null;
  const rounds = ROUNDS.map(([k, label]) => {
    const has = (e) => (e[k] || []).length > 0;
    const n = eds.filter(has).length;
    // depuis quand c'est complet : on remonte depuis la plus récente tant que le tour est renseigné
    let i = eds.length;
    while (i > 0 && has(eds[i - 1])) i--;
    const since = i < eds.length ? eds[i].year : null;
    const tail = eds.length - i; // éditions renseignées d'affilée jusqu'à la plus récente
    const state = n === 0 ? "none" : n === eds.length ? "full" : tail >= 3 ? "since" : "partial";
    return { k, label, n, since, state, pct: n / eds.length };
  });
  return { from: eds[0].year, to: eds.at(-1).year, count: eds.length, rounds };
}
export const coverageText = (r, cov) =>
  r.state === "full" ? `${cov.from}–${cov.to}` : r.state === "since" ? `depuis ${r.since}` : r.state === "partial" ? `partiel (${Math.round(r.pct * 100)} %)` : "non renseigné";

// ---------- Pays et top 10 de fin de saison ----------
// (calculé ici, après le top 10 de fin de saison, défini plus haut dans ce fichier)
for (const c of countries) {
  const ids = new Set(c.players.map((p) => p.id));
  c.ye = yearEnd.map((y) => ({ year: y.year, slots: y.top.flatMap((slot, i) => slot.filter((x) => x.pid && ids.has(x.pid)).map((x) => ({ pid: x.pid, rank: i + 1 }))) }));
  c.yeNo1 = c.ye.filter((y) => y.slots.some((s) => s.rank === 1)).map((y) => y.year).sort((a, b) => a - b);
  c.yeSeasons = c.ye.reduce((n, y) => n + y.slots.length, 0); // places occupées dans les top 10
  c.yePlayers = c.players.filter((p) => yearEndByPlayer.has(p.id)).length;
}

// ---------- Saisons ----------
// Une saison : tous les tournois de l'année, classés par date, avec le vainqueur et le finaliste
export const seasons = (() => {
  const m = new Map();
  for (const e of editions) { if (!m.has(e.year)) m.set(e.year, []); m.get(e.year).push(e); }
  return [...m].map(([year, eds]) => {
    eds = eds.slice().sort((a, b) => (a.end || a.start || "").localeCompare(b.end || b.start || "") || a.name.localeCompare(b.name));
    const won = new Map();
    for (const e of eds) for (const id of e.v) { const x = won.get(id) || { id, titles: 0, gc: 0, list: [] }; x.titles++; if (isGC(e)) x.gc++; x.list.push(e); won.set(id, x); }
    const top = [...won.values()].filter((x) => playerById.has(x.id)).sort((a, b) => b.gc - a.gc || b.titles - a.titles);
    const ye = yearEnd.find((y) => y.year === year) || null;
    return { year, editions: eds, winners: top, ye, gc: eds.filter(isGC) };
  }).sort((a, b) => b.year - a.year);
})();

// ---------- Classement ATP : pays et historique ----------
const ISO3 = { ARG: "AR", AUS: "AU", AUT: "AT", BEL: "BE", BIH: "BA", BLR: "BY", BOL: "BO", BRA: "BR", BUL: "BG", CAN: "CA", CHI: "CL", CHN: "CN", COL: "CO", CRO: "HR", CYP: "CY", CZE: "CZ", DEN: "DK", DOM: "DO", ECU: "EC", EGY: "EG", ESP: "ES", EST: "EE", FIN: "FI", FRA: "FR", GBR: "GB", GEO: "GE", GER: "DE", GRE: "GR", HKG: "HK", HUN: "HU", IND: "IN", INA: "ID", IRL: "IE", ISR: "IL", ITA: "IT", JPN: "JP", KAZ: "KZ", KOR: "KR", LAT: "LV", LTU: "LT", LUX: "LU", MAR: "MA", MDA: "MD", MEX: "MX", MON: "MC", NED: "NL", NOR: "NO", NZL: "NZ", PAR: "PY", PER: "PE", PHI: "PH", POL: "PL", POR: "PT", PUR: "PR", ROU: "RO", RSA: "ZA", RUS: "RU", SRB: "RS", SLO: "SI", SUI: "CH", SVK: "SK", SWE: "SE", TPE: "TW", THA: "TH", TUN: "TN", TUR: "TR", UKR: "UA", URU: "UY", USA: "US", UZB: "UZ", VEN: "VE", ZIM: "ZW", LBN: "LB", JOR: "JO", QAT: "QA", KSA: "SA", UAE: "AE", BAR: "BB", CRC: "CR", ESA: "SV", GUA: "GT", IRI: "IR", PAK: "PK", SGP: "SG", VIE: "VN", MLT: "MT", ISL: "IS", ARM: "AM", AZE: "AZ", MKD: "MK", MNE: "ME", ALB: "AL", KOS: "XK" };
const FRN = (() => { try { return new Intl.DisplayNames(["fr"], { type: "region" }); } catch { return null; } })();
const flagOf = (a2) => (a2 && a2.length === 2 ? [...a2].map((c) => String.fromCodePoint(0x1f1e6 + c.charCodeAt(0) - 65)).join("") : "");
// Pays d'une ligne du classement : la fiche du joueur d'abord, sinon le code du pays
export function rowCountry(r) {
  const p = r.pid ? playerById.get(r.pid) : null;
  if (p?.nat?.name) return { name: p.nat.name, emoji: p.nat.emoji || "" };
  const a2 = ISO3[r.country];
  if (a2) return { name: FRN?.of(a2) || r.profile?.countryName || r.country, emoji: flagOf(a2) };
  return r.country ? { name: r.profile?.countryName || r.country, emoji: "" } : null;
}
export const rankingByCountry = (() => {
  if (!ranking) return [];
  const m = new Map();
  for (const r of ranking.rows) {
    const c = rowCountry(r);
    if (!c) continue;
    if (!m.has(c.name)) m.set(c.name, { ...c, top10: 0, top50: 0, top100: 0, all: 0, best: r });
    const x = m.get(c.name);
    x.all++; if (r.rank <= 100) x.top100++; if (r.rank <= 50) x.top50++; if (r.rank <= 10) x.top10++;
    if (r.rank < x.best.rank) x.best = r;
  }
  return [...m.values()].sort((a, b) => b.top100 - a.top100 || b.top10 - a.top10 || a.best.rank - b.best.rank);
})();

// Historique (donnees/tennis-classements.json, une colonne par semaine)
const histFiles = import.meta.glob("../../donnees/tennis-classements.json", { eager: true, import: "default" });
export const rankHistory = Object.values(histFiles)[0] || { dates: [], players: {} };
const nrm = (s) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export function historyOf(p) {
  const row = rankByPlayer.get(p.id);
  const h = rankHistory.players[nrm(row?.name || p.name)];
  if (!h) return [];
  return rankHistory.dates.map((d, i) => ({ date: d, rank: h.r[i] || null })).filter((x) => x.rank);
}

// ---------- Époques (par décennie) ----------
export const eras = (() => {
  const m = new Map();
  for (const e of editions) { const d = Math.floor(e.year / 10) * 10; if (!m.has(d)) m.set(d, []); m.get(d).push(e); }
  return [...m].map(([decade, eds]) => {
    const t = new Map();
    for (const e of eds) for (const id of e.v) {
      if (!playerById.has(id)) continue;
      const x = t.get(id) || { id, titles: 0, gc: 0, m1000: 0, finals: 0 };
      x.titles++; if (isGC(e)) x.gc++; if (isM1000(e)) x.m1000++; if (isFinals(e)) x.finals++;
      t.set(id, x);
    }
    const list = [...t.values()];
    const no1 = yearEnd.filter((y) => y.year >= decade && y.year < decade + 10).map((y) => ({ year: y.year, who: y.top[0] || [] })).sort((a, b) => a.year - b.year);
    const gcEds = eds.filter(isGC);
    return { decade, label: `Années ${decade}`, editions: eds.length, gcCount: gcEds.length, gcWinners: new Set(gcEds.flatMap((e) => e.v)).size,
      byGc: list.filter((x) => x.gc).sort((a, b) => b.gc - a.gc || b.titles - a.titles).slice(0, 8),
      byTitles: list.sort((a, b) => b.titles - a.titles || b.gc - a.gc).slice(0, 8), no1 };
  }).sort((a, b) => b.decade - a.decade);
})();
