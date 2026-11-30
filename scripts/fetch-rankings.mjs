// Classement ATP (BALLDONTLIE, offre gratuite) — ÉTAPE D'ESSAI.
// Lit le classement actuel et teste l'historique, puis écrit src/data/classement.json.
// Rien n'est encore affiché sur les fiches : le résultat de l'essai apparaît sur /etat/.
// Ce script ne fait JAMAIS échouer la mise à jour du site.
import fs from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const OUT = path.join(ROOT, "src/data/classement.json");
const KEY = process.env.BALLDONTLIE_API_KEY;
const API = "https://api.balldontlie.io/atp/v1";
const PAGES = 5; // 5 × 100 = top 500
const WAIT = 13000; // offre gratuite : 5 requêtes par minute
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]+/g, " ").trim();

const out = { generatedAt: new Date().toISOString(), ok: false, errors: [], requests: 0 };
let first = true;
async function get(url) {
  if (!first) await sleep(WAIT);
  first = false;
  out.requests++;
  const res = await fetch(url, { headers: { Authorization: KEY } });
  const body = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} sur ${url.replace(API, "")} : ${body.slice(0, 160)}`);
  return JSON.parse(body);
}

try {
  if (!KEY) throw new Error("Variable BALLDONTLIE_API_KEY absente : essai non lancé.");
  // 1. Classement actuel (top 500)
  const rows = [];
  let cursor = null;
  for (let i = 0; i < PAGES; i++) {
    const j = await get(`${API}/rankings?per_page=100${cursor ? `&cursor=${cursor}` : ""}`);
    if (i === 0) out.sample = j.data?.[0] ?? null; // une ligne brute, pour voir la forme exacte
    for (const r of j.data || []) rows.push({ rank: r.rank, points: r.points, movement: r.movement, date: r.ranking_date, name: r.player?.full_name || `${r.player?.first_name || ""} ${r.player?.last_name || ""}`.trim(), country: r.player?.country_code || null, apiId: r.player?.id ?? null });
    cursor = j.meta?.next_cursor;
    if (!cursor) break;
  }
  out.rows = rows;
  out.rankingDate = rows[0]?.date || null;

  // 2. Correspondance avec les joueurs de la base tennis (par nom, sans accents)
  try {
    const t = JSON.parse(await fs.readFile(path.join(ROOT, "src/data/tennis.json"), "utf8"));
    const byName = new Map(t.players.map((p) => [norm(p.name), p]));
    const matched = rows.filter((r) => byName.has(norm(r.name)));
    out.match = {
      top100: rows.filter((r) => r.rank <= 100).length,
      top100Matched: rows.filter((r) => r.rank <= 100 && byName.has(norm(r.name))).length,
      total: rows.length,
      matched: matched.length,
      unmatchedTop100: rows.filter((r) => r.rank <= 100 && !byName.has(norm(r.name))).map((r) => `${r.rank}. ${r.name}`),
      activeInBase: t.players.filter((p) => !p.retired).length,
      activeNotFound: t.players.filter((p) => !p.retired && !rows.some((r) => norm(r.name) === norm(p.name))).map((p) => p.name).slice(0, 60),
    };
  } catch (e) {
    out.errors.push(`Correspondance des noms impossible : ${e.message}`);
  }

  // 3. Jusqu'où remonte l'historique ?
  out.history = [];
  for (const d of ["2024-01-01", "2010-01-04", "1995-01-02", "1985-01-07"]) {
    try {
      const j = await get(`${API}/rankings?per_page=3&date=${d}`);
      const top = (j.data || []).map((r) => `${r.rank}. ${r.player?.full_name || r.player?.last_name} (${r.ranking_date})`);
      out.history.push({ date: d, ok: true, top });
    } catch (e) {
      out.history.push({ date: d, ok: false, error: e.message });
    }
  }
  out.ok = true;
} catch (e) {
  out.errors.push(e.message);
}

await fs.mkdir(path.dirname(OUT), { recursive: true });
await fs.writeFile(OUT, JSON.stringify(out));
console.log(`Classement ATP (essai) : ${out.ok ? `${out.rows.length} lignes, ${out.requests} requêtes` : "échec"}${out.errors.length ? " — " + out.errors.join(" | ") : ""}`);
