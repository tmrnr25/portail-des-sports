import { compareF1 } from "../../lib/site.js";
export const GET = () => new Response(JSON.stringify(compareF1()), { headers: { "Content-Type": "application/json" } });
