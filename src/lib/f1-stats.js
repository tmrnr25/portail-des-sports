// Records d'âge, séries, victoires de loin et pays de la F1, calculés course par course
// à partir des résultats des Grands Prix (donnees/f1/courses-AAAA.json) et des champions (donnees/f1-saisons.json).
import { RACE_SEASONS, EN_FR, COUNTRY_FR, CIRCUIT_FR } from "./f1-api.js";
import { getSport } from "./sport.js";

const seasonFiles = import.meta.glob("../../donnees/f1-saisons.json", { eager: true, import: "default" });
const CHAMPS = Object.values(Object.values(seasonFiles)[0]?.seasons || {}).filter((y) => y.final).sort((a, b) => a.year - b.year);

const norm = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export const slugify = (s) => norm(s).replace(/ /g, "-");

// ---------- Nationalités ----------
const NAT_CODE = {
  Italian: "IT", British: "GB", French: "FR", Belgian: "BE", Argentine: "AR", Irish: "IE", Thai: "TH", Swiss: "CH", Monegasque: "MC", American: "US",
  German: "DE", Brazilian: "BR", Spanish: "ES", Australian: "AU", Uruguayan: "UY", Dutch: "NL", Swedish: "SE", "New Zealander": "NZ", Portuguese: "PT",
  Venezuelan: "VE", "South African": "ZA", Mexican: "MX", Canadian: "CA", Austrian: "AT", Liechtensteiner: "LI", Danish: "DK", Finnish: "FI", Japanese: "JP",
  Colombian: "CO", Chilean: "CL", Czech: "CZ", Malaysian: "MY", Hungarian: "HU", Indian: "IN", Polish: "PL", Russian: "RU", Indonesian: "ID", Chinese: "CN", "Hong Kong": "HK",
};
const NAT_SPECIAL = { "East German": "Allemagne de l’Est", Rhodesian: "Rhodésie" }; // pays disparus, sans drapeau
const flag = (code) => (code ? [...code].map((c) => String.fromCodePoint(0x1f1e6 + c.charCodeAt(0) - 65)).join("") : "");
const FR = (() => { try { return new Intl.DisplayNames(["fr"], { type: "region" }); } catch { return null; } })();
const nameOfCode = (code) => (code === "HK" ? "Hong Kong" : FR?.of(code) || code);
const CODE_OF_NAME = new Map(Object.values(NAT_CODE).map((c) => [nameOfCode(c), c]));
for (const [en, fr] of Object.entries(COUNTRY_FR)) if (!CODE_OF_NAME.has(fr)) {
  // pays organisateurs sans pilote : on retrouve le code par le nom français
  for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) { const c = String.fromCharCode(a, b); if (FR?.of(c) === fr) CODE_OF_NAME.set(fr, c); }
}
export const natName = (adj) => NAT_SPECIAL[adj] || (NAT_CODE[adj] ? nameOfCode(NAT_CODE[adj]) : adj || null);
export const emojiOf = (name) => flag(CODE_OF_NAME.get(name));
const hostName = (en) => COUNTRY_FR[en] || en;

// ---------- Courses ----------
const INDY = "Indianapolis 500";
export const RACES = RACE_SEASONS.flatMap((s) => s.races.map((r) => ({ ...r, year: s.year, fr: EN_FR[r.name] || r.name, host: hostName(r.circuit?.country), indy: r.name === INDY, season: s })));
const DRIVERS = new Map(); // id API -> { given, family, name, dob, nat }
const TEAMS = new Map();
for (const s of RACE_SEASONS) {
  for (const [id, [g, f, dob, nat]] of Object.entries(s.drivers)) DRIVERS.set(id, { id, name: `${g} ${f}`, dob, nat: natName(nat) });
  for (const [id, [name, nat]] of Object.entries(s.constructors)) TEAMS.set(id, { id, name, nat: natName(nat) });
}
const lastDate = new Map(); // année -> date de la dernière course
for (const r of RACES) if (r.date && (!lastDate.has(r.year) || r.date > lastDate.get(r.year))) lastDate.set(r.year, r.date);

