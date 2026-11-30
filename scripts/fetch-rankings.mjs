// Classement ATP actuel (BALLDONTLIE, offre gratuite : 5 requêtes par minute).
// Lit le top 500, retrouve chaque joueur dans la base tennis et écrit src/data/classement.json.
// Ce script ne fait JAMAIS échouer la mise à jour du site : en cas de problème,
// le site garde l'affichage sans classement et l'erreur apparaît sur /etat/.
import fs from "node:fs/promises";
import path from "node:path";
import { NOMS } from "./classement-noms.mjs";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const OUT = path.join(ROOT, "src/data/classement.json");
const KEY = process.env.BALLDONTLIE_API_KEY;
const API = "https://api.balldontlie.io/atp/v1";
const PAGES = 5; // 5 × 100 = top 500
const WAIT = 13000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Noms comparables : sans accents ni lettres spéciales, en minuscules
const SPECIAL = { æ: "ae", ø: "o", œ: "oe", ß: "ss", đ: "d", ł: "l", ı: "i", þ: "th", ð: "d" };
const norm = (s) => (s || "").toLowerCase().replace(/[æøœßđłıþð]/g, (c) => SPECIAL[c]).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z]+/g, " ").trim();
const sorted = (s) => norm(s).split(" ").sort().join(" "); // ordre des mots ignoré (noms asiatiques)
const loose = (s) => sorted(s).replace(/ue/g, "u").replace(/oe/g, "o").replace(/ae/g, "a"); // Huesler = Hüsler

const out = { generatedAt: new Date().toISOString(), ok: false, errors: [], requests: 0 };

async function get(url) {
  if (out.requests > 0) await sleep(WAIT);
  out.requests++;
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { headers: { Authorization: KEY } });
    if (res.status === 429 && attempt < 3) { await sleep(30000); continue; } // limite dépassée : on patiente
    const body = await res.text();
    if (!res.ok) throw new Error(`HTTP ${res.status} : ${body.slice(0, 160)}`);
    return JSON.parse(body);
  }
}

try {
  if (!KEY) throw new Error("Variable BALLDONTLIE_API_KEY absente : classement non mis à jour.");
  const rows = [];
  let cursor = null;
  for (let i = 0; i < PAGES; i++) {
    const j = await get(`${API}/rankings?per_page=100${cursor ? `&cursor=${cursor}` : ""}`);
    for (const r of j.data || []) {
      const p = r.player || {};
      rows.push({
        rank: r.rank, points: r.points, movement: r.movement || 0, name: p.full_name || `${p.first_name || ""} ${p.last_name || ""}`.trim(), country: p.country_code || null, date: r.ranking_date,
        // Profil (fourni avec le classement, sans requête de plus)
        profile: { age: p.age ?? null, height: p.height_cm ?? null, weight: p.weight_kg ?? null, plays: p.plays ?? null, turnedPro: p.turned_pro ?? null, birthPlace: p.birth_place ?? null, countryName: p.country ?? null },
      });
    }
    cursor = j.meta?.next_cursor;
    if (!cursor) break;
  }
  if (!rows.length) throw new Error("Classement vide.");
  out.rankingDate = rows[0].date;

  // Top 10 de fin de saison : l'année passée (classement en vigueur au 31 décembre)
  // et l'année en cours une fois la saison terminée (classement daté d'après le 15 novembre).
  out.yearEnd = [];
  const thisYear = new Date().getUTCFullYear();
  try {
    const j = await get(`${API}/rankings?per_page=10&date=${thisYear - 1}-12-31`);
    const top = (j.data || []).map((r) => ({ rank: r.rank, name: r.player?.full_name || `${r.player?.first_name || ""} ${r.player?.last_name || ""}`.trim(), date: r.ranking_date }));
    if (top.length) out.yearEnd.push({ year: thisYear - 1, date: top[0].date, top });
  } catch (e) {
    out.errors.push(`Top 10 de fin de saison ${thisYear - 1} illisible : ${e.message}`);
  }
  const d = rows[0]?.date;
  if (d && d.startsWith(String(thisYear)) && d.slice(5) >= "11-15") out.yearEnd.push({ year: thisYear, date: d, top: rows.filter((r) => r.rank <= 10).map((r) => ({ rank: r.rank, name: r.name })) });

  // Correspondance avec les fiches de la base tennis
  const t = JSON.parse(await fs.readFile(path.join(ROOT, "src/data/tennis.json"), "utf8"));
  const idx = (fn, list = t.players) => { const m = new Map(); for (const p of list) { const k = fn(p.name); m.set(k, m.has(k) ? null : p.id); } return m; }; // null = ambigu
  const byNorm = idx(norm), bySorted = idx(sorted), byLoose = idx(loose);
  const byInitial = idx((n) => { const w = norm(n).split(" "); return `${w.at(-1)} ${w[0]?.[0] || ""}`; }, t.players.filter((p) => !p.retired)); // nom + initiale : joueurs en activité seulement
  const byManual = new Map(Object.entries(NOMS).map(([api, base]) => [norm(api), norm(base)]));
  const findPid = (name, withInitial = true) => {
    const manual = byManual.get(norm(name));
    const w = norm(name).split(" ");
    return (manual && byNorm.get(manual)) || byNorm.get(norm(name)) || bySorted.get(sorted(name)) || byLoose.get(loose(name)) || (withInitial && byInitial.get(`${w.at(-1)} ${w[0]?.[0] || ""}`)) || null;
  };
  for (const r of rows) r.pid = findPid(r.name);
  for (const y of out.yearEnd) for (const r of y.top) r.pid = findPid(r.name);
  // Un même joueur de la base ne doit correspondre qu'à une seule ligne
  const seen = new Set();
  for (const r of rows) { if (r.pid && seen.has(r.pid)) r.pid = null; else if (r.pid) seen.add(r.pid); }

  out.rows = rows;


  out.match = {
    top100: rows.filter((r) => r.rank <= 100).length,
    top100Matched: rows.filter((r) => r.rank <= 100 && r.pid).length,
    matched: rows.filter((r) => r.pid).length,
    unmatchedTop100: rows.filter((r) => r.rank <= 100 && !r.pid).map((r) => `${r.rank}. ${r.name}`),
    activeNotFound: t.players.filter((p) => !p.retired && !seen.has(p.id)).map((p) => p.name),
  };
  out.ok = true;
} catch (e) {
  out.errors.push(e.message);
}

await fs.mkdir(path.dirname(OUT), { recursive: true });
await fs.writeFile(OUT, JSON.stringify(out));
console.log(`Classement ATP : ${out.ok ? `${out.rows.length} joueurs au ${out.rankingDate}, ${out.match.matched} retrouvés dans la base` : "non mis à jour"}${out.errors.length ? " — " + out.errors.join(" | ") : ""}`);
