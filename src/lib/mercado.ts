import { setTimeout as sleep } from "node:timers/promises";
import type { Pool } from "pg";
import { pausaParaRitmo } from "./ingest";
import { toWebsearch } from "./search";
import { UFS } from "./setores";

/** Market questions over signed contracts: who buys, who wins, at what price. All SQL is parameterized. */
export interface MercadoFiltro {
  q?: string;
  uf?: string;
  dias?: number;
  orgao?: string;
  fornecedor?: string;
}

export const PERIODOS = [30, 90, 180, 365] as const;

export function whereContratos(f: MercadoFiltro) {
  const where: string[] = [];
  const params: unknown[] = [];
  const p = (v: unknown) => {
    params.push(v);
    return `$${params.length}`;
  };
  const q = f.q ? toWebsearch(f.q) : "";
  if (q) where.push(`busca @@ websearch_to_tsquery('portuguese', f_unaccent(${p(q)}))`);
  if (f.uf && /^[A-Z]{2}$/.test(f.uf)) where.push(`uf = ${p(f.uf)}`);
  if (f.orgao) where.push(`orgao_cnpj = ${p(f.orgao)}`);
  if (f.fornecedor) where.push(`fornecedor_ni = ${p(f.fornecedor)}`);
  const dias = p(f.dias ?? 90);
  // Filter by publication date: ingestion goes by publication day, so this window is always complete.
  where.push(`publicado_em >= current_date - ${dias}::int`);
  return { where: `where ${where.join(" and ")}`, params, p, dias };
}

export interface Totais {
  contratos: number;
  valor: number;
  fornecedores: number;
  orgaos: number;
  mediana: number | null;
}

export interface Ranking {
  id: string;
  nome: string;
  n: number;
  valor: number;
}

export interface Ponto {
  semana: string;
  n: number;
  valor: number;
}

export interface Faixa {
  faixa: string;
  n: number;
}

const FAIXAS = `case
  when valor_global < 10000 then '1|até R$ 10 mil'
  when valor_global < 50000 then '2|R$ 10–50 mil'
  when valor_global < 200000 then '3|R$ 50–200 mil'
  when valor_global < 1000000 then '4|R$ 200 mil–1 mi'
  else '5|acima de R$ 1 mi' end`;

/** A ranking query over the CTE `c`, returned as a JSON array with the largest value first. */
const ranking = (sql: string, limit?: number) =>
  `(select coalesce(json_agg(x order by x.valor desc), '[]') from (${sql} order by valor desc${limit ? ` limit ${limit}` : ""}) x)`;

/**
 * PNCP has typos in valor_global (a fuel contract of R$ 2,7 bi in a town of 20 thousand people), and a handful of
 * them would top every ranking. Sums and medians ignore values above R$ 1 bi for municipal buyers and R$ 10 bi for
 * the others. ponytail: fixed caps; compare with the buyer's own history if real contracts start being cut.
 */
export const VALOR_PLAUSIVEL = `case when valor_global > (case when esfera = 'M' then 1e9 else 1e10 end) then null else valor_global end`;

/** A top-10 ranking over the grouped CTE `g`, with the name read only for the 10 winners (names are not in the index). */
const top10 = (g: string, nome: string) =>
  ranking(`select id, (select ${nome}) as nome, n, valor from (select * from ${g} order by valor desc limit 10) t`);

/**
 * Every Mercado figure from one pass over the period. The CTE `c` reads only columns that are in
 * contratos_mercado_idx, so the period comes from an index-only scan instead of the wide table (raw PNCP payload).
 * Buyers and suppliers are grouped once (`o`, `f`): the rankings and the distinct counts share that work.
 */
export async function analisar(db: Pool, f: MercadoFiltro) {
  const { where, params, dias } = whereContratos(f);
  const sql = `with c as materialized (
      select publicado_em, ${VALOR_PLAUSIVEL} as valor_global, fornecedor_ni, orgao_cnpj, uf, categoria
      from contratos ${where}
    ),
    o as materialized (select orgao_cnpj as id, count(*)::int as n, coalesce(sum(valor_global), 0)::float8 as valor from c group by 1),
    f as materialized (select fornecedor_ni as id, count(*)::int as n, coalesce(sum(valor_global), 0)::float8 as valor
                       from c where fornecedor_ni is not null group by 1)
    select
      (select json_build_object(
                'contratos', count(*), 'valor', coalesce(sum(valor_global), 0)::float8,
                'fornecedores', (select count(*) from f), 'orgaos', (select count(*) from o),
                'mediana', (percentile_cont(0.5) within group (order by valor_global) filter (where valor_global > 0))::float8)
       from c) as totais,
      -- Every week of the period, including empty ones, so gaps show as gaps instead of wide bars.
      (select coalesce(json_agg(x order by x.semana), '[]') from (
         select w::date::text as semana, coalesce(s.n, 0) as n, coalesce(s.valor, 0)::float8 as valor
         from generate_series(date_trunc('week', current_date - ${dias}::int), date_trunc('week', current_date), interval '1 week') w
         left join (select date_trunc('week', publicado_em)::date as semana, count(*)::int as n, sum(valor_global) as valor from c group by 1) s
           on s.semana = w::date) x) as serie,
      ${top10("o", "orgao from contratos where orgao_cnpj = t.id limit 1")} as orgaos,
      ${top10("f", "fornecedor from contratos where fornecedor_ni = t.id and fornecedor is not null limit 1")} as fornecedores,
      ${ranking(`select uf as id, uf as nome, count(*)::int as n, coalesce(sum(valor_global), 0)::float8 as valor from c where uf is not null group by 1`)} as ufs,
      (select coalesce(json_agg(x order by x.faixa), '[]') from (
         select ${FAIXAS} as faixa, count(*)::int as n from c where valor_global > 0 group by 1) x) as faixas,
      ${ranking(`select coalesce(categoria, 'Outros') as id, coalesce(categoria, 'Outros') as nome, count(*)::int as n,
                        coalesce(sum(valor_global), 0)::float8 as valor from c group by 1`, 8)} as categorias`;
  const [r] = (
    await db.query<{ totais: Totais; serie: Ponto[]; orgaos: Ranking[]; fornecedores: Ranking[]; ufs: Ranking[]; faixas: Faixa[]; categorias: Ranking[] }>(
      sql,
      params,
    )
  ).rows;
  return { ...r, faixas: r.faixas.map((x) => ({ ...x, faixa: x.faixa.split("|")[1] })) };
}

