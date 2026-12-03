import { aplicarEvento, secretOk, type Evento } from "@/lib/abacatepay";
import { pool } from "@/lib/db";

/** AbacatePay webhook (v2). Register it in the dashboard with the subscription.* events and ABACATEPAY_WEBHOOK_SECRET as the secret. */
export async function POST(req: Request) {
  const secret = req.headers.get("x-webhook-secret") ?? new URL(req.url).searchParams.get("webhookSecret");
  if (!secretOk(secret)) return new Response(null, { status: 401 });
  const ev = (await req.json().catch(() => null)) as Evento | null;
  if (!ev?.id || !ev.event) return new Response(null, { status: 400 });
  await aplicarEvento(pool(), ev);
  return new Response(null, { status: 204 });
}