// ---------- Âges ----------
const D = (s) => new Date(s + "T12:00:00Z");
function ageAt(dob, date) {
  if (!dob || !date) return null;
  const b = D(dob), d = D(date);
  let y = d.getUTCFullYear() - b.getUTCFullYear();
  const anniv = (yy) => new Date(Date.UTC(yy, b.getUTCMonth(), b.getUTCDate(), 12));
  if (anniv(b.getUTCFullYear() + y) > d) y--;
  const days = Math.round((d - anniv(b.getUTCFullYear() + y)) / 864e5);
  return { y, days, total: (d - b) / 864e5 };
}
export const ageText = (a) => (a ? `${a.y} ans et ${a.days} j` : "");

let cache;
export function f1Stats() {
  if (cache) return cache;
  const s = getSport("f1");
  const dEnt = s.f1?.driverEnt || {}, tEnt = s.f1?.teamEnt || {};
  const driver = (id) => { const d = DRIVERS.get(id) || { id, name: id }; const e = s.ent.get(dEnt[id]); return { ...d, name: e?.name || d.name, href: e && s.hasPage(e) ? s.url.entity(e) : null }; };
  const team = (id) => { const t = TEAMS.get(id) || { id, name: id }; const e = s.ent.get(tEnt[id]); return { ...t, name: e?.name || t.name, href: e && s.hasPage(e) ? s.url.entity(e) : null }; };
  const edHref = new Map(); // « nom|année » -> page de l'édition (pour relier une course)
  for (const e of s.editions) { const c = s.comps.find((x) => x.id === e.compId); if (c) { const k = `${norm(c.name)}|${e.year}`; if (!edHref.has(k)) edHref.set(k, s.url.edition ? s.url.edition(e) : null); } }
  const raceRef = (r) => ({ label: `${r.fr} ${r.year}`, href: edHref.get(`${norm(r.fr)}|${r.year}`) || null, date: r.date });

  // Parcours de chaque pilote, course par course (une ligne par course : son meilleur résultat)
  const runs = new Map(); // id pilote -> [{ race, pos, grid, fl, pole, team }]
  const teamRuns = new Map(); // id constructeur -> [{ race, win, pole }]
  for (const r of RACES) {
    const best = new Map();
    for (const [d, t, pos, grid, , fl] of r.results) {
      const cur = best.get(d);
      if (!cur || (pos && (!cur.pos || pos < cur.pos))) best.set(d, { race: r, pos, grid, fl: !!fl, pole: r.pole === d, team: t });
    }
    for (const [d, x] of best) { if (!runs.has(d)) runs.set(d, []); runs.get(d).push(x); }
    const teams = new Map();
    for (const [d, t, pos] of r.results) { const x = teams.get(t) || { race: r, win: false, pole: false }; if (pos === 1) x.win = true; if (r.pole === d) x.pole = true; teams.set(t, x); }
    for (const [t, x] of teams) { if (!teamRuns.has(t)) teamRuns.set(t, []); teamRuns.get(t).push(x); }
  }

  // 1. Âges (sans les 500 miles d'Indianapolis)
  const firstLast = (pred) => {
    const out = [];
    for (const [d, list] of runs) {
      const hits = list.filter((x) => !x.race.indy && pred(x));
      if (!hits.length) continue;
      const dob = DRIVERS.get(d)?.dob;
      const f = hits[0], l = hits.at(-1);
      out.push({ who: driver(d), n: hits.length, first: { race: raceRef(f.race), age: ageAt(dob, f.race.date) }, last: { race: raceRef(l.race), age: ageAt(dob, l.race.date) } });
    }
    return out.filter((x) => x.first.age);
  };
  const youngest = (list, k = "first") => list.slice().sort((a, b) => a[k].age.total - b[k].age.total).slice(0, 10);
  const oldest = (list, k = "last") => list.slice().sort((a, b) => b[k].age.total - a[k].age.total).slice(0, 10);
  const winners = firstLast((x) => x.pos === 1), polemen = firstLast((x) => x.pole);
  const champMap = new Map();
  for (const y of CHAMPS) {
    const c = y.drivers[0];
    if (!c) continue;
    const id = [...DRIVERS.values()].find((d) => norm(d.name) === norm(c.name) || (d.dob === c.born && norm(d.name).split(" ").at(-1) === norm(c.name).split(" ").at(-1)))?.id;
    const k = id || c.name;
    const who = id ? driver(id) : { name: c.name, href: null };
    const age = ageAt(c.born, lastDate.get(y.year));
    if (!champMap.has(k)) champMap.set(k, { who, n: 0, first: { year: y.year, age }, last: null });
    const x = champMap.get(k); x.n++; x.last = { year: y.year, age };
  }
  const champions = [...champMap.values()].filter((x) => x.first.age);
  const ages = {
    winners: { young: youngest(winners), old: oldest(winners) },
    poles: { young: youngest(polemen), old: oldest(polemen) },
    champions: { young: youngest(champions), old: oldest(champions) },
  };

  // 2. Séries : courses consécutives disputées (sans Indianapolis)
  const streak = (list, pred) => {
    let best = null, cur = null;
    for (const x of list) {
      if (x.race.indy) continue;
      if (pred(x)) { cur = cur ? { ...cur, n: cur.n + 1, to: x.race } : { n: 1, from: x.race, to: x.race }; if (!best || cur.n > best.n) best = cur; }
      else cur = null;
    }
    return best;
  };
  const streakBoard = (map, who, pred, min = 2) => [...map].map(([id, list]) => ({ who: who(id), st: streak(list, pred) }))
    .filter((x) => x.st && x.st.n >= min).sort((a, b) => b.st.n - a.st.n || String(a.st.from.date).localeCompare(String(b.st.from.date))).slice(0, 10)
    .map((x) => ({ ...x, from: raceRef(x.st.from), to: raceRef(x.st.to) }));
  // Hat-trick : pole, victoire et meilleur tour en course (meilleurs tours connus depuis 2004)
  const FL_FROM = Math.min(...RACES.filter((r) => r.results.some((x) => x[5])).map((r) => r.year));
  const hatTricks = [...runs].map(([id, list]) => ({ who: driver(id), list: list.filter((x) => x.pos === 1 && x.pole && x.fl).map((x) => x.race) }))
    .filter((x) => x.list.length).sort((a, b) => b.list.length - a.list.length || a.list.at(-1).date.localeCompare(b.list.at(-1).date)).slice(0, 15)
    .map((x) => ({ who: x.who, n: x.list.length, last: raceRef(x.list.at(-1)) }));
  const series = {
    wins: streakBoard(runs, driver, (x) => x.pos === 1),
    podiums: streakBoard(runs, driver, (x) => x.pos && x.pos <= 3),
    poles: streakBoard(runs, driver, (x) => x.pole),
    teamWins: streakBoard(teamRuns, team, (x) => x.win),
    hatTricks, flFrom: Number.isFinite(FL_FROM) ? FL_FROM : null,
  };

  // 3. Victoires de loin (grille 0 = départ des stands)
  const wins = [];
  for (const [id, list] of runs) for (const x of list) if (x.pos === 1 && !x.race.indy && x.grid != null) wins.push({ who: driver(id), race: raceRef(x.race), grid: x.grid, id });
  const far = wins.filter((w) => w.grid === 0 || w.grid >= 10).sort((a, b) => (b.grid || 99) - (a.grid || 99) || String(a.race.date).localeCompare(String(b.race.date))).slice(0, 20);
  const byDriver = new Map();
  for (const w of wins) { if (!byDriver.has(w.id)) byDriver.set(w.id, []); byDriver.get(w.id).push(w); }
  const avgGrid = [...byDriver].filter(([, l]) => l.length >= 10).map(([id, l]) => {
    const g = l.filter((w) => w.grid > 0);
    return { who: driver(id), n: l.length, avg: g.reduce((t, w) => t + w.grid, 0) / g.length, fromPole: l.filter((w) => w.grid === 1).length, worst: Math.max(...l.map((w) => w.grid || 99)) };
  }).sort((a, b) => b.avg - a.avg);
  const remontees = { far, avgGrid };

  // 4. Pays
  const C = new Map();
  const country = (name) => {
    if (!name) return null;
    if (!C.has(name)) C.set(name, { name, slug: slugify(name), emoji: emojiOf(name), drivers: new Map(), teams: new Map(), driverTitles: [], teamTitles: [], hosted: new Map(), homeWins: [], wins: 0, podiums: 0, poles: 0 });
    return C.get(name);
  };
  for (const [id, list] of runs) {
    const d = DRIVERS.get(id), c = country(d?.nat);
    if (!c) continue;
    const st = { who: driver(id), starts: list.length, wins: 0, podiums: 0, poles: 0, first: list[0].race.year, last: list.at(-1).race.year };
    for (const x of list) {
      if (x.pos === 1) st.wins++;
      if (x.pos && x.pos <= 3) st.podiums++;
      if (x.pole) st.poles++;
      if (x.pos === 1 && x.race.host === c.name) c.homeWins.push({ who: st.who, race: raceRef(x.race) });
    }
    c.wins += st.wins; c.podiums += st.podiums; c.poles += st.poles;
    c.drivers.set(id, st);
  }
  for (const [id, list] of teamRuns) {
    const t = TEAMS.get(id), c = country(t?.nat);
    if (!c) continue;
    c.teams.set(id, { who: team(id), starts: list.length, wins: list.filter((x) => x.win).length, poles: list.filter((x) => x.pole).length, first: list[0].race.year, last: list.at(-1).race.year });
  }
  const findDriverByName = (n, born) => [...DRIVERS.values()].find((d) => norm(d.name) === norm(n)) || [...DRIVERS.values()].find((d) => d.dob === born && norm(d.name).split(" ").at(-1) === norm(n).split(" ").at(-1));
  const findTeamByName = (n) => [...TEAMS.values()].find((t) => norm(t.name) === norm(n));
  const addTitle = (arr, who, year) => { let x = arr.find((z) => z.who.name === who.name); if (!x) arr.push((x = { who, years: [] })); x.years.push(year); };
  for (const y of CHAMPS) {
    const d = y.drivers[0], t = y.constructors[0];
    if (d) { const api = findDriverByName(d.name, d.born); const c = country(natName(d.nationality)); if (c) addTitle(c.driverTitles, api ? driver(api.id) : { name: d.name, href: null }, y.year); }
    if (t) { const api = findTeamByName(t.name); const c = country(natName(t.nationality)); if (c) addTitle(c.teamTitles, api ? team(api.id) : { name: t.name, href: null }, y.year); }
  }
  for (const r of RACES) {
    const c = country(r.host);
    if (!c) continue;
    if (!c.hosted.has(r.fr)) c.hosted.set(r.fr, { name: r.fr, years: [], circuits: new Set() });
    const h = c.hosted.get(r.fr); h.years.push(r.year); if (r.circuit?.name) h.circuits.add(CIRCUIT_FR[r.circuit.name] || r.circuit.name);
  }
  const countries = [...C.values()].map((c) => {
    const drivers = [...c.drivers.values()].sort((a, b) => b.wins - a.wins || b.podiums - a.podiums || b.starts - a.starts || a.who.name.localeCompare(b.who.name, "fr"));
    const teams = [...c.teams.values()].sort((a, b) => b.wins - a.wins || b.starts - a.starts);
    const hosted = [...c.hosted.values()].map((h) => ({ ...h, circuits: [...h.circuits] })).sort((a, b) => b.years.length - a.years.length);
    const nDT = c.driverTitles.reduce((t, x) => t + x.years.length, 0), nTT = c.teamTitles.reduce((t, x) => t + x.years.length, 0);
    return { ...c, drivers, teams, hosted, nDT, nTT, winners: drivers.filter((d) => d.wins > 0).length, races: hosted.reduce((t, h) => t + h.years.length, 0) };
  }).sort((a, b) => b.nDT - a.nDT || b.wins - a.wins || b.nTT - a.nTT || b.drivers.length - a.drivers.length || a.name.localeCompare(b.name, "fr"));

  // Pays de chaque fiche (nationalité de l'API)
  const byName = new Map(countries.map((c) => [c.name, c]));
  const entCountry = new Map();
  for (const [id, eid] of Object.entries(dEnt)) { const c = byName.get(DRIVERS.get(id)?.nat); if (c && !entCountry.has(eid)) entCountry.set(eid, c); }
  for (const [id, eid] of Object.entries(tEnt)) { const c = byName.get(TEAMS.get(id)?.nat); if (c && !entCountry.has(eid)) entCountry.set(eid, c); }
  cache = { ages, series, remontees, countries, countryOf: (x) => entCountry.get(x?.id) || byName.get(x?.nat?.name) || null, url: { countries: "/f1/pays/", country: (c) => `/f1/pays/${c.slug}/` } };
  return cache;
}
