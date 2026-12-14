// Données transverses : recherche globale, comparateur, « Ce jour-là », derniers résultats et records récents.
import * as T from "./tennis.js";
import { SPORTS, getSport } from "./sport.js";
import { f1Stats, RACES } from "./f1-stats.js";
import { f1Data } from "./f1.js";
import { playerMatches } from "./tennis-sack.js";

const TENNIS = { key: "tennis", label: "Tennis", color: "#24476b" };
const sportsAll = () => SPORTS.map((cfg) => ({ cfg, s: getSport(cfg.key) }));
const emo = (nat) => (nat?.emoji ? nat.emoji + " " : "");

// ---------- 1. Recherche ----------
// [nom, type, sport, adresse, détail]
export function searchIndex() {
  const out = [];
  for (const p of T.players) out.push([p.name, "Joueur", "Tennis", T.url.player(p), emo(p.nat).trim()]);
  for (const c of T.competitions) out.push([c.name, "Tournoi", "Tennis", T.url.comp(c), c.category ? T.catLabel(c.category) : ""]);
  for (const c of T.countries || []) out.push([c.name, "Pays", "Tennis", T.url.country(c), c.emoji || ""]);
  for (const { cfg, s } of sportsAll()) {
    const sp = cfg.key === "f1" ? "F1" : cfg.label;
    for (const c of s.comps) out.push([c.name, cfg.compWord?.one ? cfg.compWord.one[0].toUpperCase() + cfg.compWord.one.slice(1) : "Compétition", sp, s.url.comp(c), c.category || ""]);
    for (const [g, gc] of Object.entries(cfg.groups)) for (const x of s.groups[g]) {
      const e = s.ent.get(x.id);
      if (!s.hasPage(e)) continue;
      out.push([x.name, gc.one ? gc.one[0].toUpperCase() + gc.one.slice(1) : gc.label, sp, s.url.entity(e), emo(x.nat).trim()]);
    }
  }
  const f = f1Stats();
  for (const c of f.circuits) out.push([c.name, "Circuit", "F1", c.href, [c.city, c.country].filter(Boolean).join(", ")]);
  for (const c of f.countries) out.push([c.name, "Pays", "F1", f.url.country(c), c.emoji || ""]);
  for (const y of f.seasons) out.push([`Saison ${y.year}`, "Saison", "F1", y.href, y.champion ? y.champion.who.name : ""]);
  return out;
}

// ---------- 2. Comparateur ----------
export function compareTennis() {
  const idx = new Map(T.players.map((p, i) => [p.id, i]));
  const slams = T.slams.map((c) => ({ id: c.id, name: c.name }));
  const players = T.players.map((p) => {
    const st = T.statsById.get(p.id);
    const ye = T.yearEndOf(p.id);
    const V = st.results.filter((x) => x.r === "V").map((x) => x.e);
    const years = st.results.map((x) => x.e.year);
    // face-à-face : tous les matchs du circuit principal (base Sackmann), sinon les finales seulement
    const h2h = {};
    const pm = playerMatches(p.id);
    if (pm) { for (const [o, h] of pm.h2h) { const q = T.sackPid(o); if (q && idx.has(q.id)) h2h[idx.get(q.id)] = [h.w, h.l, h.fw, h.fl]; } }
    else for (const [o, r] of T.h2hByPlayer.get(p.id) || []) if (idx.has(o)) h2h[idx.get(o)] = [null, null, r.w, r.l];
    const surf = {};
    for (const e of V) { const k = T.surfaceOf(e) || "?"; surf[k] = (surf[k] || 0) + 1; }
    const rk = T.rankByPlayer.get(p.id);
    return {
      n: p.name, u: T.url.player(p), s: p.slug, nat: p.nat ? `${p.nat.emoji || ""} ${p.nat.name}`.trim() : "",
      y: years.length ? [Math.min(...years), Math.max(...years)] : null, ret: p.retired,
      m: {
        titles: st.titles, gc: st.gc, m1000: st.m1000, finals: st.finals, jo: st.jo, a500: st.a500, a250: st.a250,
        fin: st.titles + st.lostFinals, sf: st.titles + st.lostFinals + st.semis,
        wins: p.wins, losses: p.losses, pct: p.wins != null && p.losses != null && p.wins + p.losses ? Math.round((p.wins / (p.wins + p.losses)) * 1000) / 10 : null,
        no1w: p.weeksNo1, top10w: p.weeksTop10, yeNo1: ye.no1.length, yeTop10: ye.top10.length,
        best: p.best || null, rank: rk?.rank || null,
      },
      slams: slams.map((c) => V.filter((e) => e.compId === c.id).length),
      surf, h2h,
    };
  });
  return { slams: slams.map((c) => c.name), surfaces: Object.keys(T.SURFACES), players };
}

