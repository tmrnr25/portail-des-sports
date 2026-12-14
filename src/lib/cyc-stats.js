// Cyclisme : saisons, pays, records d'âge, comparateur et équipes (équipes successives tirées de Wikidata).
import { getSport } from "./sport.js";
import { wikidataCycling as W, teamNameAt } from "./wikidata.js";

const norm = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export const slugify = (s) => norm(s).replace(/ /g, "-");
export const CAT_ORDER = ["Grand Tour", "Monument", "Championnat", "Tour", "Classique"];
const CAT_PL = { "Grand Tour": "Grands Tours", Monument: "Monuments", Championnat: "Championnats", Tour: "Tours", Classique: "Classiques" };
export const catPl = (c) => CAT_PL[c] || c || "Autres courses";
const D = (s) => new Date(s + "T12:00:00Z");
function ageAt(dob, date) {
  if (!dob || !date) return null;
  const b = D(dob), d = D(date);
  let y = d.getUTCFullYear() - b.getUTCFullYear();
  const anniv = (yy) => new Date(Date.UTC(yy, b.getUTCMonth(), b.getUTCDate(), 12));
  if (anniv(b.getUTCFullYear() + y) > d) y--;
  return { y, days: Math.round((d - anniv(b.getUTCFullYear() + y)) / 864e5), total: (d - b) / 864e5 };
}
export const ageText = (a) => (a ? `${a.y} ans et ${a.days} j` : "");