export type Analise = Awaited<ReturnType<typeof analisar>>;

/**
 * Without a keyword, a buyer or a supplier the period holds up to millions of contracts, too many to aggregate
 * on request on the 1-CPU server. Those views (Brasil or one state, each period) are computed by the jobs
 * container after the 06h ingest into mercado_resumo; anything else, or a missing snapshot, is computed live.
 */
export async function analisarMercado(db: Pool, f: MercadoFiltro): Promise<Analise> {
  if (!f.q && !f.orgao && !f.fornecedor) {
    const { rows } = await db.query<{ dados: Analise }>(
      `select dados from mercado_resumo where uf = $1 and dias = $2 and gerado_em > now() - interval '30 hours'`,
      [f.uf && /^[A-Z]{2}$/.test(f.uf) ? f.uf : "", f.dias ?? 90], // whereContratos reads an invalid uf as Brasil too
    );
    if (rows[0]) return rows[0].dados;
  }
  return analisar(db, f);
}

/** True when no view was refreshed in a day: the 06h run failed, or this is a fresh database. */
export async function resumoMercadoVelho(db: Pool) {
  const { rows } = await db.query(`select 1 from mercado_resumo having coalesce(max(gerado_em), '-infinity') < now() - interval '24 hours'`);
  return rows.length > 0;
}

/** Refreshes every snapshot. `ritmo` caps the share of time spent querying (Hostinger flags sustained CPU). */
export async function atualizarResumoMercado(db: Pool, log: (m: string) => void = () => {}, ritmo = 0.25) {
  let feitas = 0;
  for (const dias of PERIODOS) {
    for (const uf of ["", ...UFS]) {
      const t0 = Date.now();
      try {
        const dados = await analisar(db, { uf, dias });
        await db.query(
          `insert into mercado_resumo (uf, dias, dados) values ($1, $2, $3)
           on conflict (uf, dias) do update set dados = excluded.dados, gerado_em = now()`,
          [uf, dias, JSON.stringify(dados)],
        );
        feitas++;
      } catch (err) {
        // One failing view keeps its previous snapshot (or the live fallback) and must not stop the others.
        log(`resumo do mercado ${uf || "BR"}/${dias}: ${err}`);
      }
      await sleep(pausaParaRitmo(Date.now() - t0, ritmo));
    }
  }
  return feitas;
}

export interface ContratoLinha {
  id: string;
  objeto: string;
  orgao: string;
  orgao_cnpj: string;
  fornecedor: string | null;
  fornecedor_ni: string | null;
  uf: string | null;
  municipio: string | null;
  valor_global: number | null;
  data_assinatura: string | null;
  compra_id: string | null;
  tem_edital: boolean;
}

export async function contratosRecentes(db: Pool, f: MercadoFiltro, limit = 20): Promise<ContratoLinha[]> {
  const { where, params, p } = whereContratos(f);
  const { rows } = await db.query<ContratoLinha>(
    `select id, objeto, orgao, orgao_cnpj, fornecedor, fornecedor_ni, uf, municipio,
            valor_global::float8 as valor_global, data_assinatura, compra_id,
            exists (select 1 from editais e where e.id = contratos.compra_id) as tem_edital
     from contratos ${where}
     order by data_assinatura desc nulls last, valor_global desc nulls last
     limit ${p(limit)}`,
    params,
  );
  return rows;
}

/** Who this buyer is, from whichever table has seen it. */
export async function orgaoInfo(db: Pool, cnpj: string) {
  const { rows } = await db.query<{ nome: string; uf: string | null; municipio: string | null; esfera: string | null }>(
    `(select orgao as nome, uf, municipio, esfera from editais where cnpj = $1 order by publicado_em desc limit 1)
     union all
     (select orgao, uf, municipio, esfera from contratos where orgao_cnpj = $1 order by data_assinatura desc limit 1)
     limit 1`,
    [cnpj],
  );
  return rows[0] ?? null;
}

export async function fornecedorInfo(db: Pool, ni: string) {
  const { rows } = await db.query<{ nome: string; desde: string | null }>(
    `select max(fornecedor) as nome, min(data_assinatura) as desde from contratos where fornecedor_ni = $1 having count(*) > 0`,
    [ni],
  );
  return rows[0] ?? null;
}
