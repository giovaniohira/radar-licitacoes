// Integration tests against a real Postgres. Set TEST_DATABASE_URL to a database that can be wiped.
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { umResumo } from "./fixtures/resumo";
import { closePool, pool } from "@/lib/db";
import { matchesForAlert, sendDigests, type Alert } from "@/lib/alerts";
import { ingestDia, upsertContratacoes, upsertContratos } from "@/lib/ingest";
import { analisar, analisarMercado, atualizarResumoMercado, contratosRecentes, resumoMercadoVelho } from "@/lib/mercado";
import { addToPipeline, listPipeline, moveCard } from "@/lib/pipeline";
import { buscaDoEdital, contratoMaisAntigo, parecidosDoOrgao, parecidosNaUf, termosDoObjeto } from "@/lib/quemganhou";
import type { PncpContratacao, PncpContrato, PncpPage } from "@/lib/pncp";
import { buildSearch, type EditalResumo } from "@/lib/search";

const url = process.env.TEST_DATABASE_URL;
const contratos = JSON.parse(readFileSync(new URL("./fixtures/contratos.json", import.meta.url), "utf8")) as PncpContrato[];
const page = JSON.parse(readFileSync(new URL("./fixtures/publicacao.json", import.meta.url), "utf8")) as PncpPage<PncpContratacao>;

// Push every deadline into the future so the "open only" filter keeps them.
const future = new Date(Date.now() + 10 * 86400_000).toISOString().slice(0, 19);
const fixture = page.data.map((c) => ({ ...c, dataEncerramentoProposta: future }));