let cache;
export function cycStats() {
  if (cache) return cache;
  const s = getSport("cyclisme");
  const comp = new Map(s.comps.map((c) => [c.id, c]));
  const catOf = (e) => comp.get(e.compId)?.category || "";
  const who = (id) => { const e = s.ent.get(id); return e ? { id, name: e.name, href: s.hasPage(e) ? s.url.entity(e) : null, nat: e.nat || null } : null; };
  const wd = (id) => W?.byId?.[id] || null;
  const natOf = (id) => { const e = s.ent.get(id); return e?.nat?.name || wd(id)?.countries?.[0] || null; };
  const emojiOf = (name) => s.groups.main.find((x) => x.nat?.name === name)?.nat?.emoji || "";
  const eds = s.editions.slice().sort((a, b) => (a.end || a.start || `${a.year}`).localeCompare(b.end || b.start || `${b.year}`));
  const edRef = (e) => ({ label: `${comp.get(e.compId)?.name || e.name} ${e.year}`, short: comp.get(e.compId)?.name || e.name, href: s.url.edition(e), date: e.end || e.start || null, year: e.year, cat: catOf(e) });

  // Résultats par coureur
  const R = new Map(); // id -> { wins: [], p2, p3, awards, cats: {} }
  const r = (id) => { if (!R.has(id)) R.set(id, { wins: [], p2: 0, p3: 0, awards: 0, cats: {}, years: new Set() }); return R.get(id); };
  for (const e of eds) {
    for (const id of e.pos.P1 || []) { const x = r(id); x.wins.push(e); x.cats[catOf(e)] = (x.cats[catOf(e)] || 0) + 1; x.years.add(e.year); }
    for (const id of e.pos.P2 || []) { r(id).p2++; r(id).years.add(e.year); }
    for (const id of e.pos.P3 || []) { r(id).p3++; r(id).years.add(e.year); }
    for (const a of e.awards || []) for (const id of a.ids || []) r(id).awards++;
  }

  // 1. Saisons
  const byYear = new Map();
  for (const e of eds) { if (!byYear.has(e.year)) byYear.set(e.year, []); byYear.get(e.year).push(e); }
  const seasons = [...byYear].map(([year, list]) => {
    const wins = new Map();
    for (const e of list) for (const id of e.pos.P1 || []) { const x = wins.get(id) || { id, n: 0, big: 0 }; x.n++; if (["Grand Tour", "Monument"].includes(catOf(e))) x.big++; wins.set(id, x); }
    const top = [...wins.values()].map((x) => ({ ...x, who: who(x.id) })).filter((x) => x.who).sort((a, b) => b.big - a.big || b.n - a.n);
    const races = list.map((e) => ({ ...edRef(e), winner: (e.pos.P1 || []).map(who).filter(Boolean), p2: (e.pos.P2 || []).map(who).filter(Boolean), p3: (e.pos.P3 || []).map(who).filter(Boolean) }));
    return { year, races, top, href: `/cyclisme/saisons/${year}/` };
  }).sort((a, b) => b.year - a.year);

  // 2. Pays
  const C = new Map();
  for (const x of s.groups.main) {
    const n = natOf(x.id);
    if (!n) continue;
    if (!C.has(n)) C.set(n, { name: n, slug: slugify(n), emoji: x.nat?.name === n ? x.nat.emoji : emojiOf(n), riders: [], wins: 0, cats: {} });
    const c = C.get(n), res = R.get(x.id);
    const st = { who: who(x.id), wins: res?.wins.length || 0, podiums: (res?.wins.length || 0) + (res?.p2 || 0) + (res?.p3 || 0), cats: res?.cats || {}, years: res?.years.size ? [Math.min(...res.years), Math.max(...res.years)] : null };
    c.riders.push(st); c.wins += st.wins;
    for (const [k, v] of Object.entries(st.cats)) c.cats[k] = (c.cats[k] || 0) + v;
  }
  const countries = [...C.values()].map((c) => ({ ...c, riders: c.riders.sort((a, b) => b.wins - a.wins || b.podiums - a.podiums || a.who.name.localeCompare(b.who.name, "fr")), winners: c.riders.filter((x) => x.wins).length,
    big: (c.cats["Grand Tour"] || 0) + (c.cats.Monument || 0) }))
    .sort((a, b) => (b.cats["Grand Tour"] || 0) - (a.cats["Grand Tour"] || 0) || (b.cats.Monument || 0) - (a.cats.Monument || 0) || b.wins - a.wins || a.name.localeCompare(b.name, "fr"));
  for (const c of countries) c.top = c.riders.filter((x) => x.wins).slice(0, 10);
  // vainqueurs par pays et par course (Grands Tours, Monuments)
  for (const c of countries) {
    const m = new Map();
    for (const x of c.riders) for (const e of R.get(x.who.id)?.wins || []) {
      if (!["Grand Tour", "Monument", "Championnat"].includes(catOf(e))) continue;
      const k = e.compId; if (!m.has(k)) m.set(k, { name: comp.get(k)?.name, href: s.url.comp(comp.get(k)), cat: catOf(e), list: [] });
      m.get(k).list.push({ who: x.who, year: e.year, href: s.url.edition(e) });
    }
    c.byRace = [...m.values()].sort((a, b) => CAT_ORDER.indexOf(a.cat) - CAT_ORDER.indexOf(b.cat) || b.list.length - a.list.length);
  }
  const countryUrl = (c) => `/cyclisme/pays/${c.slug}/`;

  // 3. Records d'âge (Grands Tours et Monuments ; âge le dernier jour de la course)
  const ageBoards = {};
  for (const cat of ["Grand Tour", "Monument"]) {
    const rows = [];
    for (const e of eds) if (catOf(e) === cat) for (const id of e.pos.P1 || []) {
      const a = ageAt(wd(id)?.birth, e.end || e.start);
      if (a && who(id)) rows.push({ who: who(id), age: a, race: edRef(e) });
    }
    // une ligne par coureur : sa plus jeune et sa plus vieille victoire
    const young = new Map(), old = new Map();
    for (const x of rows) { const k = x.who.id; if (!young.has(k) || x.age.total < young.get(k).age.total) young.set(k, x); if (!old.has(k) || x.age.total > old.get(k).age.total) old.set(k, x); }
    ageBoards[cat] = { young: [...young.values()].sort((a, b) => a.age.total - b.age.total).slice(0, 10), old: [...old.values()].sort((a, b) => b.age.total - a.age.total).slice(0, 10), n: rows.length,
      total: eds.filter((e) => catOf(e) === cat && (e.pos.P1 || []).length).length };
  }

  // 4. Comparateur
  const riders = s.groups.main.map((x) => s.ent.get(x.id)).filter((e) => s.hasPage(e) && R.get(e.id)?.years.size);
  const idx = new Map(riders.map((e, i) => [e.id, i]));
  const h2h = riders.map(() => ({}));
  for (const e of eds) {
    const pod = [["P1", 1], ["P2", 2], ["P3", 3], ["T5", 4], ["T10", 6]].flatMap(([k, v]) => (e.pos[k] || []).map((id) => [idx.get(id), v])).filter(([i]) => i != null);
    for (let a = 0; a < pod.length; a++) for (let b = a + 1; b < pod.length; b++) {
      const [i, pi] = pod[a], [j, pj] = pod[b];
      if (i === j || pi === pj || (pi > 3 && pj > 3)) continue; // au moins un des deux sur le podium, places différentes
      const hi = (h2h[i][j] ||= [0, 0]), hj = (h2h[j][i] ||= [0, 0]);
      if (pi < pj) { hi[0]++; hj[1]++; } else { hi[1]++; hj[0]++; }
    }
  }
  const compare = {
    cats: CAT_ORDER.map(catPl),
    players: riders.map((e, i) => {
      const x = R.get(e.id), w = wd(e.id);
      const n = natOf(e.id);
      return { n: e.name, u: s.url.entity(e), s: e.slug, nat: n ? `${C.get(n)?.emoji || ""} ${n}`.trim() : "", y: [Math.min(...x.years), Math.max(...x.years)],
        m: { wins: x.wins.length, podiums: x.wins.length + x.p2 + x.p3, p2: x.p2, p3: x.p3, awards: x.awards, cats: CAT_ORDER.map((c) => x.cats[c] || 0), height: w?.height || null, weight: w?.weight || null }, h2h: h2h[i] };
    }),
  };

  // 5. Équipes (Wikidata) : coureurs passés par l'équipe, et leurs victoires pendant ces années-là
  // une page par équipe (même équipe sous ses noms successifs) ; chaque passage garde le nom de l'époque
  const T = new Map();
  for (const x of s.groups.main) for (const t of wd(x.id)?.teams || []) {
    if (!t.name) continue;
    const k = t.q || slugify(t.name);
    if (!k) continue;
    const info = t.q ? W?.teams?.[t.q] : null;
    if (!T.has(k)) T.set(k, { key: k, slug: slugify(info?.label || t.name), name: info?.label || t.name, names: info?.names || [], from: info?.from || null, to: info?.to || null, riders: [] });
    const res = R.get(x.id);
    const end = t.end || new Date().getUTCFullYear();
    const wins = (res?.wins || []).filter((e) => t.start && e.year >= t.start && e.year <= end);
    T.get(k).riders.push({ who: who(x.id), start: t.start, end: t.end, era: teamNameAt(t.q, t.start, t.name), wins: wins.map(edRef) });
  }
  // deux équipes différentes au même nom : adresses distinctes
  const usedSlug = new Map();
  for (const t of T.values()) { const n = (usedSlug.get(t.slug) || 0) + 1; usedSlug.set(t.slug, n); if (n > 1) t.slug = `${t.slug}-${n}`; }
  const teams = [...T.values()].filter((t) => t.riders.length >= 3).map((t) => {
    const now = new Date().getUTCFullYear(); const ys = t.riders.flatMap((r) => [r.start, r.end].filter(Boolean)).map((y) => Math.min(y, now));
    const wins = t.riders.flatMap((r) => r.wins.map((w) => ({ ...w, who: r.who, era: teamNameAt(t.key, w.year, r.era) }))).sort((a, b) => String(b.date || b.year).localeCompare(String(a.date || a.year)));
    const cats = {};
    for (const w of wins) cats[w.cat] = (cats[w.cat] || 0) + 1;
    return { ...t, href: `/cyclisme/equipes/${t.slug}/`, riders: t.riders.sort((a, b) => b.wins.length - a.wins.length || (b.start || 0) - (a.start || 0)), wins, cats, first: ys.length ? Math.min(...ys) : null, last: ys.length ? Math.max(...ys) : null };
  }).sort((a, b) => b.wins.length - a.wins.length || b.riders.length - a.riders.length);
  const teamOf = new Map(teams.map((t) => [t.key, t]));
  const teamHref = (q, name) => (teamOf.get(q) || teamOf.get(slugify(name)))?.href || null;

  cache = { seasons, countries, countryUrl, countryOfRider: (x) => countries.find((c) => c.name === natOf(x.id)) || null, ageBoards, compare, teams, teamHref, catOf };
  return cache;
}
