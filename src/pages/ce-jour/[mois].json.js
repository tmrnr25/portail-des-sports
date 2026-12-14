// Victoires remportées chaque jour de l'année, un fichier par mois (pour « Ce jour-là » sur l'accueil)
import { dayEvents } from "../../lib/site.js";
export const getStaticPaths = () => Array.from({ length: 12 }, (_, i) => ({ params: { mois: String(i + 1).padStart(2, "0") } }));
export const GET = ({ params }) => new Response(JSON.stringify(dayEvents(Number(params.mois))), { headers: { "Content-Type": "application/json" } });
