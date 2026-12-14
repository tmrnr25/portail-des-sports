// Calendrier F1 à venir (donnees/f1-calendrier.json, écrit par scripts/fetch-f1-races.mjs)
import { EN_FR, COUNTRY_FR, CIRCUIT_FR, CITY_FR } from "./f1-api.js";
const files = import.meta.glob("../../donnees/f1-calendrier.json", { eager: true, import: "default" });
const CAL = Object.values(files)[0]?.races || [];
// Courses pas encore courues à la date de construction (le navigateur choisit ensuite la prochaine)
export function upcoming() {
  const today = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  return CAL.filter((r) => r.date >= today).map((r) => ({
    season: r.season, round: r.round, name: EN_FR[r.name] || r.name,
    start: r.time ? `${r.date}T${r.time}` : `${r.date}T13:00:00Z`, timeKnown: !!r.time,
    circuit: CIRCUIT_FR[r.circuit?.name] || r.circuit?.name || "", place: [CITY_FR[r.circuit?.locality] || r.circuit?.locality, COUNTRY_FR[r.circuit?.country] || r.circuit?.country].filter(Boolean).join(", "),
    sprint: !!r.sprint,
  }));
}
