// Profils des coureurs (cyclisme) depuis Wikidata (libre de droits, CC0) :
// date de naissance, nationalité, taille, poids, équipes successives.
// Lancé pendant la construction, après la lecture de Notion. Ne fait JAMAIS échouer la mise à jour :
// en cas de problème, les fiches restent sans profil et l'erreur s'affiche sur /etat/.
import fs from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const IN = path.join(ROOT, "src/data/cyclisme.json");
const OUT = path.join(ROOT, "src/data/wikidata-cyclisme.json");
const URL_ = "https://query.wikidata.org/sparql";
const UA = "portail-des-sports/1.0 (site perso non commercial ; github.com/tmrnr25/portail-des-sports)";
const BATCH = 80;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = { generatedAt: new Date().toISOString(), ok: false, errors: [], requests: 0, byId: {} };

async function sparql(q) {
  for (let attempt = 1; ; attempt++) {
    out.requests++;
    const res = await fetch(URL_, { method: "POST", headers: { "User-Agent": UA, Accept: "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded" }, body: "query=" + encodeURIComponent(q) });
    if ((res.status === 429 || res.status >= 500) && attempt < 3) { await sleep(5000 * attempt); continue; }
    if (!res.ok) throw new Error(`Wikidata HTTP ${res.status} : ${(await res.text()).slice(0, 160)}`);
    await sleep(1000);
    return (await res.json()).results.bindings;
  }
}
const lit = (s) => JSON.stringify(s); // chaîne SPARQL échappée
const qid = (uri) => uri.split("/").pop();
const norm = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]+/g, " ").trim();

