// Résultats des Grands Prix de F1 (donnees/f1/courses-AAAA.json, API Jolpica) intégrés aux données de la base :
// - les éditions absentes de la base sont ajoutées, celles qui existent sont complétées là où elles sont vides ;
// - les pilotes et constructeurs sans fiche apparaissent par leur nom, sans page ;
// - les chiffres de carrière (départs, victoires, podiums, poles, meilleurs tours, points) sont calculés course par course.
// La base reste prioritaire : rien de ce qui y est saisi n'est remplacé.
const raceFiles = import.meta.glob("../../donnees/f1/courses-*.json", { eager: true, import: "default" });
const seasonFiles = import.meta.glob("../../donnees/f1-saisons.json", { eager: true, import: "default" });
export const RACE_SEASONS = Object.values(raceFiles).sort((a, b) => a.year - b.year);
const CHAMPIONSHIPS = Object.values(Object.values(seasonFiles)[0]?.seasons || {});

// Nom anglais de l'API -> nom du Grand Prix dans la base
const EN_FR = {
  "70th Anniversary Grand Prix": "GP du 70ème anniversaire", "Abu Dhabi Grand Prix": "GP d’Abou Dabi", "Argentine Grand Prix": "GP d’Argentine",
  "Australian Grand Prix": "GP d’Australie", "Austrian Grand Prix": "GP d’Autriche", "Azerbaijan Grand Prix": "GP d’Azerbeidjan",
  "Bahrain Grand Prix": "GP du Bahreïn", "Bahrain Grand Prix in Malaysia": "GP du Bahreïn", "Belgian Grand Prix": "GP de Belgique", "Brazilian Grand Prix": "GP du Brésil", "São Paulo Grand Prix": "GP du Brésil",
  "British Grand Prix": "GP de Grande-Bretagne", "Caesars Palace Grand Prix": "GP de Caesars Palace", "Canadian Grand Prix": "GP du Canada",
  "Chinese Grand Prix": "GP de Chine", "Dallas Grand Prix": "GP de Dallas", "Detroit Grand Prix": "GP de Détroit", "Dutch Grand Prix": "GP des Pays-Bas",
  "Eifel Grand Prix": "Grand Prix de l’Eifel", "Emilia Romagna Grand Prix": "GP d’Émilie-Romagne", "European Grand Prix": "GP d’Europe",
  "French Grand Prix": "GP de France", "German Grand Prix": "GP d’Allemagne", "Hungarian Grand Prix": "GP de Hongrie", "Indian Grand Prix": "GP d’Inde",
  "Indianapolis 500": "500 miles d’Indianapolis", "Italian Grand Prix": "GP d’Italie", "Japanese Grand Prix": "GP du Japon", "Korean Grand Prix": "GP de Corée du Sud",
  "Las Vegas Grand Prix": "GP de Las Vegas", "Luxembourg Grand Prix": "GP du Luxembourg", "Malaysian Grand Prix": "GP de Malaisie",
  "Mexican Grand Prix": "GP du Mexique", "Mexico City Grand Prix": "GP du Mexique", "Miami Grand Prix": "GP de Miami", "Monaco Grand Prix": "GP de Monaco",
  "Moroccan Grand Prix": "GP du Maroc", "Pacific Grand Prix": "GP du Pacifique", "Pescara Grand Prix": "GP de Pescara", "Portuguese Grand Prix": "GP du Portugal",
  "Qatar Grand Prix": "GP du Qatar", "Russian Grand Prix": "GP de Russie", "Sakhir Grand Prix": "GP de Sakhir", "San Marino Grand Prix": "GP de Saint-Marin",
  "Saudi Arabian Grand Prix": "GP d’Arabie Saoudite", "Singapore Grand Prix": "GP de Singapour", "South African Grand Prix": "GP d’Afrique du Sud",
  "Spanish Grand Prix": "GP d’Espagne", "Barcelona-Catalunya Grand Prix": "GP Barcelone-Catalogne", "Barcelona Grand Prix": "GP Barcelone-Catalogne",
  "Styrian Grand Prix": "GP de Styrie", "Swedish Grand Prix": "GP de Suède", "Swiss Grand Prix": "GP de Suisse", "Turkish Grand Prix": "GP de Turquie",
  "Tuscan Grand Prix": "GP de Toscane", "United States Grand Prix": "GP des Etats-Unis", "United States Grand Prix West": "GP des Etats-Unis Ouest",
};

