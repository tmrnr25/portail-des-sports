// Résultats de tous les Grands Prix de F1 depuis 1950 (API Jolpica), une saison par fichier :
// donnees/f1/courses-AAAA.json. Lancé par GitHub (.github/workflows/f1-saisons.yml).
// Les saisons terminées ne sont plus redemandées ; si le plafond de requêtes est atteint,
// la suite est reprise au passage suivant (limite de l'API : 500 requêtes par heure).
import fs from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const DIR = path.join(ROOT, "donnees/f1");
const API = "https://api.jolpi.ca/ergast/f1";
const MAX_REQUESTS = +(process.env.F1_MAX_REQUESTS || 380);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let requests = 0;
async function get(url) {
  for (let attempt = 1; ; attempt++) {
    await sleep(450);
    requests++;
    const res = await fetch(url, { headers: { "User-Agent": "portail-des-sports (site perso, usage non commercial)" } });
    if (res.status === 429 && attempt < 4) { console.log("Limite atteinte, pause d'une minute…"); await sleep(65000); continue; }
    if (!res.ok) throw new Error(`HTTP ${res.status} sur ${url}`);
    return res.json();
  }
}
// Toutes les pages d'une liste (100 lignes par requête)
async function all(url, pick) {
  const out = [];
  for (let offset = 0; ; offset += 100) {
    const j = await get(`${url}${url.includes("?") ? "&" : "?"}limit=100&offset=${offset}`);
    const races = pick(j);
    out.push(...races);
    const total = +j.MRData.total, got = offset + 100;
    if (got >= total) break;
  }
  return out;
}

// Qualifications complètes (depuis 1994 : position de chaque pilote, la 1re donne la pole)
// et courses sprint (depuis 2021). Complète les courses de la Map (clé : numéro de manche).
async function addQualiSprint(year, races) {
  if (year >= 1994) {
    const q = await all(`${API}/${year}/qualifying.json`, (j) => j.MRData.RaceTable.Races);
    for (const r of q) {
      const race = races.get(String(r.round));
      if (!race) continue;
      race.quali = race.quali && race.quali.length ? race.quali : [];
      for (const x of r.QualifyingResults || []) if (!race.quali.some((z) => z[0] === x.Driver.driverId)) race.quali.push([x.Driver.driverId, +x.position || null]);
      const p1 = (r.QualifyingResults || []).find((x) => x.position === "1");
      if (p1) race.pole = p1.Driver.driverId;
    }
  }
  if (year >= 2021) {
    const sp = await all(`${API}/${year}/sprint.json`, (j) => j.MRData.RaceTable.Races);
    for (const r of sp) {
      const race = races.get(String(r.round));
      if (!race) continue;
      race.sprint = race.sprint || [];
      for (const x of r.SprintResults || []) race.sprint.push([x.Driver.driverId, x.Constructor.constructorId, /^\d+$/.test(x.positionText) ? +x.position : null, +x.grid || null, +x.points || 0]);
    }
  }
}

await fs.mkdir(DIR, { recursive: true });
const thisYear = new Date().getUTCFullYear();
let changed = 0, stopped = false;

for (let year = 1950; year <= thisYear; year++) {
  const file = path.join(DIR, `courses-${year}.json`);
  let old = null;
  try { old = JSON.parse(await fs.readFile(file, "utf8")); } catch {}
  if (old?.final && old.v >= 2) continue;
  // estimation : ~5 pages de résultats + ~5 de qualifications + 2 de sprints + 1 pour le calendrier
  if (requests + 14 > MAX_REQUESTS) { stopped = true; break; }

  // Saison terminée enregistrée avant la v2 : on garde ses résultats, on ajoute seulement
  // les qualifications complètes et les sprints
  if (old?.final) {
    const races = new Map(old.races.map((r) => [String(r.round), r]));
    await addQualiSprint(year, races);
    const data = { ...old, v: 2 };
    await fs.writeFile(file, JSON.stringify(data) + "\n"); changed++;
    console.log(`${year} : qualifications${year >= 2021 ? " et sprints" : ""} ajoutés`);
    continue;
  }

  // Résultats : l'API renvoie les courses, chacune avec une partie de ses résultats par page
  const raceMap = new Map();
  const drivers = {}, constructors = {};
  const rows = await all(`${API}/${year}/results.json`, (j) => j.MRData.RaceTable.Races);
  for (const r of rows) {
    if (!raceMap.has(r.round)) raceMap.set(r.round, { round: +r.round, name: r.raceName, date: r.date, circuit: { name: r.Circuit.circuitName, locality: r.Circuit.Location?.locality, country: r.Circuit.Location?.country }, results: [], pole: null });
    const race = raceMap.get(r.round);
    for (const x of r.Results || []) {
      drivers[x.Driver.driverId] = [x.Driver.givenName, x.Driver.familyName, x.Driver.dateOfBirth || null, x.Driver.nationality || null];
      constructors[x.Constructor.constructorId] = [x.Constructor.name, x.Constructor.nationality || null];
      const pos = /^\d+$/.test(x.positionText) ? +x.position : null; // null : abandon, disqualifié…
      race.results.push([x.Driver.driverId, x.Constructor.constructorId, pos, +x.grid || null, +x.points || 0, x.FastestLap?.rank === "1" ? 1 : 0]);
    }
  }
  await addQualiSprint(year, raceMap);
  for (const race of raceMap.values()) if (!race.pole) race.pole = race.results.find((x) => x[3] === 1)?.[0] || null;

  // Saison terminée : année passée, ou toutes les courses du calendrier courues
  let final = year < thisYear;
  if (!final) {
    const cal = await get(`${API}/${year}.json?limit=40`);
    final = (cal.MRData.RaceTable.Races || []).length > 0 && raceMap.size >= cal.MRData.RaceTable.Races.length;
  }
  const data = { v: 2, year, final, races: [...raceMap.values()].sort((a, b) => a.round - b.round), drivers, constructors };
  const json = JSON.stringify(data);
  if (!old || JSON.stringify(old) !== json) { await fs.writeFile(file, json + "\n"); changed++; }
  console.log(`${year} : ${data.races.length} courses${final ? "" : " (saison en cours)"}`);
}
console.log(`${changed} saison(s) enregistrée(s), ${requests} requêtes${stopped ? " — plafond atteint, la suite au prochain passage" : ""}.`);