export function compareF1() {
  const s = getSport("f1"), f = f1Stats(), fd = f1Data();
  const drivers = s.groups.main.map((x) => s.ent.get(x.id)).filter((e) => s.hasPage(e) && s.f1?.career.get(e.id));
  const idx = new Map(drivers.map((e, i) => [e.id, i]));
  // Meilleur classement au championnat
  const best = new Map();
  for (const y of fd.seasons) y.drivers.forEach((d) => { if (d.ent && d.pos && (!best.has(d.ent.id) || d.pos < best.get(d.ent.id))) best.set(d.ent.id, d.pos); });
  // Face-à-face en course : qui a fini devant l'autre (les deux classés)
  const dEnt = s.f1.driverEnt;
  const h2h = drivers.map(() => ({}));
  for (const r of RACES) {
    if (r.indy) continue;
    const cls = r.results.filter((x) => x[2]).map((x) => [idx.get(dEnt[x[0]]), x[2]]).filter(([i]) => i != null);
    for (let a = 0; a < cls.length; a++) for (let b = a + 1; b < cls.length; b++) {
      const [i, pi] = cls[a], [j, pj] = cls[b];
      if (i === j) continue;
      const hi = (h2h[i][j] ||= [0, 0]), hj = (h2h[j][i] ||= [0, 0]);
      if (pi < pj) { hi[0]++; hj[1]++; } else { hi[1]++; hj[0]++; }
    }
  }
  const players = drivers.map((e, i) => {
    const c = s.f1.career.get(e.id);
    const d = f.duels(e.id);
    const mates = {};
    for (const row of d?.list || []) {
      const j = idx.get(s.f1.driverEnt[row.mateId]);
      if (j == null) continue;
      const m = (mates[j] ||= [0, 0, 0, 0]);
      m[0] += row.q[0]; m[1] += row.q[1]; m[2] += row.r[0]; m[3] += row.r[1];
    }
    return {
      n: e.name, u: s.url.entity(e), s: e.slug, nat: f.countryOf(e) ? `${f.countryOf(e).emoji} ${f.countryOf(e).name}` : "",
      y: c.first && c.last ? [c.first, c.last] : null,
      m: { titles: fd.titlesOf(e).length, starts: c.starts, wins: c.wins, podiums: c.podiums, poles: c.poles, fastest: c.fastest, points: Math.round(c.points),
        winPct: c.starts ? Math.round((c.wins / c.starts) * 1000) / 10 : 0, best: best.get(e.id) || null },
      h2h: h2h[i], mates,
    };
  });
  const flFrom = f.series.flFrom;
  return { flFrom, players };
}