const norm = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const slugify = (s) => norm(s).replace(/ /g, "-");
function uniq(base, used) { let s = base, i = 2; while (used.has(s)) s = `${base}-${i++}`; used.add(s); return s; }

// Correspondance d'un nom de l'API avec une fiche de la base
function finder(list, loose) {
  const exact = new Map(), initial = new Map();
  for (const e of list) {
    exact.set(norm(e.name), e);
    const w = norm(e.name).split(" "), k = `${w.at(-1)} ${w[0]?.[0] || ""}`;
    initial.set(k, initial.has(k) ? null : e);
  }
  return (name) => {
    const n = norm(name);
    if (exact.has(n)) return exact.get(n);
    if (loose) {
      const has = (a, b) => ` ${a} `.includes(` ${b} `);
      const c = list.filter((e) => { const m = norm(e.name); return has(m, n) || has(n, m); });
      return c.length === 1 ? c[0] : null;
    }
    const w = n.split(" ");
    return initial.get(`${w.at(-1)} ${w[0]?.[0] || ""}`) || null;
  };
}

export function augmentF1(d) {
  if (!RACE_SEASONS.length && !CHAMPIONSHIPS.length) return d;
  const comps = d.comps.slice(), editions = d.editions.slice();
  const main = d.groups.main || [], second = d.groups.second || [];
  const usedC = new Set(comps.map((c) => c.slug)), usedE = new Set(editions.map((e) => e.slug));
  const findD = finder(main, false), findT = finder(second, true);
  const extra = []; // pilotes et constructeurs sans fiche
  const driverEnt = {}, teamEnt = {}, unmapped = new Set();
  const entOf = (kind, apiId, name) => {
    const map = kind === "d" ? driverEnt : teamEnt;
    if (map[apiId]) return map[apiId];
    const found = kind === "d" ? findD(name) : findT(name);
    if (found) return (map[apiId] = found.id);
    const id = `api-${kind}-${apiId}`;
    extra.push({ id, slug: id, name, group: kind === "d" ? "main" : "second", ref: false, photo: null, nat: [], teams: [] });
    return (map[apiId] = id);
  };
  const compByName = new Map(comps.map((c) => [norm(c.name), c]));
  const compFor = (frName, category = "Grand Prix") => {
    const k = norm(frName);
    if (compByName.has(k)) return compByName.get(k);
    const c = { id: `api-c-${slugify(frName)}`, slug: uniq(slugify(frName), usedC), name: frName, category, logo: null, zone: [], place: "", active: false, api: true };
    comps.push(c); compByName.set(k, c);
    return c;
  };
  const edIndex = new Map(); // compId|année -> éditions de la base pas encore reliées
  for (const e of editions) { const k = `${e.compId}|${e.year}`; if (!edIndex.has(k)) edIndex.set(k, []); edIndex.get(k).push(e); }
  // Complète une édition de la base (positions vides seulement) ou en crée une
  const put = (comp, year, date, round, pos, awards, circuit = null) => {
    const k = `${comp.id}|${year}`;
    const base = edIndex.get(k)?.shift();
    if (base) {
      const i = editions.indexOf(base);
      const filled = { ...base, pos: { ...base.pos }, awards: base.awards.map((a) => ({ ...a })) };
      for (const [kk, ids] of Object.entries(pos)) if (!filled.pos[kk]?.length && ids.length) filled.pos[kk] = ids;
      for (const a of awards) { const ex = filled.awards.find((x) => x.label === a.label); if (!ex) filled.awards.push(a); else if (!ex.ids.length) ex.ids = a.ids; }
      if (!filled.start && date) filled.start = date;
      if (circuit && !filled.circuit) filled.circuit = circuit;
      editions[i] = filled;
      return;
    }
    editions.push({ id: `api-e-${comp.slug}-${year}-${round}`, compId: comp.id, year, season: String(year), start: date || null, end: null, name: comp.name, host: null, circuit, pos, awards, slug: uniq(`${comp.slug}-${year}`, usedE), api: true });
  };

  // 1. Grands Prix
  const career = new Map(); // id de fiche -> chiffres
  const C = (id) => { if (!career.has(id)) career.set(id, { starts: 0, wins: 0, podiums: 0, poles: 0, fastest: 0, points: 0, first: null, last: null, races: new Set() }); return career.get(id); };
  for (const season of RACE_SEASONS) {
    const dn = (id) => { const x = season.drivers[id]; return x ? `${x[0]} ${x[1]}` : id; };
    const tn = (id) => season.constructors[id]?.[0] || id;
    for (const race of season.races) {
      const fr = EN_FR[race.name] || race.name;
      if (!EN_FR[race.name]) unmapped.add(race.name);
      const comp = compFor(fr);
      const byPos = (p) => race.results.find((r) => r[2] === p);
      const pos = {};
      ["P1", "P2", "P3", "P4", "P5"].forEach((k, i) => { const r = byPos(i + 1); pos[k] = r ? [entOf("d", r[0], dn(r[0]))] : []; });
      ["C1", "C2", "C3"].forEach((k, i) => { const r = byPos(i + 1); pos[k] = r ? [entOf("t", r[1], tn(r[1]))] : []; });
      const awards = race.pole ? [{ label: "Pole position", group: "main", ids: [entOf("d", race.pole, dn(race.pole))] }] : [];
      const ci = race.circuit || {};
      put(comp, season.year, race.date, race.round, pos, awards, [ci.name, [ci.locality, ci.country].filter(Boolean).join(", ")].filter(Boolean).join(" · ") || null);
      // chiffres de carrière
      for (const r of race.results) {
        const did = entOf("d", r[0], dn(r[0])), tid = entOf("t", r[1], tn(r[1]));
        for (const id of [did, tid]) {
          const x = C(id);
          if (!x.races.has(`${season.year}-${race.round}`)) { x.races.add(`${season.year}-${race.round}`); x.starts++; }
          x.first = x.first == null ? season.year : Math.min(x.first, season.year);
          x.last = x.last == null ? season.year : Math.max(x.last, season.year);
          if (r[2] === 1) x.wins++;
          if (r[2] && r[2] <= 3) x.podiums++;
          if (r[5]) x.fastest++;
          x.points += r[4];
        }
        if (race.pole === r[0]) { C(did).poles++; C(tid).poles++; }
      }
    }
  }
  // 2. Championnat du monde, saison par saison (saisons terminées)
  const wc = comps.find((c) => norm(c.name) === norm("Championnat du monde"));
  if (wc) for (const y of CHAMPIONSHIPS.filter((s) => s.final)) {
    const pos = {};
    ["P1", "P2", "P3", "P4", "P5"].forEach((k, i) => { const r = y.drivers[i]; pos[k] = r ? [entOf("d", `n-${norm(r.name)}`, r.name)] : []; });
    ["C1", "C2", "C3"].forEach((k, i) => { const r = y.constructors[i]; pos[k] = r ? [entOf("t", `n-${norm(r.name)}`, r.name)] : []; });
    put(wc, y.year, null, 0, pos, []);
  }
  for (const x of career.values()) delete x.races;
  // Éditions de la plus récente à la plus ancienne (comme celles de la base)
  editions.sort((a, b) => (b.year || 0) - (a.year || 0) || String(b.start || "").localeCompare(String(a.start || "")));
  return { ...d, comps, editions, extra, f1: { career, unmapped: [...unmapped], added: editions.filter((e) => e.api).length } };
}
