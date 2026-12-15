// Base de Jeff Sackmann (donnees/tennis-sackmann/, écrite par scripts/fetch-sackmann.mjs) reliée aux fiches Notion :
// matchs du circuit principal depuis 1968 (scores, têtes de série, tableaux, face-à-face, bilans)
// et classement ATP depuis 1973 (semaines n° 1 et top 10, meilleur classement, courbe de carrière).
import fs from "node:fs";
import path from "node:path";
import data from "../data/tennis.json";

export const SACKMANN_CREDIT = { text: "Matchs et classements ATP : Jeff Sackmann (tennis_atp), licence CC BY-NC-SA 4.0", url: "https://github.com/JeffSackmann/tennis_atp" };

const DIR = path.resolve(process.cwd(), "donnees/tennis-sackmann");
const read = (f) => { try { return JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")); } catch { return null; } };
const JOUEURS = read("joueurs.json") || {};
const RANKS = read("classements.json") || { months: [], ranks: {}, curves: {}, last: null };
export const sackAvailable = Object.keys(JOUEURS).length > 0;

const norm = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export const SURF_FR = { Hard: "Dur", Clay: "Terre battue", Grass: "Gazon", Carpet: "Moquette" };
export const LEVEL_FR = { G: "Grand Chelem", M: "Masters 1000", F: "ATP Finals", O: "Jeux Olympiques", A: "ATP 500 et 250" };
const ROUND_ORDER = { R128: 1, R64: 2, R32: 3, R16: 4, RR: 5, QF: 6, SF: 7, BR: 8, F: 9 };
export const ROUND_FR = { R128: "1er tour", R64: "2e tour", R32: "3e tour", R16: "Huitième", RR: "Phase de groupe", QF: "Quart", SF: "Demie", BR: "Match pour le bronze", F: "Finale" };
// Score : « RET » (abandon), « W/O » (forfait), « DEF » (disqualification)
export const scoreFr = (s) => (s || "").replace(/\bRET\b/g, "ab.").replace(/W\/O/g, "forfait").replace(/\bDEF\b/g, "disq.").replace(/\s+/g, " ").trim();

// ---------- Matchs ----------
const YEARS = [];
for (const f of (() => { try { return fs.readdirSync(DIR); } catch { return []; } })()) { const m = f.match(/^matchs-(\d{4})\.json$/); if (m) YEARS.push(+m[1]); }
YEARS.sort((a, b) => a - b);
// la Laver Cup n'est pas une épreuve officielle de l'ATP (les autres épreuves par équipes comptent, la Coupe Davis n'est pas dans la base)
const TEAM = /laver cup/i;
export const TOURNEYS = new Map(); // tid -> { name, surface, draw, level, date, year }
export const MATCHES = []; // { tid, round, w, l, ws, ls, score, n, date }
for (const y of YEARS) {
  const d = read(`matchs-${y}.json`);
  for (const [tid, [name, surface, draw, level, date]] of Object.entries(d.tourneys)) if (!TEAM.test(name)) TOURNEYS.set(tid, { tid, name, surface, draw, level, date, year: y });
  for (const [tid, round, w, l, ws, ls, score, n] of d.m) if (TOURNEYS.has(tid)) MATCHES.push({ tid, round, w, l, ws, ls, score, n, date: TOURNEYS.get(tid).date, year: y });
}
MATCHES.sort((a, b) => a.date - b.date || (ROUND_ORDER[a.round] || 0) - (ROUND_ORDER[b.round] || 0) || a.n - b.n);
const byPlayer = new Map(); // id Sackmann -> matchs
for (const m of MATCHES) for (const id of [m.w, m.l]) { if (!byPlayer.has(id)) byPlayer.set(id, []); byPlayer.get(id).push(m); }
const byTourney = new Map();
for (const m of MATCHES) { if (!byTourney.has(m.tid)) byTourney.set(m.tid, []); byTourney.get(m.tid).push(m); }
export const sackName = (id) => JOUEURS[id]?.[0] || "";
export const LAST_MATCH = MATCHES.length ? MATCHES.at(-1).date : null; // date du dernier tournoi de la base

// ---------- Joueurs : fiche Notion -> id Sackmann ----------
// Plusieurs écritures sont essayées : trémas (ö = oe), tirets, apostrophes, « Sr. »/« Jr. », initiales,
// ordre des noms (Chung Hyeon = Hyeon Chung), puis même nom de famille et même initiale s'il n'y a qu'un candidat.
const deumlaut = (s) => (s || "").toLowerCase().replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ä/g, "ae").replace(/ß/g, "ss");
const keysOf = (name) => {
  const out = new Set();
  for (const base of [name, deumlaut(name)]) {
    const n = norm(base.replace(/['’]/g, ""));
    const w = n.split(" ").filter((x) => !/^(sr|jr|ii|iii)$/.test(x));
    const v = [w, w.filter((x) => x.length > 1)];
    for (const t of v) { out.add(t.join(" ")); out.add(t.slice().sort().join(" ")); out.add(t.join("")); }
  }
  return [...out].filter(Boolean);
};
const byKey = new Map();
for (const [id, [name, , dob]] of Object.entries(JOUEURS)) for (const k of keysOf(name)) { if (!byKey.has(k)) byKey.set(k, []); const l = byKey.get(k); if (!l.some((x) => x.id === +id)) l.push({ id: +id, dob, name }); }
const byLastInit = new Map();
for (const [id, [name, , dob]] of Object.entries(JOUEURS)) { const w = norm(deumlaut(name)).split(" "); const k = `${w.at(-1)}|${w[0]?.[0]}`; if (!byLastInit.has(k)) byLastInit.set(k, []); byLastInit.get(k).push({ id: +id, dob, name }); }
const weight = (id) => byPlayer.get(id)?.length || 0;
export const sackIdOf = new Map(); // pid Notion -> id Sackmann
export const pidOfSack = new Map();
for (const p of data.players) {
  const b = p.birth ? +p.birth.replace(/-/g, "") : null;
  const choose = (c) => { if (!c.length) return null; if (c.length === 1) return c[0]; return (b && c.find((x) => x.dob === b)) || c.slice().sort((x, y) => weight(y.id) - weight(x.id))[0]; };
  let pick = null;
  for (const k of keysOf(p.name)) { pick = choose(byKey.get(k) || []); if (pick) break; }
  // prénoms d'usage et translittérations courantes
  const al = norm(deumlaut(p.name)).replace(/^bobby /, "robert ").replace(/^stanislas /, "stan ").replace(/^ievgueni /, "yevgeny ").replace(/^evgueni /, "yevgeny ");
  if (!pick) pick = choose(byKey.get(al) || []);
  if (!pick) {
    // nom de famille composé : « Ramos-Viñolas » -> « Ramos » ; puis même nom de famille et même initiale
    const w = norm(deumlaut(p.name)).split(" ").filter((x) => !/^(sr|jr)$/.test(x));
    const lasts = [w.at(-1), norm(p.name.split("-")[0]).split(" ").at(-1)];
    for (const last of lasts) {
      const c = (byLastInit.get(`${last}|${w[0]?.[0]}`) || []).filter((x) => !b || !x.dob || x.dob === b);
      if (c.length === 1 || (b && c.some((x) => x.dob === b))) { pick = choose(c); break; }
    }
  }
  if (!pick) {
    // noms inclus l'un dans l'autre (« Daniel Mérida » = « Daniel Merida Aguilar »)
    {
      const w = new Set(al.split(" ").filter((x) => x.length > 1 && !/^(sr|jr)$/.test(x)));
      const c = [];
      for (const [id, [name, , dob]] of Object.entries(JOUEURS)) {
        const v = new Set(norm(deumlaut(name)).split(" "));
        if (w.size >= 2 && [...w].every((x) => v.has(x))) c.push({ id: +id, dob, name });
      }
      if (c.length === 1 || (b && c.some((x) => x.dob === b))) pick = choose(c);
    }
  }
  if (pick && (byPlayer.has(pick.id) || RANKS.ranks[pick.id]) && !pidOfSack.has(pick.id)) { sackIdOf.set(p.id, pick.id); pidOfSack.set(pick.id, p.id); }
}

// ---------- Éditions Notion -> tournoi Sackmann (par la finale : même année, même vainqueur, même finaliste) ----------
const finalsByYearWinner = new Map();
for (const m of MATCHES) if (m.round === "F") { const k = `${m.year}|${m.w}`; if (!finalsByYearWinner.has(k)) finalsByYearWinner.set(k, []); finalsByYearWinner.get(k).push(m); }
const dnum = (s) => (s ? +s.replace(/-/g, "") : null);
export const tidOfEdition = new Map();
for (const e of data.editions) {
  if (e.v?.length !== 1) continue;
  const w = sackIdOf.get(e.v[0]);
  if (!w) continue;
  let c = finalsByYearWinner.get(`${e.year}|${w}`) || [];
  const f = e.f?.length === 1 ? sackIdOf.get(e.f[0]) : null;
  if (f) c = c.filter((m) => m.l === f);
  const start = dnum(e.start || e.end);
  if (c.length > 1 && start) c = c.slice().sort((a, b) => Math.abs(a.date - start) - Math.abs(b.date - start));
  const m = c[0];
  if (!m) continue;
  // date trop éloignée : on s'abstient (45 jours de marge quand le finaliste correspond aussi, car la même finale
  // peut se jouer deux fois dans l'année, ex. Sinner–Zverev à Miami et à Wimbledon 2026)
  if (start && Math.abs(daysBetween(m.date, start)) > (f && c.length === 1 ? 45 : 21)) continue;
  if (!f && !start && c.length > 1) continue;
  tidOfEdition.set(e.id, m.tid);
}
export const editionIdOfTid = new Map([...tidOfEdition].map(([e, t]) => [t, e]));
function daysBetween(a, b) { const D = (n) => Date.UTC(Math.floor(n / 1e4), Math.floor(n / 100) % 100 - 1, n % 100); return (D(a) - D(b)) / 864e5; }


// ---------- Compléments automatiques des données Notion (éditions et joueurs reliés) ----------
// Codes pays (CIO, comme dans la base et le classement ATP) -> code ISO à deux lettres
export const ISO3 = { ARG: "AR", AUS: "AU", AUT: "AT", BEL: "BE", BIH: "BA", BLR: "BY", BOL: "BO", BRA: "BR", BUL: "BG", CAN: "CA", CHI: "CL", CHN: "CN", COL: "CO", CRO: "HR", CYP: "CY", CZE: "CZ", DEN: "DK", DOM: "DO", ECU: "EC", EGY: "EG", ESP: "ES", EST: "EE", FIN: "FI", FRA: "FR", GBR: "GB", GEO: "GE", GER: "DE", GRE: "GR", HKG: "HK", HUN: "HU", IND: "IN", INA: "ID", IRL: "IE", ISR: "IL", ITA: "IT", JPN: "JP", KAZ: "KZ", KOR: "KR", LAT: "LV", LTU: "LT", LUX: "LU", MAR: "MA", MDA: "MD", MEX: "MX", MON: "MC", NED: "NL", NOR: "NO", NZL: "NZ", PAR: "PY", PER: "PE", PHI: "PH", POL: "PL", POR: "PT", PUR: "PR", ROU: "RO", RSA: "ZA", RUS: "RU", SRB: "RS", SLO: "SI", SUI: "CH", SVK: "SK", SWE: "SE", TPE: "TW", THA: "TH", TUN: "TN", TUR: "TR", UKR: "UA", URU: "UY", USA: "US", UZB: "UZ", VEN: "VE", ZIM: "ZW", LBN: "LB", JOR: "JO", QAT: "QA", KSA: "SA", UAE: "AE", BAR: "BB", CRC: "CR", ESA: "SV", GUA: "GT", IRI: "IR", PAK: "PK", SGP: "SG", VIE: "VN", MLT: "MT", ISL: "IS", ARM: "AM", AZE: "AZ", MKD: "MK", MNE: "ME", ALB: "AL", KOS: "XK" };
const FRN = (() => { try { return new Intl.DisplayNames(["fr"], { type: "region" }); } catch { return null; } })();
const flagOf = (a2) => (a2 && a2.length === 2 ? [...a2].map((c) => String.fromCodePoint(0x1f1e6 + c.charCodeAt(0) - 65)).join("") : "");
// pays d'un code : le nom déjà utilisé dans la base Notion pour ce drapeau, sinon le nom français
const natByEmoji = new Map(data.players.filter((p) => p.nat?.emoji).map((p) => [p.nat.emoji, p.nat]));
export function iocCountry(code) {
  const a2 = ISO3[code];
  if (!a2) return null;
  const emoji = flagOf(a2);
  return natByEmoji.get(emoji) || { name: FRN?.of(a2) || code, emoji };
}
// drapeau d'un joueur de la base : celui de sa fiche Notion, sinon celui de son pays dans la base
const natOfPid = new Map(data.players.map((p) => [p.id, p.nat]));
export const flagOfSack = (id) => natOfPid.get(pidOfSack.get(id))?.emoji || iocCountry(JOUEURS[id]?.[1])?.emoji || "";
export const autoFilled = { rounds: 0, fs: 0, birth: 0, height: 0, hand: 0, nat: 0 };
{
  const compById = new Map(data.competitions.map((c) => [c.id, c]));
  for (const e of data.editions) {
    const tid = tidOfEdition.get(e.id);
    if (!tid) continue;
    const ms = byTourney.get(tid) || [];
    const c = compById.get(e.compId) || {};
    const group = c.category === "ATP Finals" || e.category === "Masters" || /finals/i.test(c.name || "");
    const losers = (r) => [...new Set(ms.filter((m) => m.round === r).map((m) => m.l))];
    const top = new Set([...ms.filter((m) => ["SF", "F"].includes(m.round)).flatMap((m) => [m.w, m.l])]);
    const want = { sf: losers("SF"), qf: group ? [...new Set(ms.filter((m) => m.round === "RR").flatMap((m) => [m.w, m.l]))].filter((x) => !top.has(x)) : losers("QF"), r16: e.category === "Grand Chelem" ? losers("R16") : [] };
    e.extra = e.extra || {};
    for (const [k, ids] of Object.entries(want)) {
      if (!ids.length || (e[k] && e[k].length)) continue;
      e[k] = ids.map((x) => pidOfSack.get(x)).filter(Boolean);
      const other = ids.filter((x) => !pidOfSack.has(x) && sackName(x)).map((x) => ({ name: sackName(x), flag: flagOfSack(x) }));
      if (other.length) e.extra[k] = other; // joueurs sans fiche : affichés sans lien
      autoFilled.rounds++;
    }
    // médaille de bronze olympique : vainqueur du match pour la 3e place
    const br = ms.find((m) => m.round === "BR");
    if (br && !(e.b || []).length && pidOfSack.get(br.w)) e.b = [pidOfSack.get(br.w)];
    // statut de la finale d'après le score
    const fin = ms.find((m) => m.round === "F");
    if (fin && !e.fs) { const st = /W\/O/.test(fin.score) ? "Forfait" : /\bRET\b/.test(fin.score) ? "Abandon" : /\bDEF\b/.test(fin.score) ? "Disqualification" : null; if (st) { e.fs = st; autoFilled.fs++; } }
  }
  // joueurs : naissance, taille, main et nationalité quand la fiche ne les a pas
  for (const p of data.players) {
    const j = JOUEURS[sackIdOf.get(p.id)];
    if (!j) continue;
    const [, ioc, dob, hand, ht] = j;
    if (!p.birth && dob) { const d = String(dob); p.birth = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`; autoFilled.birth++; }
    if (!p.height && ht) { p.height = `${ht} cm`; autoFilled.height++; }
    if (!p.hand && hand) { p.hand = hand === "L" ? "Gaucher" : "Droitier"; autoFilled.hand++; }
    if (!p.nat?.name && ioc) { const n = iocCountry(ioc); if (n) { p.nat = n; autoFilled.nat++; } }
  }
}
// Top 10 de fin d'année (1973 à la dernière saison terminée de la base) : [{ year, top: [[{ pid, name }]] }]
export const sackYearEnd = Object.entries(RANKS.yearEnd || {}).map(([y, rows]) => ({ year: +y, source: "sackmann", top: Array.from({ length: 10 }, (_, i) => rows.filter(([, r]) => r === i + 1).map(([id]) => ({ pid: pidOfSack.get(id) || null, name: sackName(id) }))) }));

// Détails d'une édition : score de la finale, taille du tableau, têtes de série, tableau final (quarts → finale)
// ---------- Scores saisis dans Notion (éditions que la base Sackmann n'a pas, ex. après juin 2026) ----------
// Lignes du type « Sinner (1) bat Djokovic (7) : 6-4 6-4 6-4 » ; les noms sont retrouvés parmi les joueurs de l'édition.
const PBY = new Map(data.players.map((p) => [p.id, p]));
const cleanScore = (s) => (s || "").replace(/\s*\(\s*/g, "(").replace(/\s*\)/g, ")").replace(/\s+/g, " ").trim();
function notionMatcher(e) {
  const pool = [...new Set([...e.v, ...e.f, ...e.sf, ...e.qf, ...(e.r16 || []), ...(e.b || [])])].map((id) => PBY.get(id)).filter(Boolean);
  const find = (list, last, ini) => {
    let c = list.filter((p) => { const n = norm(p.name); return n === last || n.endsWith(" " + last); });
    if (ini && c.length > 1) c = c.filter((p) => norm(p.name)[0] === ini);
    return c;
  };
  return (raw) => {
    const t = raw.trim(), m = t.match(/^(\p{L})\.\s*(.+)$/u);
    const ini = m ? norm(m[1]) : null, last = norm(m ? m[2] : t);
    if (!last) return null;
    const a = find(pool, last, ini); if (a.length) return a[0].id;
    const b = find(data.players, last, ini); return b.length === 1 ? b[0].id : null;
  };
}
const LINE = /^(.+?)(?:\s*\(([^)]*)\))?\s+bat\s+(.+?)(?:\s*\(([^)]*)\))?\s*:\s*(.+)$/i;
const ncache = new Map();
function notionMatches(e) {
  if (ncache.has(e.id)) return ncache.get(e.id);
  const nx = e.nx || {};
  let out = null;
  if (nx.finalScore || nx.sfScores || nx.qfScores || nx.r16Scores) {
    const pidOf = notionMatcher(e), names = new Map(), seeds = new Map();
    const key = (txt) => { const pid = pidOf(txt); const k = pid || "t:" + txt.trim(); if (!pid) names.set(k, txt.trim()); return k; };
    const setSeed = (k, v) => { if (k && v && !seeds.has(k)) seeds.set(k, v.trim()); };
    const ms = [];
    for (const [r, f] of [["R16", "r16Scores"], ["QF", "qfScores"], ["SF", "sfScores"]]) {
      (nx[f] || "").split(/\n+/).map((l) => l.trim()).filter(Boolean).forEach((l, n) => {
        const x = l.match(LINE); if (!x) return;
        const w = key(x[1]), lo = key(x[3]);
        setSeed(w, x[2]); setSeed(lo, x[4]);
        ms.push({ round: r, w, l: lo, score: cleanScore(x[5]), n });
      });
    }
    if (e.v.length === 1 && e.f.length === 1) {
      ms.push({ round: "F", w: e.v[0], l: e.f[0], score: cleanScore(nx.finalScore), n: 0 });
      setSeed(e.v[0], nx.seedW); setSeed(e.f[0], nx.seedF);
    }
    for (const l of (nx.seeds || "").split(/\n+/)) {
      const x = l.trim().match(/^(\S+)\s*[–—:-]\s*(.+)$/); if (!x) continue;
      const pid = pidOf(x[2]); if (pid) setSeed(pid, x[1]);
    }
    const who = (k) => (k ? { id: k, pid: PBY.has(k) ? k : null, name: PBY.get(k)?.name || names.get(k) || "?", seed: seeds.get(k) || null, flag: natOfPid.get(k)?.emoji || "" } : null);
    out = { ms, seeds, who };
  }
  ncache.set(e.id, out);
  return out;
}

export function editionDetails(e) {
  const tid = tidOfEdition.get(e.id);
  const sms = tid ? byTourney.get(tid) || [] : [];
  if (tid && (sms.some((m) => m.round === "F") || !e.nx)) {
    const t = TOURNEYS.get(tid), ms = sms;
    const seeds = new Map();
    for (const m of ms) { if (m.ws) seeds.set(m.w, m.ws); if (m.ls) seeds.set(m.l, m.ls); }
    const seedOf = (pid) => seeds.get(sackIdOf.get(pid)) || null;
    const fin = ms.find((m) => m.round === "F");
    const who = (id) => ({ id, pid: pidOfSack.get(id) || null, name: sackName(id), seed: seeds.get(id) || null });
    const rounds = ["R16", "QF", "SF", "BR", "F"].map((r) => [r, ms.filter((m) => m.round === r).map((m) => ({ w: who(m.w), l: who(m.l), score: scoreFr(m.score) }))]).filter(([, l]) => l.length);
    return { src: "sackmann", tid, draw: t.draw, score: fin ? scoreFr(fin.score) : null, seedOf, rounds, seeded: seeds.size > 0 };
  }
  const nm = notionMatches(e);
  if (!nm) return null;
  const fin = nm.ms.find((m) => m.round === "F");
  const rounds = ["R16", "QF", "SF", "F"].map((r) => [r, nm.ms.filter((m) => m.round === r).map((m) => ({ w: nm.who(m.w), l: nm.who(m.l), score: m.score }))]).filter(([, l]) => l.length);
  return { src: "notion", tid: null, draw: null, score: fin?.score || null, seedOf: (pid) => nm.seeds.get(pid) || null, rounds, seeded: nm.seeds.size > 0 };
}

const ORDER = ["R16", "QF", "SF", "F"];
// colonnes de la finale vers le premier tour affiché (chaque joueur vient du match qu'il a gagné au tour d'avant)
function buildBracket(ms, who, start, conv = (s) => s) {
  const fin = ms.find((m) => m.round === "F");
  const wonIn = (r, id) => ms.find((m) => m.round === r && m.w === id) || null;
  const cols = [[fin]];
  for (let i = 3; i > start; i--) {
    const prev = [];
    for (const m of cols[0]) {
      if (!m) { prev.push(null, null); continue; }
      const a = wonIn(ORDER[i - 1], m.w), b = wonIn(ORDER[i - 1], m.l);
      prev.push(...[a, b].sort((x, y) => (x?.n ?? 1e9) - (y?.n ?? 1e9))); // le match au plus petit numéro en haut
    }
    cols.unshift(prev);
  }
  // dans chaque match, le joueur venu du haut du tableau en premier
  return cols.map((col, ci) => col.map((m, mi) => {
    if (!m) return null;
    let top = m.w, bot = m.l;
    if (ci > 0) { const up = cols[ci - 1][mi * 2]; if (up && up.w === m.l) [top, bot] = [m.l, m.w]; }
    return { round: ORDER[start + ci], top: { ...who(top), won: top === m.w }, bot: { ...who(bot), won: bot === m.w }, score: conv(m.score) };
  }));
}

// Tableau à élimination d'une édition : base Sackmann si elle a l'édition, sinon scores saisis dans Notion
export function editionBracket(e, { from = "QF" } = {}) {
  const tid = tidOfEdition.get(e.id);
  const ms = tid ? byTourney.get(tid) || [] : [];
  if (ms.some((m) => m.round === "F")) {
    const avail = ORDER.filter((r) => ms.some((m) => m.round === r));
    let start = ORDER.indexOf(from);
    while (start < 3 && !avail.includes(ORDER[start])) start++;
    const seeds = new Map();
    for (const m of ms) { if (m.ws) seeds.set(m.w, m.ws); if (m.ls) seeds.set(m.l, m.ls); }
    const who = (id) => (id ? { id, pid: pidOfSack.get(id) || null, name: sackName(id), seed: seeds.get(id) || null, flag: flagOfSack(id) } : null);
    const br = ms.find((m) => m.round === "BR");
    return { cols: buildBracket(ms, who, start, scoreFr), rounds: ORDER.slice(start), bronze: br ? { top: { ...who(br.w), won: true }, bot: { ...who(br.l), won: false }, score: scoreFr(br.score) } : null };
  }
  const nm = notionMatches(e);
  if (!nm || !nm.ms.some((m) => m.round === "F")) return null;
  // premier tour à afficher : celui demandé, ou plus tard si Notion n'a pas les joueurs de ce tour
  const rel = (e.r16 || []).length ? 0 : e.qf.length ? 1 : e.sf.length ? 2 : 3;
  const start = Math.max(ORDER.indexOf(from), rel);
  // il faut les scores de chaque tour affiché, sinon on garde l'affichage par colonnes
  for (let i = start; i < 3; i++) if (!nm.ms.some((m) => m.round === ORDER[i])) return null;
  return { cols: buildBracket(nm.ms, nm.who, start), rounds: ORDER.slice(start), bronze: null, src: "notion" };
}

// ---------- Bilans, séries, face-à-face d'un joueur ----------
const cache = new Map();
export function playerMatches(pid) {
  if (cache.has(pid)) return cache.get(pid);
  const id = sackIdOf.get(pid);
  const ms = id ? byPlayer.get(id) || [] : [];
  if (!ms.length) { cache.set(pid, null); return null; }
  const out = { id, w: 0, l: 0, bySurf: {}, byLevel: {}, h2h: new Map(), streak: { n: 0 }, first: ms[0].year, last: ms.at(-1).year };
  let cur = null;
  for (const m of ms) {
    if (/W\/O|walkover/i.test(m.score)) continue; // forfait avant le match : ni match joué, ni série interrompue (comme l'ATP)
    const won = m.w === id, t = TOURNEYS.get(m.tid);
    won ? out.w++ : out.l++;
    const s = (out.bySurf[SURF_FR[t.surface] || t.surface || "?"] ||= [0, 0]); s[won ? 0 : 1]++;
    const lv = (out.byLevel[t.level] ||= [0, 0]); lv[won ? 0 : 1]++;
    const opp = won ? m.l : m.w;
    const h = out.h2h.get(opp) || { w: 0, l: 0, fw: 0, fl: 0, list: [] };
    won ? h.w++ : h.l++;
    if (m.round === "F") won ? h.fw++ : h.fl++;
    h.list.push(m);
    out.h2h.set(opp, h);
    // série de victoires (matchs du circuit principal)
    if (won) { cur = cur ? { ...cur, n: cur.n + 1, to: m } : { n: 1, from: m, to: m }; if (cur.n > out.streak.n) out.streak = cur; }
    else cur = null;
  }
  cache.set(pid, out);
  return out;
}
export const tourneyOf = (m) => TOURNEYS.get(m.tid);

// ---------- Classement ----------
export function rankingOf(pid) {
  const id = sackIdOf.get(pid);
  const r = id ? RANKS.ranks[id] : null;
  if (!r) return null;
  const [best, bestDate, weeksNo1, weeksTop10] = r;
  const iso = (d) => (d ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : null);
  const curve = (RANKS.curves[id] || []).map((rank, i) => ({ date: iso(RANKS.months[i]), rank })).filter((x) => x.rank);
  return { best: best < 9999 ? best : null, bestDate: iso(bestDate), weeksNo1, weeksTop10, curve, last: iso(RANKS.last) };
}
export const rankingsLast = RANKS.last ? `${RANKS.last.slice(0, 4)}-${RANKS.last.slice(4, 6)}-${RANKS.last.slice(6, 8)}` : null;

// ---------- Séries de victoires et rivalités (joueurs ayant une fiche) ----------
export function longestStreaks(n = 15) {
  return data.players.map((p) => ({ pid: p.id, s: playerMatches(p.id)?.streak })).filter((x) => x.s?.n >= 10).sort((a, b) => b.s.n - a.s.n).slice(0, n);
}
export function rivalryPairs(min = 15) {
  const out = [];
  for (const p of data.players) {
    const pm = playerMatches(p.id);
    if (!pm) continue;
    for (const [opp, h] of pm.h2h) {
      const q = pidOfSack.get(opp);
      if (!q || p.id >= q || h.w + h.l < min) continue;
      out.push({ a: p.id, b: q, w: h.w, l: h.l, fw: h.fw, fl: h.fl, n: h.w + h.l, list: h.list });
    }
  }
  return out.sort((x, y) => y.n - x.n);
}

// ---------- Éditions et joueurs non reliés (pour la page « État des données ») ----------
export function linkIssues() {
  const pName = new Map(data.players.map((p) => [p.id, p.name]));
  const comp = new Map(data.competitions.map((c) => [c.id, c.name]));
  const eds = [];
  let later = 0;
  for (const e of data.editions) {
    if (e.year < 1968 || tidOfEdition.has(e.id)) continue;
    if (LAST_MATCH && (dnum(e.start || e.end) || e.year * 1e4 + 1231) > LAST_MATCH) { later++; continue; } // après la fin de la base
    const label = `${comp.get(e.compId) || e.name} ${e.year}`;
    let why;
    if (!e.v?.length) why = "Vainqueur non renseigné";
    else if (e.v.length > 1) why = "Plusieurs vainqueurs renseignés";
    else if (!sackIdOf.get(e.v[0])) why = `Vainqueur « ${pName.get(e.v[0])} » introuvable dans la base`;
    else {
      const w = sackIdOf.get(e.v[0]);
      const same = finalsByYearWinner.get(`${e.year}|${w}`) || [];
      const f = e.f?.length === 1 ? sackIdOf.get(e.f[0]) : null;
      const near = [e.year - 1, e.year + 1].filter((y) => (finalsByYearWinner.get(`${y}|${w}`) || []).some((m) => !f || m.l === f));
      if (!same.length) why = near.length ? `Aucune finale de ${pName.get(e.v[0])} en ${e.year} dans la base, mais une en ${near.join(" ou ")} : année à vérifier` : `Aucune finale gagnée par ${pName.get(e.v[0])} en ${e.year} dans la base (tournoi hors circuit principal ?)`;
      else if (e.f?.length === 1 && !f) why = `Finaliste « ${pName.get(e.f[0])} » introuvable dans la base`;
      else if (f && !same.some((m) => m.l === f)) {
        const st = dnum(e.start || e.end);
        const near1 = st ? same.slice().sort((a, b) => Math.abs(daysBetween(a.date, st)) - Math.abs(daysBetween(b.date, st)))[0] : null;
        why = near1 && Math.abs(daysBetween(near1.date, st)) <= 21
          ? `La finale gagnée par ${pName.get(e.v[0])} à cette date l'oppose à ${sackName(near1.l)}, pas à ${pName.get(e.f[0])} : finaliste à vérifier`
          : `Aucune finale de ${pName.get(e.v[0])} contre ${pName.get(e.f[0])} en ${e.year} dans la base : vainqueur, finaliste ou année à vérifier`;
      }
      else if (e.f?.length > 1) why = "Plusieurs finalistes renseignés";
      else why = "Finale trouvée, mais à une autre date que l'édition : dates à vérifier";
    }
    eds.push({ id: e.id, slug: e.slug, label, why, year: e.year });
  }
  // joueurs : nom absent de la base, avec un nom proche s'il y en a un (même nom de famille)
  const byLast = new Map();
  for (const [id, [name]] of Object.entries(JOUEURS)) { const k = norm(name).split(" ").at(-1); if (!byLast.has(k)) byLast.set(k, []); byLast.get(k).push(name); }
  const players = data.players.filter((p) => !sackIdOf.has(p.id)).map((p) => {
    const last = norm(p.name).split(" ").at(-1);
    const first = norm(p.name).split(" ")[0];
    const c = (byLast.get(last) || []).filter((n) => norm(n).split(" ")[0][0] === first[0]).slice(0, 3);
    return { id: p.id, slug: p.slug, name: p.name, near: c };
  });
  return { editions: eds.sort((a, b) => a.why.localeCompare(b.why) || b.year - a.year), players, later };
}
