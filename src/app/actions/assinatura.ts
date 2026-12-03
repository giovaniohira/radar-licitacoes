"use server";

import { redirect } from "next/navigation";
import { criarCheckout, portalUrl } from "@/lib/abacatepay";
import { query } from "@/lib/db";
import { requireUser } from "@/lib/session";

/** "Assinar": opens AbacatePay's hosted checkout for the plan on the button pressed. */
export async function assinar(form: FormData) {
  const user = await requireUser();
  const plano = form.get("plano") === "anual" ? "anual" : "mensal";
  let url: string;
  try {
    url = await criarCheckout(user.id, plano);
  } catch (err) {
    console.error(err);
    redirect("/conta?assinatura=erro#assinatura");
  }
  redirect(url);
}

/** "Gerenciar assinatura": opens AbacatePay's customer portal. */
export async function gerenciarAssinatura() {
  const user = await requireUser();
  const [u] = await query<{ abacate_cliente: string | null; abacate_checkout: string | null }>(
    `select abacate_cliente, abacate_checkout from users where id = $1`,
    [user.id],
  );
  if (!u?.abacate_cliente || !u.abacate_checkout) redirect("/conta#assinatura");
  let url: string;
  try {
    url = await portalUrl(u.abacate_cliente, u.abacate_checkout);
  } catch (err) {
    console.error(err);
    redirect("/conta?assinatura=erro#assinatura");
  }
  redirect(url);
}
