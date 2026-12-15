// Base de Jeff Sackmann (tennis_atp, licence CC BY-NC-SA 4.0), copie d'archive à jour jusqu'à juin 2026 :
// tous les matchs du circuit principal depuis 1968 et le classement ATP semaine par semaine depuis 1973.
// Écrit des fichiers compacts dans donnees/tennis-sackmann/ (à relancer à la main : node scripts/fetch-sackmann.mjs).
import fs from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const OUT = path.join(ROOT, "donnees/tennis-sackmann");
const BASE = process.env.SACKMANN_URL || "https://raw.githubusercontent.com/Aneeshers/tennis-sackmann-archive/main/atp";
const FIRST = 1968, LAST = new Date().getUTCFullYear();

async function csv(name) {
  const res = await fetch(`${BASE}/${name}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status} sur ${name}`);
  const text = await res.text();
  const lines = text.split(/\r?\n/).filter(Boolean);
  const head = lines.shift().split(",");
  return lines.map((l) => { const v = l.split(","); return Object.fromEntries(head.map((h, i) => [h, v[i] ?? ""])); });
}

await fs.mkdir(OUT, { recursive: true });
const used = new Set();
// 1. Matchs du circuit principal (Grands Chelems, Masters, ATP 500/250, Finals, Jeux olympiques ; pas la Coupe Davis)
const LEVELS = new Set(["G", "M", "A", "F", "O"]);
let total = 0;
for (let y = FIRST; y <= LAST; y++) {
  const rows = await csv(`atp_matches_${y}.csv`);
  if (!rows) continue;
  const tourneys = {}, m = [];
  for (const r of rows) {
    if (!LEVELS.has(r.tourney_level)) continue;
    const tid = r.tourney_id;
    if (!tourneys[tid]) tourneys[tid] = [r.tourney_name, r.surface, +r.draw_size || null, r.tourney_level, +r.tourney_date];
    // [tournoi, tour, gagnant, perdant, tête de série gagnant, tête de série perdant, score, ordre du match]
    m.push([tid, r.round, +r.winner_id, +r.loser_id, +r.winner_seed || null, +r.loser_seed || null, r.score, +r.match_num || 0]);
    used.add(+r.winner_id); used.add(+r.loser_id);
  }
  await fs.writeFile(path.join(OUT, `matchs-${y}.json`), JSON.stringify({ year: y, tourneys, m }));
  total += m.length;
}
console.log(`Matchs : ${total}`);

// 2. Classement : semaines n° 1 et top 10 (durée réelle entre deux classements ; gel du classement en 2020 non compté,
//    comme le fait l'ATP), meilleur classement et sa date, et un point par mois pour la courbe de carrière
const files = ["atp_rankings_70s.csv", "atp_rankings_80s.csv", "atp_rankings_90s.csv", "atp_rankings_00s.csv", "atp_rankings_10s.csv", "atp_rankings_20s.csv", "atp_rankings_current.csv"];
const byDate = new Map(); // date -> Map(joueur -> rang)
for (const f of files) {
  const rows = await csv(f);
  for (const r of rows || []) {
    const d = r.ranking_date, rank = +r.rank, p = +(r.player || r.player_id);
    if (!d || !rank || !p) continue;
    if (!byDate.has(d)) byDate.set(d, new Map());
    const mp = byDate.get(d);
    if (!mp.has(p) || rank < mp.get(p)) mp.set(p, rank);
  }
}
const dates = [...byDate.keys()].sort();
const D = (s) => Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8));
const FREEZE = [D("20200323"), D("20200824")]; // classement gelé : semaines non comptées
const weeksBetween = (a, b) => { let days = (b - a) / 864e5; const o = Math.max(0, Math.min(b, FREEZE[1]) - Math.max(a, FREEZE[0])) / 864e5; return Math.round((days - o) / 7); };
const P = new Map();
const pp = (id) => { if (!P.has(id)) P.set(id, { b: 9999, bd: null, n1: 0, t10: 0 }); return P.get(id); };
const months = []; // un classement par mois : le premier du mois
for (let i = 0; i < dates.length; i++) {
  const d = dates[i], next = i + 1 < dates.length ? D(dates[i + 1]) : D(d) + 7 * 864e5;
  const w = weeksBetween(D(d), next);
  for (const [p, rank] of byDate.get(d)) {
    const x = pp(p);
    if (rank < x.b) { x.b = rank; x.bd = d; }
    if (rank === 1) x.n1 += w;
    if (rank <= 10) x.t10 += w;
  }
  if (!months.length || months.at(-1).slice(0, 6) !== d.slice(0, 6)) months.push(d);
}
// courbe : seulement les joueurs entrés dans le top 200 (rangs jusqu'à 500)
const curves = {};
for (const [id, x] of P) if (x.b <= 200) curves[id] = months.map((d) => { const r = byDate.get(d).get(id); return r && r <= 500 ? r : 0; });
const ranks = {};
for (const [id, x] of P) if (x.b <= 500 || used.has(id)) ranks[id] = [x.b, x.bd, x.n1, x.t10];
// top 10 de fin d'année : dernier classement publié de chaque année terminée (en décembre)
const yearEnd = {};
for (const d of dates) { const y = +d.slice(0, 4); if (d.slice(4, 6) === "12" || d.slice(4, 6) === "11") yearEnd[y] = d; }
const ye = {};
for (const [y, d] of Object.entries(yearEnd)) ye[y] = [...byDate.get(d)].filter(([, r]) => r <= 10).sort((a, b) => a[1] - b[1]).map(([p, r]) => [p, r]);
await fs.writeFile(path.join(OUT, "classements.json"), JSON.stringify({ last: dates.at(-1), months, ranks, curves, yearEnd: ye }));
console.log(`Classements : ${dates.length} semaines (${dates[0]} → ${dates.at(-1)}), ${Object.keys(curves).length} courbes`);

// 3. Joueurs (ceux qui ont joué sur le circuit principal ou été classés dans le top 500)
const players = {};
for (const r of (await csv("atp_players.csv")) || []) {
  const id = +r.player_id;
  if (!used.has(id) && !ranks[id]) continue;
  // [nom, pays (code CIO), naissance, main (R/L), taille en cm]
  players[id] = [`${r.name_first} ${r.name_last}`.trim(), r.ioc || null, r.dob ? +r.dob : null, r.hand === "R" || r.hand === "L" ? r.hand : null, +r.height || null];
}
await fs.writeFile(path.join(OUT, "joueurs.json"), JSON.stringify(players));
console.log(`Joueurs : ${Object.keys(players).length}`);
