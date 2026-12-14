// Résultats des Grands Prix de F1 (donnees/f1/courses-AAAA.json, API Jolpica) intégrés aux données de la base :
// - les éditions absentes de la base sont ajoutées, celles qui existent prennent les résultats de l'API ;
// - les pilotes et constructeurs sans fiche apparaissent par leur nom, sans page ;
// - les chiffres de carrière (départs, victoires, podiums, poles, meilleurs tours, points) sont calculés course par course.
// L'API est la source principale : là où elle a un résultat, il remplace celui de la base.
const raceFiles = import.meta.glob("../../donnees/f1/courses-*.json", { eager: true, import: "default" });
const seasonFiles = import.meta.glob("../../donnees/f1-saisons.json", { eager: true, import: "default" });
export const RACE_SEASONS = Object.values(raceFiles).sort((a, b) => a.year - b.year);
// Avant 1994, la pole est déduite de la grille ; quand une voiture a été partagée, deux pilotes
// apparaissent en 1re ligne de grille. Poleman réel pour ces courses :
const POLE_FIX = { "1951|French Grand Prix": "fangio", "1953|Swiss Grand Prix": "fangio", "1955|Argentine Grand Prix": "gonzalez", "1956|Monaco Grand Prix": "fangio", "1957|British Grand Prix": "moss" };
for (const s of RACE_SEASONS) for (const r of s.races) { const f = POLE_FIX[`${s.year}|${r.name}`]; if (f && r.results.some((x) => x[0] === f)) r.pole = f; }
const CHAMPIONSHIPS = Object.values(Object.values(seasonFiles)[0]?.seasons || {});

