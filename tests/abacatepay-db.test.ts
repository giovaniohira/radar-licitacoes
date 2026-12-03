// Integration test against a real Postgres. Set TEST_DATABASE_URL to a database that can be wiped.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { aplicarEvento, externalId, secretOk, usuarioDo, type Evento } from "@/lib/abacatepay";
import { montarDigests } from "@/lib/alerts";
import { usuariosQueSeguem } from "@/lib/concorrentes";
import { closePool, pool } from "@/lib/db";

const url = process.env.TEST_DATABASE_URL;

describe("abacatepay (sem banco)", () => {
  it("externalId leva o usuário de volta", () => {
    expect(usuarioDo(externalId(42))).toBe(42);
    expect(usuarioDo("pedido-123")).toBeNull();
    expect(usuarioDo(undefined)).toBeNull();
  });
  it("secret confere em tempo constante e falha sem env", () => {
    delete process.env.ABACATEPAY_WEBHOOK_SECRET;
    expect(secretOk("x")).toBe(false);
    process.env.ABACATEPAY_WEBHOOK_SECRET = "segredo-de-teste";
    expect(secretOk("segredo-de-teste")).toBe(true);
    expect(secretOk("segredo-errado!!")).toBe(false);
    expect(secretOk(null)).toBe(false);
  });
});

describe.skipIf(!url)("abacatepay webhook (banco)", () => {
  let user = 0;
  const ev = (id: string, event: string, cancelPolicy: string | null = null): Evento => ({
    id,
    event,
    data: {
      subscription: { id: "subs_1", cancelPolicy },
      customer: { id: "cust_1" },
      checkout: { id: "bill_1", externalId: externalId(user) },
    },
  });
  const estado = async () =>
    (await pool().query<{ dias: number; subs: string | null; cliente: string | null }>(
      `select round(extract(epoch from acesso_ate - now()) / 86400)::int as dias, abacate_assinatura as subs, abacate_cliente as cliente from users where id = $1`,
      [user],
    )).rows[0];

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    await pool().query("drop schema public cascade; create schema public;");
    const { migrate } = await import("../scripts/migrate");
    await migrate();
    user = (await pool().query<{ id: number }>(`insert into users (email) values ('a@b.com') returning id`)).rows[0].id;
  });
  afterAll(closePool);

  it("conta nova tem 14 dias", async () => {
    expect((await estado()).dias).toBe(14);
  });

  it("pagamento estende o acesso uma vez só, mesmo com reentrega", async () => {
    await aplicarEvento(pool(), ev("log_1", "subscription.completed"));
    const depois = await estado();
    expect(depois.dias).toBeGreaterThanOrEqual(33);
    expect(depois).toMatchObject({ subs: "subs_1", cliente: "cust_1" });
    await pool().query(`update users set acesso_ate = now() + interval '2 days' where id = $1`, [user]);
    await aplicarEvento(pool(), ev("log_1", "subscription.completed")); // retry of the same delivery
    expect((await estado()).dias).toBe(2);
    await aplicarEvento(pool(), ev("log_2", "subscription.renewed"));
    expect((await estado()).dias).toBeGreaterThanOrEqual(33);
  });

  it("plano anual estende um ano", async () => {
    const anual: Evento = { ...ev("log_a1", "subscription.renewed"), data: { ...ev("x", "x").data, subscription: { id: "subs_1", frequency: "ANNUALLY" } } };
    await aplicarEvento(pool(), anual);
    expect((await estado()).dias).toBeGreaterThanOrEqual(365);
    await pool().query(`update users set acesso_ate = now() + interval '35 days' where id = $1`, [user]);
  });

  it("cancelamento no portal mantém o mês pago; reembolso corta na hora", async () => {
    await aplicarEvento(pool(), ev("log_3", "subscription.cancelled", "NEXT_CYCLE"));
    expect((await estado())).toMatchObject({ subs: null });
    expect((await estado()).dias).toBeGreaterThanOrEqual(33);
    await aplicarEvento(pool(), ev("log_4", "subscription.completed"));
    await aplicarEvento(pool(), ev("log_5", "subscription.cancelled", "NOW"));
    expect(await estado()).toMatchObject({ subs: null, dias: 0 });
  });

  it("evento de checkout que não é nosso só fica registrado", async () => {
    await aplicarEvento(pool(), { id: "log_6", event: "subscription.completed", data: { checkout: { externalId: "outro" } } });
    const n = await pool().query(`select count(*)::int as n from abacate_eventos`);
    expect(n.rows[0].n).toBe(7);
  });

  it("conta expirada sai dos e-mails diários", async () => {
    const outro = (await pool().query<{ id: number }>(`insert into users (email) values ('c@d.com') returning id`)).rows[0].id;
    await pool().query(`insert into alerts (user_id, nome, palavras, ufs, modalidades, ativo) values ($1, 'TI', 'notebooks', '{}', '{}', true)`, [outro]);
    await pool().query(
      `insert into editais (id, cnpj, ano, sequencial, orgao, objeto, modalidade_id, encerramento, publicado_em, raw)
       values ('99000000000007-1-000001/2026', '99000000000007', 2026, 1, 'ORGAO', 'Aquisição de notebooks', 6, now() + interval '9 days', now(), '{}')`,
    );
    await pool().query(`insert into concorrentes (user_id, fornecedor_ni, nome) values ($1, '12345678000190', 'X')`, [outro]);
    const seguem = async () => (await usuariosQueSeguem(pool())).map((u) => u.id);
    const alertas = async () => (await montarDigests(pool())).flatMap((d) => d.alerts.map((a) => a.user_id));
    expect(await seguem()).toContain(outro);
    expect(await alertas()).toContain(outro);
    await pool().query(`update users set acesso_ate = now() - interval '1 minute' where id = $1`, [outro]);
    expect(await seguem()).not.toContain(outro);
    expect(await alertas()).not.toContain(outro);
  });
});
