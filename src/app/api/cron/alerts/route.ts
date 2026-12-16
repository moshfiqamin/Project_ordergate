// Scheduled alert check (see vercel.json). Needs the CRON_SECRET from .env.
import { scanAlerts } from "@/modules/module3/alerts/service";

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Not permitted", { status: 401 });
  return Response.json({ conditions: await scanAlerts() });
}
