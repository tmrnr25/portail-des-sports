import { cycStats } from "../../lib/cyc-stats.js";
export const GET = () => new Response(JSON.stringify(cycStats().compare), { headers: { "Content-Type": "application/json" } });
