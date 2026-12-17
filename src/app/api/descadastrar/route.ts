import { verifyUnsubToken } from "@/lib/auth";
import { pool } from "@/lib/db";

/**
 * One-click unsubscribe (RFC 8058). Mail clients POST here from the List-Unsubscribe header; the /descadastrar page
 * posts the same form when a person clicks the link. Auth is the HMAC token, since neither sends a session cookie.
 */
export async function POST(req: Request) {
  const url = new URL(req.url);
  const form = await req.formData().catch(() => null);
  const u = Number(url.searchParams.get("u") ?? form?.get("u"));
  const t = String(url.searchParams.get("t") ?? form?.get("t") ?? "");
  if (!Number.isInteger(u) || u <= 0 || !verifyUnsubToken(u, t)) return new Response("Link inválido.", { status: 400 });
  await pool().query(`update users set sem_email = true where id = $1`, [u]);
  if (form?.get("via") === "pagina") return Response.redirect(new URL(`/descadastrar?feito=1`, url), 303);
  return new Response("Pronto: você não recebe mais e-mails do Vencedital.", { status: 200 });
}
