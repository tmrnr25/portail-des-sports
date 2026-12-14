// Historique du classement ATP : chaque semaine, ajoute le classement publié par le site
// (/tennis/classement-atp.json, construit à partir de l'API) à donnees/tennis-classements.json.
// Lancé par GitHub (.github/workflows/classement-atp.yml). Ne fait rien si la semaine est déjà enregistrée.
import fs from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const FILE = path.join(ROOT, "donnees/tennis-classements.json");
const SITE = (process.env.SITE_URL || "https://portail-des-sports.t-moriniere25.workers.dev").replace(/\/$/, "");
const norm = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

let cur;
try {
  const res = await fetch(`${SITE}/tennis/classement-atp.json?t=${Date.now()}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  cur = await res.json();
} catch (e) {
  console.log(`Classement du site indisponible (${e.message}) : rien à enregistrer.`);
  process.exit(0);
}
if (!cur?.date || !cur.rows?.length) { console.log("Pas de classement publié cette semaine."); process.exit(0); }

let hist = { dates: [], players: {} };
try { hist = JSON.parse(await fs.readFile(FILE, "utf8")); } catch {}
if (hist.dates.includes(cur.date)) { console.log(`Classement du ${cur.date} déjà enregistré.`); process.exit(0); }

// une colonne de plus par joueur (0 : hors du classement publié cette semaine-là)
const i = hist.dates.length;
hist.dates.push(cur.date);
for (const p of Object.values(hist.players)) p.r.push(0);
for (const [rank, points, name, , country] of cur.rows) {
  const k = norm(name);
  if (!hist.players[k]) hist.players[k] = { n: name, c: country || null, r: Array(i + 1).fill(0) };
  const p = hist.players[k];
  p.r[i] = rank; p.n = name; if (country) p.c = country;
  p.p = points;
}
await fs.mkdir(path.dirname(FILE), { recursive: true });
await fs.writeFile(FILE, JSON.stringify(hist) + "\n");
console.log(`Classement du ${cur.date} ajouté (${cur.rows.length} joueurs, ${hist.dates.length} semaines enregistrées).`);
