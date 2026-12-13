// Champions du monde de F1, saison par saison (API Jolpica, ex-Ergast).
// Lancé par GitHub (.github/workflows/f1-saisons.yml), PAS pendant la construction du site :
// les saisons terminées sont gardées dans donnees/f1-saisons.json et ne sont plus redemandées,
// seule la saison en cours est relue. Ça ménage la limite de l'API (500 requêtes par heure).
import fs from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const FILE = path.join(ROOT, "donnees/f1-saisons.json");
const API = "https://api.jolpi.ca/ergast/f1";
const MAX_REQUESTS = 400; // marge sous les 500 par heure
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let requests = 0;
async function get(url) {
  for (let attempt = 1; ; attempt++) {
    await sleep(400); // 4 requêtes par seconde au plus
    requests++;
    const res = await fetch(url, { headers: { "User-Agent": "portail-des-sports (site perso, usage non commercial)" } });
    if (res.status === 429 && attempt < 4) { console.log("Limite atteinte, pause d'une minute…"); await sleep(65000); continue; }
    if (!res.ok) throw new Error(`HTTP ${res.status} sur ${url}`);
    return res.json();
  }
}

let data = { seasons: {} };
try { data = JSON.parse(await fs.readFile(FILE, "utf8")); } catch {}
const before = JSON.stringify(data.seasons);
const thisYear = new Date().getUTCFullYear();

for (let year = 1950; year <= thisYear; year++) {
  const known = data.seasons[year];
  if (known?.final && known.v >= 2) continue; // saison terminée déjà enregistrée (classements complets)
  if (requests + 2 > MAX_REQUESTS) { console.log("Plafond de requêtes atteint, la suite au prochain passage."); break; }
  const d = await get(`${API}/${year}/driverStandings.json?limit=100`);
  const lists = d.MRData?.StandingsTable?.StandingsLists || [];
  if (!lists.length) { console.log(`${year} : pas encore de classement`); continue; }
  const L = lists[0];
  // classement complet (v2) ; « pos » vide pour un pilote non classé
  const drivers = (L.DriverStandings || []).map((s) => ({
    pos: +s.position || null, points: +s.points, wins: +s.wins, id: s.Driver.driverId, teamIds: (s.Constructors || []).map((c) => c.constructorId),
    name: `${s.Driver.givenName} ${s.Driver.familyName}`, nationality: s.Driver.nationality || null, born: s.Driver.dateOfBirth || null,
    team: (s.Constructors || []).map((c) => c.name).join(" / ") || null,
  }));
  let constructors = [];
  if (year >= 1958) { // pas de championnat constructeurs avant 1958
    const c = await get(`${API}/${year}/constructorStandings.json?limit=100`);
    const CL = c.MRData?.StandingsTable?.StandingsLists?.[0];
    constructors = (CL?.ConstructorStandings || []).map((s) => ({ pos: +s.position || null, points: +s.points, wins: +s.wins, id: s.Constructor.constructorId, name: s.Constructor.name, nationality: s.Constructor.nationality || null }));
  }
  // Saison terminée : une année passée, ou l'année en cours une fois la dernière course du calendrier courue
  let final = year < thisYear, rounds = null;
  if (!final) {
    const cal = await get(`${API}/${year}.json?limit=40`);
    rounds = (cal.MRData?.RaceTable?.Races || []).length || null;
    final = !!rounds && +L.round >= rounds;
  }
  data.seasons[year] = { v: 2, year, round: +L.round || null, rounds, final, drivers, constructors };
  console.log(`${year} : champion ${drivers[0]?.name || "?"}${constructors[0] ? `, constructeurs ${constructors[0].name}` : ""}`);
}

if (JSON.stringify(data.seasons) !== before) {
  data.updatedAt = new Date().toISOString();
  data.source = "Jolpica F1 (api.jolpi.ca), CC BY-NC-SA 4.0";
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(data, null, 1) + "\n");
  console.log(`Enregistré (${requests} requêtes).`);
} else console.log(`Rien de nouveau (${requests} requêtes).`);
