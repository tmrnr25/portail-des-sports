// Records d'âge, séries, victoires de loin et pays de la F1, calculés course par course
// à partir des résultats des Grands Prix (donnees/f1/courses-AAAA.json) et des champions (donnees/f1-saisons.json).
import { RACE_SEASONS, EN_FR, COUNTRY_FR, CIRCUIT_FR, CITY_FR, circuitSlug, seasonHref, NON_START } from "./f1-api.js";
import { getSport } from "./sport.js";

const seasonFiles = import.meta.glob("../../donnees/f1-saisons.json", { eager: true, import: "default" });
const ALL_SEASONS = Object.values(Object.values(seasonFiles)[0]?.seasons || {}).sort((a, b) => a.year - b.year);
const CHAMPS = ALL_SEASONS.filter((y) => y.final);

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
export const RACES = RACE_SEASONS.flatMap((s) => s.races.map((r) => ({ ...r, results: r.results.filter((x) => !NON_START.test(x[6] || "")), year: s.year, fr: EN_FR[r.name] || r.name, host: hostName(r.circuit?.country), indy: r.name === INDY, season: s })));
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


// ---------- Statuts de fin de course ----------
const STATUS_FR = [
  [/^finished$|^\+\d+ laps?$|^lapped$/i, "Arrivé"], [/not classified/i, "Non classé"], [/accident|crash/i, "Accident"], [/collision/i, "Collision"], [/spun/i, "Tête-à-queue"], [/disqualif|excluded/i, "Disqualification"],
  [/power unit|^ers$|mgu|battery/i, "Groupe propulseur"], [/engine/i, "Moteur"], [/gearbox/i, "Boîte de vitesses"], [/transmission/i, "Transmission"], [/clutch/i, "Embrayage"],
  [/hydraulic/i, "Hydraulique"], [/brake/i, "Freins"], [/suspension/i, "Suspension"], [/electronic/i, "Électronique"], [/electric|alternator|ignition|spark|battery|magneto/i, "Électricité"],
  [/fuel/i, "Carburant"], [/oil/i, "Huile"], [/water|radiator|cooling|overheat/i, "Refroidissement"], [/turbo/i, "Turbo"], [/driveshaft|halfshaft|differential|axle/i, "Transmission"],
  [/wheel|tyre|puncture/i, "Roue ou pneu"], [/steering/i, "Direction"], [/throttle/i, "Accélérateur"], [/exhaust/i, "Échappement"], [/injur|illness|unwell|physical|fatigue/i, "Pilote blessé ou malade"],
  [/damage|debris/i, "Dégâts"], [/mechanical|technical|retired|vibrations|chassis|handling|front wing|rear wing|wing|aerodynamics|body|undertray|pneumatic|vibration|out of fuel/i, "Autre problème technique"],
];
export const statusFr = (st) => STATUS_FR.find(([re]) => re.test(st || ""))?.[1] || "Autre problème technique";
export const statusKind = (st) => {
  if (!st) return null;
  if (NON_START.test(st)) return "ns";
  const f = statusFr(st);
  return f === "Arrivé" ? "fin" : ["Accident", "Collision", "Tête-à-queue", "Dégâts"].includes(f) ? "acc" : f === "Disqualification" ? "dsq" : ["Pilote blessé ou malade", "Non classé"].includes(f) ? "oth" : "mec";
};
// Bilan d'arrivées d'une liste de résultats [.., statut en 7e position]
export function reliability(rows) {
  const known = rows.filter((r) => r[6]);
  const x = { n: 0, fin: 0, mec: 0, acc: 0, dsq: 0, oth: 0, causes: {}, known: known.length, total: rows.length };
  for (const r of known) {
    const k = statusKind(r[6]);
    if (k === "ns") continue;
    x.n++; x[k]++;
    if (k !== "fin") { const c = statusFr(r[6]); x.causes[c] = (x.causes[c] || 0) + 1; }
  }
  x.rate = x.n ? x.fin / x.n : null;
  x.top = Object.entries(x.causes).sort((a, b) => b[1] - a[1]).slice(0, 6);
  x.ok = rows.length > 0 && known.length / rows.length >= 0.8;
  return x;
}

