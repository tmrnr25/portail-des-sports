import { compareTennis } from "../../lib/site.js";
export const GET = () => new Response(JSON.stringify(compareTennis()), { headers: { "Content-Type": "application/json" } });