// Nom anglais de l'API -> nom du Grand Prix dans la base
export const EN_FR = {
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

// Traductions des lieux (l'API est en anglais)
export const COUNTRY_FR = { Argentina: "Argentine", Australia: "Australie", Austria: "Autriche", Azerbaijan: "Azerbaïdjan", Bahrain: "Bahreïn", Belgium: "Belgique", Brazil: "Brésil", Canada: "Canada", China: "Chine", France: "France", Germany: "Allemagne", Hungary: "Hongrie", India: "Inde", Italy: "Italie", Japan: "Japon", Korea: "Corée du Sud", Malaysia: "Malaisie", Mexico: "Mexique", Monaco: "Monaco", Morocco: "Maroc", Netherlands: "Pays-Bas", Portugal: "Portugal", Qatar: "Qatar", Russia: "Russie", "Saudi Arabia": "Arabie saoudite", Singapore: "Singapour", "South Africa": "Afrique du Sud", Spain: "Espagne", Sweden: "Suède", Switzerland: "Suisse", Turkey: "Turquie", UAE: "Émirats arabes unis", UK: "Royaume-Uni", USA: "États-Unis" };
export const CITY_FR = { "Abu Dhabi": "Abou Dabi", Adelaide: "Adélaïde", Baku: "Bakou", Barcelona: "Barcelone", Bern: "Berne", Brussels: "Bruxelles", California: "Californie", "Eastern Cape Province": "Cap-Oriental", Florida: "Floride", Jeddah: "Djeddah", Lisbon: "Lisbonne", "Magny Cours": "Magny-Cours", "Mexico City": "Mexico", "Monte Carlo": "Monte-Carlo", Montreal: "Montréal", "New York State": "État de New York", Oporto: "Porto", Quebec: "Québec", Sochi: "Sotchi", Spa: "Spa-Francorchamps", Styria: "Styrie", Valencia: "Valence", "Yeongam County": "Yeongam" };
export const CIRCUIT_FR = {
  "Adelaide Street Circuit": "Circuit urbain d’Adélaïde", "Albert Park Grand Prix Circuit": "Circuit de l’Albert Park", "Bahrain International Circuit": "Circuit international de Bahreïn",
  "Baku City Circuit": "Circuit urbain de Bakou", "Buddh International Circuit": "Circuit international Buddh", "Charade Circuit": "Circuit de Charade", "Circuit Bremgarten": "Circuit de Bremgarten",
  "Circuit Park Zandvoort": "Circuit de Zandvoort", "Circuit of the Americas": "Circuit des Amériques", "Detroit Street Circuit": "Circuit urbain de Détroit", "Fuji Speedway": "Circuit du mont Fuji",
  "Indianapolis Motor Speedway": "Circuit d’Indianapolis", "Jeddah Corniche Circuit": "Circuit de la Corniche de Djeddah", "Korean International Circuit": "Circuit international de Corée",
  "Las Vegas Street Circuit": "Circuit urbain de Las Vegas", "Las Vegas Strip Street Circuit": "Circuit urbain du Strip de Las Vegas", "Long Beach": "Circuit urbain de Long Beach",
  "Lusail International Circuit": "Circuit international de Lusail", "Marina Bay Street Circuit": "Circuit urbain de Marina Bay", "Miami International Autodrome": "Autodrome international de Miami",
  "Monsanto Park Circuit": "Circuit de Monsanto", "Mosport International Raceway": "Circuit de Mosport", "Okayama International Circuit": "Circuit international d’Okayama", "Pescara Circuit": "Circuit de Pescara",
  "Phoenix street circuit": "Circuit urbain de Phoenix", "Prince George Circuit": "Circuit Prince George", "Riverside International Raceway": "Circuit de Riverside", "Scandinavian Raceway": "Circuit d’Anderstorp",
  "Sebring International Raceway": "Circuit de Sebring", "Sepang International Circuit": "Circuit international de Sepang", "Shanghai International Circuit": "Circuit international de Shanghai",
  "Silverstone Circuit": "Circuit de Silverstone", "Sochi Autodrom": "Autodrome de Sotchi", "Suzuka Circuit": "Circuit de Suzuka", "Valencia Street Circuit": "Circuit urbain de Valence",
  "Yas Marina Circuit": "Circuit de Yas Marina", "Watkins Glen": "Circuit de Watkins Glen",
};
const circuitFr = (ci = {}) => {
  const country = COUNTRY_FR[ci.country] || ci.country, city = CITY_FR[ci.locality] || ci.locality;
  const place = [city, country].filter((x, i, a) => x && a.indexOf(x) === i).join(", ");
  return [CIRCUIT_FR[ci.name] || ci.name, place].filter(Boolean).join(" · ") || null;
};

const norm = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const slugify = (s) => norm(s).replace(/ /g, "-");
// Adresse de la page d'un circuit et d'une saison
export const circuitSlug = (ci = {}) => slugify(CIRCUIT_FR[ci.name] || ci.name || "");
export const seasonHref = (y) => `/f1/saisons/${y}/`;
function uniq(base, used) { let s = base, i = 2; while (used.has(s)) s = `${base}-${i++}`; used.add(s); return s; }

// Correspondance d'un nom de l'API avec une fiche de la base
// Noms qui diffèrent entre la base et les résultats des Grands Prix
const D_ALIAS = { "nino farina": "Giuseppe Farina", "nelson piquet jr": "Nelson Angelo Piquet", "pedro rodriguez": "Pedro Rodríguez de la Vega" };
const T_ALIAS = { sauber: "Sauber F1 Team", brm: "British Racing Motors", bar: "British American Racing", rb: "Racing Bulls", cadillac: "Cadillac Formula 1 Team", mf1: "Midland F1 Racing", dallara: "BMS Scuderia Italia" };
// châssis-moteur (« Lotus-Climax ») : l'écurie est celle du châssis
const T_PREFIX = { cooper: "Cooper Car Company", lotus: "Team Lotus", mclaren: "McLaren Racing", matra: "Matra Sports", shadow: "Shadow Racing Cars", brm: "British Racing Motors" };

export function finder(list, loose) {
  const exact = new Map(), sorted = new Map();
  const key = (n) => n.split(" ").sort().join(" ");
  for (const e of list) {
    exact.set(norm(e.name), e);
    const k = key(norm(e.name));
    sorted.set(k, sorted.has(k) ? null : e);
  }
  const has = (a, b) => ` ${a} `.includes(` ${b} `);
  const self = (name) => {
    const n = norm((loose ? null : D_ALIAS[norm(name)]) || name);
    if (exact.has(n)) return exact.get(n);
    if (loose) {
      // noms d'usage (« BRM », « Sauber ») et châssis-moteur (« Lotus-Climax » = Lotus)
      const pre = norm(String(name).split("-")[0]);
      const al = T_ALIAS[n] || (String(name).includes("-") ? T_PREFIX[pre] : null);
      if (al && exact.has(norm(al))) return exact.get(norm(al));
      const c = list.filter((e) => { const m = norm(e.name); return has(m, n) || has(n, m); });
      return c.length === 1 ? c[0] : null;
    }
    // Mêmes mots dans un autre ordre (« Zhou Guanyu » = « Guanyu Zhou »)
    if (sorted.get(key(n))) return sorted.get(key(n));
    // Même nom de famille, et : prénom abrégé (« Alex » / « Alexander ») ou prénoms en plus ou en moins
    // (« Andrea Kimi Antonelli » = « Kimi Antonelli »). Seulement s'il n'y a qu'un candidat :
    // « Mick Schumacher » n'est pas « Michael Schumacher ».
    const w = n.split(" ");
    const c = list.filter((e) => {
      const m = norm(e.name).split(" ");
      if (m.at(-1) !== w.at(-1) || m.length < 2 || w.length < 2) return false;
      if (m.length === w.length) return m.length === 2 && (m[0].startsWith(w[0]) || w[0].startsWith(m[0]));
      const [short, long] = m.length < w.length ? [m, new Set(w)] : [w, new Set(m)];
      return short.every((x) => long.has(x));
    });
    return c.length === 1 ? c[0] : null;
  };
  return self;
}

// Statuts de fin de course d'un pilote qui n'a pas pris le départ (non qualifié, forfait…)
export const NON_START = /did not (pre-?)?qualify|did not start|withdrew|not restarted|107%|113%|non[- ]?start/i;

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
    const pre = apiId.split("-")[0]; // « lotus-climax » : châssis Lotus, moteur Climax
    const alias = kind === "d" ? D_ALIAS[norm(name)] : T_ALIAS[apiId] || (apiId.includes("-") ? T_PREFIX[pre] : null);
    const found = kind === "d" ? findD(alias || name) : findT(alias || name) || (apiId.includes("-") ? findT(name.split("-")[0]) : null);
    if (found) { found.ref = true; return (map[apiId] = found.id); } // la fiche a des résultats : elle a sa page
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
  const put = (comp, year, date, round, pos, awards, circuit = null, links = {}) => {
    const k = `${comp.id}|${year}`;
    const base = edIndex.get(k)?.shift();
    if (base) {
      const i = editions.indexOf(base);
      const filled = { ...base, pos: { ...base.pos }, awards: base.awards.map((a) => ({ ...a })) };
      // L'API est la source principale : ses résultats remplacent ceux de la base (ce qu'elle n'a pas est gardé)
      for (const [kk, ids] of Object.entries(pos)) if (ids.length) filled.pos[kk] = ids;
      for (const a of awards) { const ex = filled.awards.find((x) => x.label === a.label); if (!ex) filled.awards.push(a); else if (a.ids.length) ex.ids = a.ids; }
      if (date) filled.start = date;
      if (circuit) filled.circuit = circuit;
      Object.assign(filled, links);
      editions[i] = filled;
      return;
    }
    editions.push({ id: `api-e-${comp.slug}-${year}-${round}`, compId: comp.id, year, season: String(year), start: date || null, end: null, name: comp.name, host: null, circuit, pos, awards, slug: uniq(`${comp.slug}-${year}`, usedE), api: true, ...links });
  };

  // 1. Grands Prix
  const career = new Map(); // id de fiche -> chiffres
  // Points recalculés au barème actuel (25-18-15-12-10-8-6-4-2-1, sans point bonus) pour comparer les époques
  const SCALE = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
  const C = (id) => { if (!career.has(id)) career.set(id, { starts: 0, wins: 0, podiums: 0, poles: 0, fastest: 0, points: 0, realPoints: 0, first: null, last: null, races: new Set() }); return career.get(id); };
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
      put(comp, season.year, race.date, race.round, pos, awards, circuitFr(race.circuit), { raceKey: `${season.year}-${race.round}`, circuitHref: race.circuit?.name ? `/f1/circuits/${circuitSlug(race.circuit)}/` : null, seasonHref: seasonHref(season.year) });
      // chiffres de carrière
      for (const r of race.results) {
        const did = entOf("d", r[0], dn(r[0])), tid = entOf("t", r[1], tn(r[1]));
        for (const id of [did, tid]) {
          const x = C(id);
          if (!x.races.has(`${season.year}-${race.round}`) && !NON_START.test(r[6] || "")) { x.races.add(`${season.year}-${race.round}`); x.starts++; }
          x.first = x.first == null ? season.year : Math.min(x.first, season.year);
          x.last = x.last == null ? season.year : Math.max(x.last, season.year);
          if (r[2] === 1) x.wins++;
          if (r[2] && r[2] <= 3) x.podiums++;
          if (r[5]) x.fastest++;
          x.points += r[2] && r[2] <= 10 ? SCALE[r[2] - 1] : 0;
          x.realPoints += r[4];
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
    put(wc, y.year, null, 0, pos, [], null, { seasonHref: seasonHref(y.year) });
  }
  for (const x of career.values()) delete x.races;
  // Éditions de la plus récente à la plus ancienne (comme celles de la base)
  editions.sort((a, b) => (b.year || 0) - (a.year || 0) || String(b.start || "").localeCompare(String(a.start || "")));
  return { ...d, comps, editions, extra, f1: { career, driverEnt, teamEnt, unmapped: [...unmapped], added: editions.filter((e) => e.api).length } };
}
