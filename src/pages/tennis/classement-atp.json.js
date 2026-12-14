// Classement ATP de la semaine (lu par la tâche GitHub qui en garde l'historique)
import { ranking } from "../../lib/tennis.js";
export const GET = () => new Response(JSON.stringify(ranking ? { date: ranking.date, rows: ranking.rows.map((r) => [r.rank, r.points, r.name, r.pid || null, r.country || null]) } : {}), { headers: { "Content-Type": "application/json" } });