let cache;
export function f1Stats() {
  if (cache) return cache;
  const s = getSport("f1");
  const dEnt = s.f1?.driverEnt || {}, tEnt = s.f1?.teamEnt || {};
  const driver = (id) => { const d = DRIVERS.get(id) || { id, name: id }; const e = s.ent.get(dEnt[id]); return { ...d, name: e?.name || d.name, href: e && s.hasPage(e) ? s.url.entity(e) : null }; };
  const team = (id) => { const t = TEAMS.get(id) || { id, name: id }; const e = s.ent.get(tEnt[id]); return { ...t, name: e?.name || t.name, href: e && s.hasPage(e) ? s.url.entity(e) : null }; };
  const edHref = new Map(); // « année-manche » -> page de l'édition (pour relier une course)
  for (const e of s.editions) if (e.raceKey && !edHref.has(e.raceKey)) edHref.set(e.raceKey, s.url.edition(e));
  const raceRef = (r) => ({ label: `${r.fr} ${r.year}`, short: r.fr, href: edHref.get(`${r.year}-${r.round}`) || null, date: r.date });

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
    const h = c.hosted.get(r.fr); h.years.push(r.year); if (r.circuit?.name) h.circuits.add(JSON.stringify({ name: CIRCUIT_FR[r.circuit.name] || r.circuit.name, href: `/f1/circuits/${circuitSlug(r.circuit)}/` }));
  }
  const countries = [...C.values()].map((c) => {
    const drivers = [...c.drivers.values()].sort((a, b) => b.wins - a.wins || b.podiums - a.podiums || b.starts - a.starts || a.who.name.localeCompare(b.who.name, "fr"));
    const teams = [...c.teams.values()].sort((a, b) => b.wins - a.wins || b.starts - a.starts);
    const hosted = [...c.hosted.values()].map((h) => ({ ...h, circuits: [...h.circuits].map((j) => JSON.parse(j)) })).sort((a, b) => b.years.length - a.years.length);
    const nDT = c.driverTitles.reduce((t, x) => t + x.years.length, 0), nTT = c.teamTitles.reduce((t, x) => t + x.years.length, 0);
    return { ...c, drivers, teams, hosted, nDT, nTT, winners: drivers.filter((d) => d.wins > 0).length, races: hosted.reduce((t, h) => t + h.years.length, 0) };
  }).sort((a, b) => b.nDT - a.nDT || b.wins - a.wins || b.nTT - a.nTT || b.drivers.length - a.drivers.length || a.name.localeCompare(b.name, "fr"));

  // Pays de chaque fiche (nationalité de l'API)
  const byName = new Map(countries.map((c) => [c.name, c]));
  const entCountry = new Map();
  for (const [id, eid] of Object.entries(dEnt)) { const c = byName.get(DRIVERS.get(id)?.nat); if (c && !entCountry.has(eid)) entCountry.set(eid, c); }
  for (const [id, eid] of Object.entries(tEnt)) { const c = byName.get(TEAMS.get(id)?.nat); if (c && !entCountry.has(eid)) entCountry.set(eid, c); }
  // 5. Saisons : classements, calendrier, évolution des points
  const SPRINT_FROM = 2021;
  const findIn = (season, name) => Object.entries(season?.drivers || {}).find(([, d]) => norm(`${d[0]} ${d[1]}`) === norm(name))?.[0];
  const findTeamIn = (season, name) => Object.entries(season?.constructors || {}).find(([, c]) => norm(c[0]) === norm(name))?.[0];
  const circuitRef = (ci) => (ci?.name ? { name: CIRCUIT_FR[ci.name] || ci.name, href: `/f1/circuits/${circuitSlug(ci)}/` } : null);
  const seasonsList = RACE_SEASONS.map((rs) => {
    const year = rs.year, st = ALL_SEASONS.find((y) => y.year === year);
    const races = rs.races.map((r) => {
      const R = RACES.find((x) => x.year === year && x.round === r.round);
      const win = r.results.find((x) => x[2] === 1);
      const spWin = (r.sprint || []).find((x) => x[2] === 1);
      return { round: r.round, date: r.date, ...raceRef(R), indy: R.indy, circuit: circuitRef(r.circuit), place: [CITY_FR[r.circuit?.locality] || r.circuit?.locality, hostName(r.circuit?.country)].filter(Boolean).join(", "),
        pole: r.pole ? driver(r.pole) : null, winner: win ? driver(win[0]) : null, team: win ? team(win[1]) : null, sprint: spWin ? driver(spWin[0]) : null };
    });
    // chiffres par pilote et constructeur sur la saison
    const per = new Map(), perT = new Map();
    const P = (m, id) => { if (!m.has(id)) m.set(id, { starts: 0, wins: 0, podiums: 0, poles: 0, pts: [], teams: new Set() }); return m.get(id); };
    rs.races.forEach((r, i) => {
      const seen = new Set();
      for (const [d, t, pos] of r.results) {
        const x = P(per, d); if (!seen.has(d)) { x.starts++; seen.add(d); } x.teams.add(t);
        if (pos === 1) x.wins++; if (pos && pos <= 3) x.podiums++;
        const y = P(perT, t); if (pos === 1) y.wins++; if (pos && pos <= 3) y.podiums++;
      }
      if (r.pole) { P(per, r.pole).poles++; const t = r.results.find((x) => x[0] === r.pole)?.[1]; if (t) P(perT, t).poles++; }
      // points de la manche (course + sprint), cumulés
      const pts = new Map();
      for (const [d, , , , p] of r.results) pts.set(d, (pts.get(d) || 0) + (p || 0));
      for (const [d, , , , p] of r.sprint || []) pts.set(d, (pts.get(d) || 0) + (p || 0));
      for (const [d, x] of per) { const prev = x.pts.length ? x.pts.at(-1) : 0; while (x.pts.length < i) x.pts.push(prev); x.pts.push(prev + (pts.get(d) || 0)); }
    });
    for (const x of per.values()) while (x.pts.length < rs.races.length) x.pts.push(x.pts.at(-1) || 0);
    // classements officiels (complets depuis la v2 des données) ; sinon recalculés à partir des courses
    let drivers = (st?.drivers || []).map((d) => { const id = d.id || findIn(rs, d.name); const x = per.get(id); return { pos: d.pos, points: d.points, wins: d.wins, who: id ? driver(id) : { name: d.name, href: null }, id, teams: (d.teamIds?.length ? d.teamIds : [...(x?.teams || [])]).map(team), starts: x?.starts || 0, podiums: x?.podiums || 0, poles: x?.poles || 0 }; });
    const official = drivers.length > 0, complete = official && drivers.length >= per.size - 2;
    if (!complete) {
      const known = new Set(drivers.map((d) => d.id));
      const rest = [...per].filter(([id]) => !known.has(id)).map(([id, x]) => ({ pos: null, points: x.pts.at(-1) || 0, wins: x.wins, who: driver(id), id, teams: [...x.teams].map(team), starts: x.starts, podiums: x.podiums, poles: x.poles }))
        .sort((a, b) => b.points - a.points || b.wins - a.wins || b.podiums - a.podiums);
      drivers = [...drivers, ...rest];
    }
    const constructors = year < 1958 ? [] : (st?.constructors || []).map((c) => { const id = c.id || findTeamIn(rs, c.name); const x = perT.get(id); return { pos: c.pos, points: c.points, wins: c.wins, who: id ? team(id) : { name: c.name, href: null }, podiums: x?.podiums || 0, poles: x?.poles || 0 }; });
    const top = drivers.slice(0, 6).filter((d) => per.has(d.id));
    const chart = { labels: races.map((r) => r.short), series: top.map((d) => ({ who: d.who, values: per.get(d.id).pts })) };
    return { year, final: st?.final ?? rs.final, href: seasonHref(year), races, drivers, constructors, complete: complete || !official, chart, sprints: year >= SPRINT_FROM && rs.races.some((r) => r.sprint?.length), champion: (st?.final ?? rs.final) ? drivers[0] : null, champTeam: (st?.final ?? rs.final) ? constructors[0] || null : null };
  }).sort((a, b) => b.year - a.year);

  // 6. Constructeurs : saison par saison et pilotes passés par l'écurie
  const apiIdsOf = (map, eid) => Object.entries(map).filter(([, v]) => v === eid).map(([k]) => k);
  const teamProfile = (eid) => {
    const ids = new Set(apiIdsOf(tEnt, eid));
    if (!ids.size) return null;
    const years = new Map(), drv = new Map();
    for (const r of RACES) {
      const mine = r.results.filter((x) => ids.has(x[1]));
      if (!mine.length) continue;
      if (!years.has(r.year)) years.set(r.year, { year: r.year, starts: 0, wins: 0, podiums: 0, poles: 0, drivers: new Set(), names: new Set() });
      const y = years.get(r.year); y.starts++;
      for (const [d, t, pos] of mine) {
        y.drivers.add(d); y.names.add(TEAMS.get(t)?.name);
        if (pos === 1) y.wins++; if (pos && pos <= 3) y.podiums++;
        if (!drv.has(d)) drv.set(d, { id: d, first: r.year, last: r.year, starts: 0, wins: 0, podiums: 0, poles: 0, races: new Set() });
        const z = drv.get(d); z.last = r.year;
        if (!z.races.has(`${r.year}-${r.round}`)) { z.races.add(`${r.year}-${r.round}`); z.starts++; }
        if (pos === 1) z.wins++; if (pos && pos <= 3) z.podiums++;
      }
      if (mine.some((x) => x[0] === r.pole)) { y.poles++; drv.get(r.pole).poles++; }
    }
    const seasons = [...years.values()].map((y) => {
      const st = ALL_SEASONS.find((z) => z.year === y.year);
      const c = (st?.constructors || []).find((c) => ids.has(c.id) || [...ids].some((id) => norm(TEAMS.get(id)?.name) === norm(c.name)));
      return { ...y, drivers: [...y.drivers].map(driver), names: [...y.names].filter(Boolean), pos: c?.pos || null, points: c?.points ?? null };
    }).sort((a, b) => b.year - a.year);
    const drivers = [...drv.values()].map(({ races, ...z }) => ({ ...z, who: driver(z.id) })).sort((a, b) => b.wins - a.wins || b.podiums - a.podiums || b.starts - a.starts);
    // nom le plus courant de l'écurie : les autres noms (Toro Rosso, AlphaTauri…) sont signalés saison par saison
    const cnt = new Map(); for (const y of seasons) { const k = y.names.join(" / "); cnt.set(k, (cnt.get(k) || 0) + 1); }
    const mainName = [...cnt].sort((a, b) => b[1] - a[1])[0]?.[0];
    return { seasons, drivers, mainName, first: Math.min(...years.keys()), last: Math.max(...years.keys()) };
  };

  // 7. Circuits
  const CI = new Map();
  for (const r of RACES) {
    if (!r.circuit?.name) continue;
    const slug = circuitSlug(r.circuit);
    if (!CI.has(slug)) CI.set(slug, { slug, name: CIRCUIT_FR[r.circuit.name] || r.circuit.name, city: CITY_FR[r.circuit.locality] || r.circuit.locality, country: r.host, emoji: emojiOf(r.host), races: [] });
    CI.get(slug).races.push(r);
  }
  const board = (list, key, who) => { const m = new Map(); for (const r of list) { const k = key(r); if (!k) continue; m.set(k, (m.get(k) || 0) + 1); } return [...m].map(([k, n]) => ({ who: who(k), n })).sort((a, b) => b.n - a.n).slice(0, 10); };
  const circuits = [...CI.values()].map((c) => {
    const winOf = (r) => r.results.find((x) => x[2] === 1);
    const gps = new Map();
    for (const r of c.races) { if (!gps.has(r.fr)) gps.set(r.fr, []); gps.get(r.fr).push(r.year); }
    return { ...c, href: `/f1/circuits/${c.slug}/`, n: c.races.length, first: c.races[0].year, last: c.races.at(-1).year,
      gps: [...gps].map(([name, years]) => ({ name, years, comp: s.comps.find((x) => x.name === name) || null })),
      editions: c.races.slice().reverse().map((r) => { const w = winOf(r); return { ...raceRef(r), year: r.year, pole: r.pole ? driver(r.pole) : null, winner: w ? driver(w[0]) : null, team: w ? team(w[1]) : null }; }),
      wins: board(c.races, (r) => winOf(r)?.[0], driver), poles: board(c.races, (r) => r.pole, driver), teamWins: board(c.races, (r) => winOf(r)?.[1], team),
      lastWinner: (() => { const w = winOf(c.races.at(-1)); return w ? driver(w[0]) : null; })() };
  }).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, "fr"));
  const circuitsByCountry = (name) => circuits.filter((c) => c.country === name);

  // 8. Duels entre coéquipiers (même écurie, même course ; sans Indianapolis)
  const duels = (eid) => {
    const ids = new Set(apiIdsOf(dEnt, eid));
    if (!ids.size) return null;
    const rows = new Map();
    for (const r of RACES) {
      if (r.indy) continue;
      const me = r.results.find((x) => ids.has(x[0]));
      if (!me) continue;
      const q = r.quali?.length ? new Map(r.quali.map(([d, p]) => [d, p])) : null;
      const qPos = (x) => (q ? q.get(x[0]) || null : x[3] || null); // qualifications, sinon place sur la grille
      const mates = new Set();
      for (const o of r.results) {
        if (o[1] !== me[1] || ids.has(o[0]) || mates.has(o[0])) continue;
        mates.add(o[0]);
        const k = `${r.year}|${me[1]}|${o[0]}`;
        if (!rows.has(k)) rows.set(k, { year: r.year, team: team(me[1]), mate: driver(o[0]), mateId: o[0], races: 0, q: [0, 0], r: [0, 0], grid: !q });
        const row = rows.get(k); row.races++;
        if (q) row.grid = false;
        const a = qPos(me), b = qPos(o);
        if (a && b && a !== b) row.q[a < b ? 0 : 1]++;
        if (me[2] && o[2] && me[2] !== o[2]) row.r[me[2] < o[2] ? 0 : 1]++;
      }
    }
    const list = [...rows.values()].sort((a, b) => b.year - a.year || b.races - a.races);
    if (!list.length) return null;
    const tot = list.reduce((t, x) => ({ q: [t.q[0] + x.q[0], t.q[1] + x.q[1]], r: [t.r[0] + x.r[0], t.r[1] + x.r[1]] }), { q: [0, 0], r: [0, 0] });
    const quali = RACES.some((r) => r.quali?.length);
    return { list, tot, quali, gridBefore: quali ? Math.min(...RACES.filter((r) => r.quali?.length).map((r) => r.year)) : null };
  };

  // Pilotes et constructeurs présents dans les résultats mais sans fiche (pour la page État des données)
  const noPage = (map, ref, statsOf) => [...map.keys()].map((id) => ({ id, who: ref(id), ...statsOf(id) })).filter((x) => !x.who.href)
    .sort((a, b) => b.wins - a.wins || b.podiums - a.podiums || b.starts - a.starts || a.who.name.localeCompare(b.who.name, "fr"));
  const dStats = (id) => { const l = runs.get(id) || []; return { starts: l.length, wins: l.filter((x) => x.pos === 1).length, podiums: l.filter((x) => x.pos && x.pos <= 3).length, first: l[0]?.race.year, last: l.at(-1)?.race.year, indyOnly: l.length > 0 && l.every((x) => x.race.indy) }; };
  const tStats = (id) => { const l = teamRuns.get(id) || []; return { starts: l.length, wins: l.filter((x) => x.win).length, podiums: 0, first: l[0]?.race.year, last: l.at(-1)?.race.year }; };
  const linked = new Set([...Object.values(dEnt), ...Object.values(tEnt)]);
  const unlinked = [...(s.groups.main || []), ...(s.groups.second || [])].filter((x) => !linked.has(x.id) && !String(x.id).startsWith("api-"))
    .map((x) => ({ name: x.name, kind: x.group === "main" ? "pilote" : "constructeur", href: s.hasPage(x) ? s.url.entity(x) : null }));
  const missing = { drivers: noPage(runs, driver, dStats), teams: noPage(teamRuns, team, tStats), unlinked };

  // 9. Fiabilité : résultats bruts par fiche (pilote ou constructeur), saison par saison pour les constructeurs
  const rowsByEnt = new Map();
  for (const r of RACES) for (const x of r.results) {
    for (const eid of [dEnt[x[0]], tEnt[x[1]]]) { if (!eid) continue; if (!rowsByEnt.has(eid)) rowsByEnt.set(eid, []); rowsByEnt.get(eid).push({ year: r.year, row: x }); }
  }
  const reliabilityOf = (eid) => { const l = rowsByEnt.get(eid) || []; const all = reliability(l.map((z) => z.row)); const by = new Map(); for (const z of l) { if (!by.has(z.year)) by.set(z.year, []); by.get(z.year).push(z.row); } all.byYear = new Map([...by].map(([y, rows]) => [y, reliability(rows)])); return all; };
  const relBoard = (group, min) => s.groups[group].map((x) => s.ent.get(x.id)).filter((e) => e && s.hasPage(e)).map((e) => ({ who: { name: e.name, href: s.url.entity(e) }, r: reliabilityOf(e.id) }))
    .filter((x) => x.r.ok && x.r.n >= min).sort((a, b) => b.r.rate - a.r.rate).slice(0, 15);
  const reliabilityBoards = { drivers: relBoard("main", 100), teams: relBoard("second", 150) };

  cache = { ages, series, remontees, countries, seasons: seasonsList, reliabilityOf, reliabilityBoards, missing, teamProfile, circuits, circuitsByCountry, duels, countryOf: (x) => entCountry.get(x?.id) || byName.get(x?.nat?.name) || null, url: { countries: "/f1/pays/", country: (c) => `/f1/pays/${c.slug}/`, seasons: "/f1/saisons/", circuits: "/f1/circuits/" } };
  return cache;
}