try {
  const d = JSON.parse(await fs.readFile(IN, "utf8"));
  const riders = (d.groups?.main || []).filter((r) => r.name);
  if (!riders.length) throw new Error("Aucun coureur à chercher.");

  // 1. Retrouver chaque coureur : même nom (français ou anglais), métier « coureur cycliste »
  const byName = new Map(riders.map((r) => [r.name, r]));
  const found = new Map(); // id de fiche -> QID
  for (let i = 0; i < riders.length; i += BATCH) {
    const names = riders.slice(i, i + BATCH).map((r) => r.name);
    const values = names.flatMap((n) => [`${lit(n)}@fr`, `${lit(n)}@en`]).join(" ");
    const rows = await sparql(`SELECT DISTINCT ?name ?item WHERE {
      VALUES ?name { ${values} }
      ?item rdfs:label|skos:altLabel ?name .
      ?item wdt:P31 wd:Q5 ; wdt:P106 ?job .
      VALUES ?job { wd:Q2309784 wd:Q15117395 wd:Q19799599 }
    }`);
    const cand = new Map();
    for (const b of rows) { const n = b.name.value; if (!cand.has(n)) cand.set(n, new Set()); cand.get(n).add(qid(b.item.value)); }
    for (const [n, set] of cand) if (set.size === 1) found.set(byName.get(n).id, [...set][0]); // homonymes : on s'abstient
  }

  // 2. Profils : naissance, nationalité, taille, poids
  const ids = [...found.values()];
  const info = new Map();
  const get = (q) => { if (!info.has(q)) info.set(q, { teams: [] }); return info.get(q); };
  for (let i = 0; i < ids.length; i += BATCH) {
    const vals = ids.slice(i, i + BATCH).map((q) => `wd:${q}`).join(" ");
    const rows = await sparql(`SELECT ?item ?birth ?countryLabel ?h ?hu ?w ?wu WHERE {
      VALUES ?item { ${vals} }
      OPTIONAL { ?item wdt:P569 ?birth }
      OPTIONAL { ?item wdt:P27 ?country }
      OPTIONAL { ?item p:P2048/psv:P2048 [ wikibase:quantityAmount ?h ; wikibase:quantityUnit ?hu ] }
      OPTIONAL { ?item p:P2067/psv:P2067 [ wikibase:quantityAmount ?w ; wikibase:quantityUnit ?wu ] }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "fr,en". }
    }`);
    for (const b of rows) {
      const x = get(qid(b.item.value));
      if (b.birth && !x.birth) x.birth = b.birth.value.slice(0, 10);
      if (b.countryLabel) { x.countries ||= []; if (!x.countries.includes(b.countryLabel.value)) x.countries.push(b.countryLabel.value); }
      if (b.h && !x.height) { const v = +b.h.value, u = qid(b.hu.value); x.height = u === "Q174728" ? v / 100 : u === "Q11573" ? v : null; } // cm ou m
      if (b.w && !x.weight) { const v = +b.w.value, u = qid(b.wu.value); x.weight = u === "Q11570" ? v : null; } // kg
    }
  }
  // 3. Équipes successives, avec leurs années
  for (let i = 0; i < ids.length; i += BATCH) {
    const vals = ids.slice(i, i + BATCH).map((q) => `wd:${q}`).join(" ");
    const rows = await sparql(`SELECT ?item ?team ?teamLabel ?start ?end WHERE {
      VALUES ?item { ${vals} }
      ?item p:P54 ?st . ?st ps:P54 ?team .
      OPTIONAL { ?st pq:P580 ?start } OPTIONAL { ?st pq:P582 ?end }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "fr,en". }
    }`);
    for (const b of rows) {
      const name = b.teamLabel?.value;
      if (!name || /^Q\d+$/.test(name)) continue;
      get(qid(b.item.value)).teams.push({ name, q: qid(b.team.value), start: b.start ? +b.start.value.slice(0, 4) : null, end: b.end ? +b.end.value.slice(0, 4) : null });
    }
  }
  // 4. Noms successifs des équipes (nom officiel avec ses années) et années d'existence
  const teamIds = [...new Set([...info.values()].flatMap((x) => x.teams.map((t) => t.q)))];
  out.teams = {};
  try { for (let i = 0; i < teamIds.length; i += BATCH) {
    const vals = teamIds.slice(i, i + BATCH).map((q) => `wd:${q}`).join(" ");
    const rows = await sparql(`SELECT ?team ?teamLabel ?name ?start ?end ?inception ?dissolved WHERE {
      VALUES ?team { ${vals} }
      OPTIONAL { ?team p:P1448 ?ns . ?ns ps:P1448 ?name . OPTIONAL { ?ns pq:P580 ?start } OPTIONAL { ?ns pq:P582 ?end } }
      OPTIONAL { ?team wdt:P571 ?inception } OPTIONAL { ?team wdt:P576 ?dissolved }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "fr,en". }
    }`);
    for (const b of rows) {
      const q = qid(b.team.value);
      const t = (out.teams[q] ||= { label: b.teamLabel?.value || null, names: [], from: null, to: null });
      if (b.inception && !t.from) t.from = +b.inception.value.slice(0, 4) || null;
      if (b.dissolved && !t.to) t.to = +b.dissolved.value.slice(0, 4) || null;
      if (b.name && b.start) {
        const n = { name: b.name.value, start: +b.start.value.slice(0, 4), end: b.end ? +b.end.value.slice(0, 4) : null };
        if (!t.names.some((z) => z.name === n.name && z.start === n.start)) t.names.push(n);
      }
    }
  }
  } catch (e) { out.errors.push(`Noms des équipes : ${e.message}`); } // sans ces noms, les profils restent utilisables
  for (const t of Object.values(out.teams)) t.names.sort((a, b) => a.start - b.start);

  for (const [id, q] of found) {
    const x = info.get(q) || { teams: [] };
    // équipes : sans doublon, de la plus ancienne à la plus récente
    const seen = new Set();
    x.teams = x.teams.filter((t) => { const k = `${norm(t.name)}|${t.start}|${t.end}`; return seen.has(k) ? false : seen.add(k); })
      .sort((a, b) => (a.start ?? 9999) - (b.start ?? 9999) || (a.end ?? 9999) - (b.end ?? 9999));
    out.byId[id] = { qid: q, ...x };
  }
  out.matched = found.size;
  out.total = riders.length;
  out.ok = true;
} catch (e) {
  out.errors.push(e.message);
}
await fs.writeFile(OUT, JSON.stringify(out));
console.log(`Wikidata (cyclisme) : ${out.ok ? `${out.matched}/${out.total} coureurs retrouvés, ${out.requests} requêtes` : "non lu"}${out.errors.length ? " — " + out.errors.join(" | ") : ""}`);
