// AbacatePay (API v2): the R$ 97/month subscription. The customer pays on AbacatePay's hosted checkout, so no card data
// reaches this server; the webhook (src/app/api/abacatepay/route.ts) then extends users.acesso_ate.
// No Next.js imports here, so the webhook logic is tested against a real database (tests/abacatepay-db.test.ts).
import { timingSafeEqual } from "node:crypto";
import type { Pool } from "pg";

const BASE = "https://api.abacatepay.com/v2";
/** One paid month plus room for the card retries (3 tries, one a day) before the renewal is given up. */
const PERIODO = "1 month 5 days";

async function api<T>(caminho: string, corpo: unknown): Promise<T> {
  const key = process.env.ABACATEPAY_API_KEY;
  if (!key) throw new Error("ABACATEPAY_API_KEY não definido");
  const res = await fetch(BASE + caminho, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(corpo),
  });
  const json = (await res.json().catch(() => null)) as { data?: T; error?: string | null } | null;
  if (!res.ok || !json?.data) throw new Error(`AbacatePay ${caminho}: HTTP ${res.status} ${json?.error ?? ""}`.trim());
  return json.data;
}

/** externalId of a checkout: carries the user id back in the webhook. Unique per click, since AbacatePay returns the existing checkout for a repeated externalId. */
export const externalId = (userId: number, agora = Date.now()) => `u${userId}-${agora}`;
export function usuarioDo(externalId: unknown): number | null {
  const m = typeof externalId === "string" ? /^u(\d+)-\d+$/.exec(externalId) : null;
  return m ? Number(m[1]) : null;
}

/** Hosted checkout URL for the monthly plan (product created once in the AbacatePay dashboard, id in ABACATEPAY_PRODUTO). */
export async function criarCheckout(userId: number): Promise<string> {
  const produto = process.env.ABACATEPAY_PRODUTO;
  if (!produto) throw new Error("ABACATEPAY_PRODUTO não definido");
  const app = process.env.APP_URL ?? "http://localhost:3000";
  const bill = await api<{ url: string }>("/subscriptions/create", {
    items: [{ id: produto, quantity: 1 }],
    // ponytail: card only. Add "PIX" once Pix Automático is enabled on the account, or the API refuses the checkout.
    methods: ["CARD"],
    externalId: externalId(userId),
    completionUrl: `${app}/conta?assinatura=ok`,
    returnUrl: `${app}/conta`,
  });
  return bill.url;
}

/** Customer portal (receipts, change card, cancel at the end of the month, refund). */
export async function portalUrl(customerId: string, checkoutId: string): Promise<string> {
  return (await api<{ url: string }>("/customer-portal/create", { customerId, checkoutId })).url;
}

/** The secret set when creating the webhook arrives in X-Webhook-Secret (or ?webhookSecret=); it is what proves the sender. */
export function secretOk(recebido: string | null | undefined): boolean {
  const esperado = process.env.ABACATEPAY_WEBHOOK_SECRET;
  if (!esperado || !recebido) return false;
  const a = Buffer.from(recebido);
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

export interface Evento {
  id: string;
  event: string;
  data?: {
    subscription?: { id?: string; cancelPolicy?: string | null };
    customer?: { id?: string };
    checkout?: { id?: string; externalId?: string };
  };
}

/**
 * Applies one webhook event. Each event id runs once (retries are no-ops), and extending access with greatest() never shortens it,
 * so out-of-order deliveries are safe too. A thrown error makes the route answer 500, and AbacatePay retries.
 */
export async function aplicarEvento(db: Pool, ev: Evento): Promise<void> {
  const client = await db.connect();
  try {
    await client.query("begin");
    const novo = await client.query(`insert into abacate_eventos (id, evento, raw) values ($1, $2, $3) on conflict do nothing`, [ev.id, ev.event, ev]);
    const userId = usuarioDo(ev.data?.checkout?.externalId);
    const subs = ev.data?.subscription?.id ?? null;
    if (novo.rowCount && userId) {
      switch (ev.event) {
        // trial_started only fires if the product gets trialDays in the dashboard; the in-app trial needs no card.
        case "subscription.completed":
        case "subscription.renewed":
        case "subscription.trial_started":
          // ponytail: a stale retry of "renewed" landing after "cancelled" sets abacate_assinatura again; access still lapses on its own.
          await client.query(
            `update users set acesso_ate = greatest(acesso_ate, now() + interval '${PERIODO}'),
               abacate_cliente = $2, abacate_checkout = $3, abacate_assinatura = $4
             where id = $1`,
            [userId, ev.data?.customer?.id ?? null, ev.data?.checkout?.id ?? null, subs],
          );
          break;
        case "subscription.cancelled":
          // NEXT_CYCLE (customer cancelled in the portal): keep the month already paid. NOW (refund, dispute, failed retries): cut now.
          await client.query(
            `update users set abacate_assinatura = null,
               acesso_ate = case when $3 = 'NOW' then least(acesso_ate, now()) else acesso_ate end
             where id = $1 and abacate_assinatura is not distinct from $2`,
            [userId, subs, ev.data?.subscription?.cancelPolicy ?? null],
          );
          break;
      }
    }
    await client.query("commit");
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    client.release();
  }
}
