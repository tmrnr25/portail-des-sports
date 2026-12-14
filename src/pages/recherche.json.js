// Index de la recherche globale (chargé par la barre de recherche de l'en-tête)
import { searchIndex } from "../lib/site.js";
export const GET = () => new Response(JSON.stringify(searchIndex()), { headers: { "Content-Type": "application/json" } });