// ---------- 3. Ce jour-là ----------
// Événements par mois : { "MM-JJ": [[année, sport, texte, adresse, vainqueur, adresse du vainqueur]] }
// Éditions passées sans vainqueur connu, par compétition (un record n'y est pas fiable)
function missingWinners(today) {
  const m = new Map();
  const add = (k, ok) => { const x = m.get(k) || { n: 0, miss: 0 }; x.n++; if (!ok) x.miss++; m.set(k, x); };
  for (const e of T.editions) if ((e.end || e.start || `${e.year}`) <= today) add(`t-${e.compId}`, e.v.length > 0);
  for (const { cfg, s } of sportsAll()) for (const e of s.editions) if ((e.end || e.start || `${e.year}`) <= today) add(`${cfg.key}-${e.compId}`, !!e.pos.P1?.length);
  return m;
}
function allWins() {
  const out = [];
  for (const e of T.editions) {
    const d = e.end || e.start;
    if (!d || !e.v.length) continue;
    const c = T.compById.get(e.compId);
    const w = e.v.map((id) => T.playerById.get(id)).filter(Boolean);
    out.push({ date: d, year: e.year, sport: "Tennis", color: TENNIS.color, what: c?.name || e.name, href: T.url.edition(e), who: w.map((p) => ({ name: p.name, href: T.url.player(p) })), compId: `t-${e.compId}`, winIds: e.v.map((x) => `t-${x}`), whoKind: "a remporté" });
  }
  for (const { cfg, s } of sportsAll()) {
    const champ = s.comps.find((c) => /championnat du monde/i.test(c.name) && cfg.key === "f1");
    for (const e of s.editions) {
      const d = e.end || e.start;
      if (!d || !e.pos.P1?.length || (champ && e.compId === champ.id)) continue;
      const c = s.comps.find((x) => x.id === e.compId);
      const w = e.pos.P1.map((id) => s.ent.get(id)).filter(Boolean);
      out.push({ date: d, year: e.year, sport: cfg.key === "f1" ? "F1" : cfg.label, color: cfg.color, what: c?.name || e.name, href: s.url.edition(e), who: w.map((x) => ({ name: x.name, href: s.hasPage(x) ? s.url.entity(x) : null })), compId: `${cfg.key}-${e.compId}`, winIds: e.pos.P1.map((x) => `${cfg.key}-${x}`) });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
export function dayEvents(month) {
  const mm = String(month).padStart(2, "0");
  const days = {};
  for (const x of allWins()) {
    if (x.date.slice(5, 7) !== mm) continue;
    const k = x.date.slice(5, 10);
    (days[k] ||= []).push([x.year, x.sport, x.what, x.href, x.who.map((w) => w.name).join(" et "), x.who[0]?.href || null]);
  }
  for (const k of Object.keys(days)) days[k].sort((a, b) => b[0] - a[0]);
  return days;
}

// ---------- 4. Derniers résultats et records récents ----------
export function latest(n = 8, today = new Date().toISOString().slice(0, 10)) {
  const wins = allWins().filter((x) => x.date <= today);
  // un résultat par sport en priorité, puis les plus récents
  const recent = wins.slice().reverse();
  const picked = [], per = new Map();
  for (const x of recent) { if ((per.get(x.sport) || 0) < Math.ceil(n / 3)) { picked.push(x); per.set(x.sport, (per.get(x.sport) || 0) + 1); } if (picked.length >= n) break; }
  return picked.sort((a, b) => b.date.localeCompare(a.date));
}

// Record de victoires dans une même compétition battu ou égalé (dans les 12 derniers mois)
export function recentRecords(today = new Date().toISOString().slice(0, 10)) {
  const since = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
  const counts = new Map(); // compétition -> Map(vainqueur -> victoires)
  const cover = missingWinners(today);
  const out = [];
  for (const x of allWins()) {
    if (x.date > today) continue;
    const cv = cover.get(x.compId);
    if (!cv || cv.miss > 0 || cv.n < 10) continue; // vainqueurs incomplets ou compétition trop jeune
    if (!counts.has(x.compId)) counts.set(x.compId, new Map());
    const m = counts.get(x.compId);
    x.winIds.forEach((id, i) => {
      const before = Math.max(0, ...[...m].filter(([k]) => k !== id).map(([, v]) => v));
      const n = (m.get(id) || 0) + 1;
      m.set(id, n);
      if (x.date >= since && n >= 3 && n >= before) out.push({ ...x, who: x.who[i] || x.who[0], n, kind: n > before ? "battu" : "égalé" });
    });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
}