describe.skipIf(!url)("database", () => {
  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    const db = pool();
    await db.query("drop schema public cascade; create schema public;");
    const { migrate } = await import("../scripts/migrate");
    await migrate();
  });
  afterAll(closePool);

  it("upserts idempotently", async () => {
    const first = await upsertContratacoes(pool(), fixture);
    expect(first).toEqual({ inseridos: fixture.length, atualizados: 0 });
    const again = await upsertContratacoes(pool(), fixture);
    expect(again).toEqual({ inseridos: 0, atualizados: 0 });
    const changed = await upsertContratacoes(pool(), [{ ...fixture[0], dataAtualizacaoGlobal: "2030-01-01T00:00:00", objetoCompra: "Objeto revisado" }]);
    expect(changed).toEqual({ inseridos: 0, atualizados: 1 });
  });

  it("finds editais by accent-insensitive keywords", async () => {
    const target = fixture[1];
    const word = target.objetoCompra
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .split(/\W+/)
      .find((w) => w.length > 6)!;
    const { sql, params } = buildSearch({ palavras: word.toUpperCase() });
    const rows = (await pool().query<EditalResumo>(sql, params)).rows;
    expect(rows.map((r) => r.id)).toContain(target.numeroControlePNCP);
  });

  it("ingests paginated pages through the PNCP client", async () => {
    const pages = [
      { ...page, data: fixture.slice(0, 3), totalPaginas: 2, paginasRestantes: 1, numeroPagina: 1 },
      { ...page, data: fixture.slice(3), totalPaginas: 2, paginasRestantes: 0, numeroPagina: 2 },
    ];
    const urls: string[] = [];
    const fetchImpl = (async (u: string) => {
      urls.push(u);
      const p = Number(new URL(u).searchParams.get("pagina"));
      return new Response(JSON.stringify(pages[p - 1]), { status: 200 });
    }) as typeof fetch;
    const r = await ingestDia(pool(), "2026-10-15", { modalidades: [6], fetchOpts: { fetchImpl, minIntervalMs: 0 } });
    expect(r.registros).toBe(fixture.length);
    expect(urls).toHaveLength(2);
    const [run] = (await pool().query(`select paginas, registros from ingest_runs where dia = '2026-10-15' and modalidade_id = 6`)).rows;
    expect(run).toEqual({ paginas: 2, registros: fixture.length });
  });

  it("sends each edital once per alert", async () => {
    const db = pool();
    const [{ id: userId }] = (await db.query(`insert into users (email) values ('a@b.com') returning id`)).rows;
    const uf = fixture[0].unidadeOrgao!.ufSigla!;
    const [alert] = (
      await db.query<Alert>(`insert into alerts (user_id, nome, palavras, ufs) values ($1, 'teste', $2, $3) returning *`, [
        userId,
        fixture.map((c) => c.objetoCompra.split(/\s+/).filter((w) => w.length > 5)[0]).join(", "),
        [uf],
      ])
    ).rows;
    const before = await matchesForAlert(db, alert);
    expect(before.length).toBeGreaterThan(0);
    expect(before.every((e) => e.uf === uf)).toBe(true);

    expect(await sendDigests(db, "https://radar.test")).toBe(1);
    expect(await matchesForAlert(db, alert)).toHaveLength(0);
    expect(await sendDigests(db, "https://radar.test")).toBe(0);
  });

  it("keeps pipeline order and seeds the checklist from the AI summary", async () => {
    const db = pool();
    const [{ id: userId }] = (await db.query(`insert into users (email) values ('p@b.com') returning id`)).rows;
    const [a, b, c] = fixture.map((f) => f.numeroControlePNCP);
    await db.query(`insert into resumos (edital_id, documento, dados, modelo, versao) values ($1, 'x.pdf', $2, 'm', 2)`, [
      a,
      JSON.stringify(umResumo({ habilitacao: { juridica: [], fiscal_trabalhista: ["CND federal"], tecnica: ["Atestado técnico"], economica: [] } })),
    ]);
    for (const id of [a, b, c]) await addToPipeline(db, userId, id);
    await addToPipeline(db, userId, a); // second add is a no-op
    let itens = await listPipeline(db, userId);
    expect(itens.map((i) => i.edital_id)).toEqual([a, b, c]);
    expect(itens.find((i) => i.edital_id === a)).toMatchObject({ check_total: 2, check_feito: 0 });

    await moveCard(db, userId, c, "analise", [c]);
    await moveCard(db, userId, a, "analise", [a, c]);
    itens = await listPipeline(db, userId);
    const analise = itens.filter((i) => i.etapa === "analise").map((i) => i.edital_id);
    expect(analise).toEqual([a, c]);
    expect(itens.filter((i) => i.etapa === "triagem").map((i) => i.edital_id)).toEqual([b]);

    // Another user's card is out of reach.
    await moveCard(db, userId + 999, b, "ganha", [b]);
    expect((await listPipeline(db, userId)).find((i) => i.edital_id === b)?.etapa).toBe("triagem");
  });

  it("upserts contracts and answers market questions", async () => {
    const db = pool();
    const recent = contratos.map((c) => ({ ...c, dataPublicacaoPncp: new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 19) })); // 3 days back: "now" without a time zone lands in the next week on Sunday nights (Brasília)
    expect(await upsertContratos(db, recent)).toEqual({ inseridos: recent.length, atualizados: 0 });
    expect(await upsertContratos(db, recent)).toEqual({ inseridos: 0, atualizados: 0 });
    const [{ raw }] = (await db.query(`select raw from contratos where tipo_pessoa = 'PF'`)).rows;
    expect(raw.niFornecedor).toBeNull();

    const m = await analisar(db, { dias: 30 });
    expect(m.totais.contratos).toBe(recent.length);
    expect(m.fornecedores.every((f) => /^\d{14}$/.test(f.id))).toBe(true);
    expect(m.serie.reduce((n, p) => n + p.n, 0)).toBe(recent.length);
    const [distintos] = (await db.query(`select count(distinct fornecedor_ni)::int as f, count(distinct orgao_cnpj)::int as o from contratos`)).rows;
    expect(m.totais).toMatchObject({ fornecedores: distintos.f, orgaos: distintos.o });
    expect(m.orgaos[0].nome).toBeTruthy();

    // Without a keyword /mercado reads the daily snapshot, which matches the live figures.
    expect(await resumoMercadoVelho(db)).toBe(true);
    expect(await atualizarResumoMercado(db, undefined, 1)).toBe(112);
    expect(await resumoMercadoVelho(db)).toBe(false);
    expect(await analisarMercado(db, { dias: 30 })).toEqual(m);
    await db.query(`update mercado_resumo set dados = '{"x": 1}' where uf = '' and dias = 30`);
    expect(await analisarMercado(db, { dias: 30 })).toEqual({ x: 1 });
    expect(await analisarMercado(db, { dias: 30, q: "x" })).not.toEqual({ x: 1 });
    expect(await analisarMercado(db, { dias: 30, uf: "xx" })).toEqual({ x: 1 }); // invalid uf reads as Brasil, like the live query
    await db.query(`delete from mercado_resumo`);
    const rows = await contratosRecentes(db, { orgao: recent[0].orgaoEntidade.cnpj, dias: 30 });
    expect(rows.every((r) => r.orgao_cnpj === recent[0].orgaoEntidade.cnpj)).toBe(true);
  });

  it("finds similar contracts of the same buyer only, closest first, never individuals", async () => {
    const db = pool();
    const A = "99000000000001";
    const B = "99000000000002";
    const [{ id: editalId }] = (await db.query<{ id: string }>(`select id from editais limit 1`)).rows;
    const novo = (id: string, cnpj: string, objeto: string, o: { ni?: string | null; pf?: boolean; valor?: number; dia: string; compra?: string | null; categoria?: string }) =>
      db.query(
        `insert into contratos (id, compra_id, orgao_cnpj, orgao, fornecedor_ni, fornecedor, tipo_pessoa, objeto, valor_global, data_assinatura, categoria, raw)
         values ($1, $2, $3, 'ORGAO TESTE', $4, $5, $6, $7, $8, $9, $10, '{}')`,
        [id, o.compra ?? null, cnpj, o.pf ? null : (o.ni ?? "11111111000191"), o.pf ? "Pessoa física" : "FORNECEDOR LTDA", o.pf ? "PF" : "PJ", objeto, o.valor ?? 1000, o.dia, o.categoria ?? null],
      );
    try {
      for (let i = 1; i <= 7; i++) await novo(`qg-a${i}`, A, `Contratação de seguro veicular para viatura ${i}`, { dia: `2026-0${i}-15`, valor: i * 1000 });
      await novo("qg-a-edital", A, "Contratação de seguro veicular para viatura da frota", { dia: "2026-09-01", valor: 5000, compra: editalId });
      await novo("qg-a-pf", A, "Seguro veicular contratado de pessoa física", { dia: "2026-10-01", pf: true });
      await novo("qg-a-uma-palavra", A, "Aquisição de seguro de vida", { dia: "2026-10-02" }); // shares only "seguro"
      await novo("qg-a-sem-chave", A, "Manutenção veicular de viatura", { dia: "2026-10-02" }); // two words, but not the first one
      await novo("qg-a-outro-assunto", A, "Pavimentação asfáltica de vias urbanas", { dia: "2026-10-03" });
      await novo("qg-a-quatro", A, "Seguro veicular de viatura policial", { dia: "2026-08-01" }); // all four words
      await novo("qg-a-duas", A, "Seguro veicular de ônibus escolar", { dia: "2026-10-05" }); // first word and another head word
      await novo("qg-a-compra", A, "Aquisição de seguro veicular", { dia: "2026-10-06", categoria: "Compras" });
      await novo("qg-b1", B, "Contratação de seguro veicular para viatura", { dia: "2026-10-04" }); // another buyer

      const termos = termosDoObjeto("Contratação de seguro veicular para viatura policial");
      expect(termos).toEqual(["seguro", "veicular", "viatura", "policial"]);
      const p = await parecidosDoOrgao(db, A, { termos, tipo: null });
      const r = p.contratos;
      const ids = r.map((c) => c.id);
      expect(ids).toHaveLength(11); // 7 + edital + quatro + duas + compra
      expect(p).toMatchObject({ total: 11, desde: "2026-01-15", ultima: "2026-10-06", esgotado: false });
      expect(ids[0]).toBe("qg-a-quatro"); // shares the most words
      for (const fora of ["qg-a-pf", "qg-a-uma-palavra", "qg-a-sem-chave", "qg-a-outro-assunto", "qg-b1"]) expect(ids).not.toContain(fora);
      expect(r.find((c) => c.id === "qg-a-edital")).toMatchObject({ tem_edital: true, compra_id: editalId });
      expect(r.filter((c) => c.id !== "qg-a-edital").every((c) => !c.tem_edital)).toBe(true);
      // A service edital does not compare with goods contracts, and the other way round.
      expect((await parecidosDoOrgao(db, A, { termos, tipo: "servico" })).contratos.map((c) => c.id)).not.toContain("qg-a-compra");
      // Contracts without categoria (all the others here) count for both kinds.
      expect((await parecidosDoOrgao(db, A, { termos, tipo: "compra" })).contratos.map((c) => c.id)).toContain("qg-a-compra");
      expect((await parecidosDoOrgao(db, A, { termos, tipo: "compra" })).total).toBe(11);

      // buscaDoEdital reads the same words (in whatever order pg_stats says) and the kind.
      const b = await buscaDoEdital(db, "Prestação de serviço de seguro veicular para viatura policial");
      expect(new Set(b.termos.slice(0, 2))).toEqual(new Set(["seguro", "veicular"]));
      expect(b.tipo).toBe("servico");

      // Nothing similar and an empty word list give nothing.
      expect((await parecidosDoOrgao(db, A, { termos: termosDoObjeto("Reforma de telhado da escola"), tipo: null })).contratos).toEqual([]);
      expect((await parecidosDoOrgao(db, A, { termos: [], tipo: null })).total).toBe(0);

      // The oldest publication date is what the empty state tells the visitor.
      await db.query(`insert into contratos (id, orgao_cnpj, orgao, objeto, publicado_em, raw) values ('qg-antigo', $1, 'ORGAO TESTE', 'Contrato antigo', '2020-01-05T12:00:00Z', '{}')`, [A]);
      expect((await contratoMaisAntigo(db))?.startsWith("2020-01-05")).toBe(true);

      // Other buyers of the same state and sphere: B counts, A itself, another state, another sphere and old contracts do not.
      const C = "99000000000003";
      const recente = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);
      await novo("qg-c-velho", C, "Contratação de seguro veicular para viatura", { dia: "2020-03-01" });
      await novo("qg-c-outra-uf", C, "Contratação de seguro veicular para viatura", { dia: recente });
      await novo("qg-c-estadual", C, "Contratação de seguro veicular para viatura", { dia: recente });
      await db.query(`update contratos set uf = 'GO', esfera = 'M', data_assinatura = $1 where id in ('qg-a1', 'qg-b1')`, [recente]);
      await db.query(`update contratos set uf = 'GO', esfera = 'M' where id = 'qg-c-velho'`);
      await db.query(`update contratos set uf = 'SP', esfera = 'M' where id = 'qg-c-outra-uf'`);
      await db.query(`update contratos set uf = 'GO', esfera = 'E' where id = 'qg-c-estadual'`);
      const naUf = (await parecidosNaUf(db, "GO", "M", A, { termos, tipo: null })).contratos;
      expect(naUf.map((c) => c.id)).toEqual(["qg-b1"]);
      expect(naUf[0]).toMatchObject({ orgao: "ORGAO TESTE" });
    } finally {
      await db.query(`delete from contratos where id like 'qg-%'`);
    }
  });
});
