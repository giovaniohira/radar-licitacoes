import { cacheLife } from "next/cache";
import type { QueryResultRow } from "pg";
import { pool, query } from "./db";
import { LIMIARES } from "./indexacao";
import { toWebsearch } from "./search";
import { SETORES, UFS } from "./setores";

/**
 * Public "licitações por estado e setor" pages: /licitacoes, /licitacoes/{uf}, /licitacoes/{uf|brasil}/{setor}.
 * Every figure is read from the open editais and the signed contracts, so each page carries numbers no other
 * page has; combinations with too few open editais say noindex and stay out of the sitemap (see LIMIARES).
 */

const ESTADOS: Record<string, [nome: string, prep: "em" | "no" | "na"]> = {
  AC: ["Acre", "no"], AL: ["Alagoas", "em"], AM: ["Amazonas", "no"], AP: ["Amapá", "no"], BA: ["Bahia", "na"],
  CE: ["Ceará", "no"], DF: ["Distrito Federal", "no"], ES: ["Espírito Santo", "no"], GO: ["Goiás", "em"],
  MA: ["Maranhão", "no"], MG: ["Minas Gerais", "em"], MS: ["Mato Grosso do Sul", "em"], MT: ["Mato Grosso", "em"],
  PA: ["Pará", "no"], PB: ["Paraíba", "na"], PE: ["Pernambuco", "em"], PI: ["Piauí", "no"], PR: ["Paraná", "no"],
  RJ: ["Rio de Janeiro", "no"], RN: ["Rio Grande do Norte", "no"], RO: ["Rondônia", "em"], RR: ["Roraima", "em"],
  RS: ["Rio Grande do Sul", "no"], SC: ["Santa Catarina", "em"], SE: ["Sergipe", "em"], SP: ["São Paulo", "em"], TO: ["Tocantins", "no"],
};

/** URL slug of each sector (setores.ts ids are short internal keys) and how it reads in a title. */
const SETOR_PUBLICO: Record<string, [slug: string, titulo: string]> = {
  ti: ["informatica-e-ti", "informática e TI"],
  limpeza: ["limpeza-e-conservacao", "limpeza e conservação"],
  alimentos: ["alimentacao-e-merenda", "alimentação e merenda escolar"],
  obras: ["obras-e-reformas", "obras e reformas"],
  saude: ["material-hospitalar", "material hospitalar e medicamentos"],
  escritorio: ["papelaria-e-escritorio", "papelaria e material de escritório"],
  veiculos: ["veiculos-e-pecas", "veículos, peças e combustível"],
  eventos: ["eventos-e-grafica", "eventos e serviços gráficos"],
};

export type Lugar = { uf: string | null; slug: string; nome: string; em: string };
export type Setor = { id: string; slug: string; nome: string; titulo: string; palavras: string };

export const BRASIL: Lugar = { uf: null, slug: "brasil", nome: "Brasil", em: "no Brasil" };

export function lugarDaUf(uf: string): Lugar {
  const [nome, prep] = ESTADOS[uf];
  return { uf, slug: uf.toLowerCase(), nome, em: `${prep} ${nome}` };
}

export const LUGARES: Lugar[] = UFS.map(lugarDaUf);

/** "sc" -> Santa Catarina, "brasil" -> the whole country, anything else -> null (404). Slugs are lowercase only. */
export function lugarDoSlug(slug: string): Lugar | null {
  if (slug === BRASIL.slug) return BRASIL;
  return LUGARES.find((l) => l.slug === slug) ?? null;
}

export const SETORES_PUBLICOS: Setor[] = SETORES.map((s) => ({ id: s.id, slug: SETOR_PUBLICO[s.id][0], titulo: SETOR_PUBLICO[s.id][1], nome: s.nome, palavras: s.palavras }));

export function setorDoSlug(slug: string): Setor | null {
  return SETORES_PUBLICOS.find((s) => s.slug === slug) ?? null;
}

export function caminho(lugar: Lugar | null, setor?: Setor | null): string {
  if (!setor) return !lugar || lugar.uf === null ? "/licitacoes" : `/licitacoes/${lugar.slug}`;
  return `/licitacoes/${(lugar ?? BRASIL).slug}/${setor.slug}`;
}

/** A state page needs this many open editais; a sector page (state or national) the sector threshold. */
export function panoramaIndexavel(abertas: number, comSetor: boolean): boolean {
  return abertas >= (comSetor ? LIMIARES.panoramaSetor : LIMIARES.panoramaUf);
}

/** Contract window: a sector narrows the contracts a lot, so it looks further back to rank buyers and sellers. */
export const diasContratos = (comSetor: boolean) => (comSetor ? 90 : 30);

const tsq = (i: number) => `websearch_to_tsquery('portuguese', f_unaccent($${i}))`;

export type Contagem = { uf: string; total: number; setores: Record<string, number> };

/** Open editais per state, overall and per sector: drives the sitemap, the internal links and the thresholds. */
export async function contagens(): Promise<Contagem[]> {
  "use cache";
  cacheLife("hours");
  const params = SETORES_PUBLICOS.map((s) => toWebsearch(s.palavras));
  const cols = SETORES_PUBLICOS.map((s, i) => `count(*) filter (where busca @@ ${tsq(i + 1)})::int as "${s.id}"`).join(", ");
  const rows = await query<Record<string, string | number>>(
    `select uf, count(*)::int as total, ${cols} from editais where encerramento > now() and uf is not null group by uf`,
    params,
  );
  return rows.map((r) => ({
    uf: String(r.uf),
    total: Number(r.total),
    setores: Object.fromEntries(SETORES_PUBLICOS.map((s) => [s.id, Number(r[s.id])])),
  }));
}

/** Open editais of one combination, from the cached counts (no query of its own). */
export function abertasEm(cs: Contagem[], uf: string | null, setorId: string | null): number {
  return cs.filter((c) => uf === null || c.uf === uf).reduce((n, c) => n + (setorId ? c.setores[setorId] : c.total), 0);
}

export type Nome = { id: string; nome: string; n: number; valor: number };
export type ItemLista = {
  id: string;
  objeto: string;
  orgao: string;
  uf: string | null;
  municipio: string | null;
  modalidade: string | null;
  valor_estimado: number | null;
  encerramento: string;
};
export type Panorama = {
  em: string;
  abertas: { n: number; valor: number; semValor: number; orgaos: number; proximo: string | null };
  modalidades: { nome: string; n: number }[];
  orgaos: Nome[];
  municipios: { nome: string; n: number }[];
  ufs: { nome: string; n: number; valor: number }[];
  lista: ItemLista[];
  /** Null when the contracts query hit its time limit: the page renders without that block. */
  contratos: { dias: number; n: number; valor: number; mediana: number | null; orgaos: Nome[]; fornecedores: Nome[] } | null;
};

/** Contracts is the big table (7 GB in production): its query on a landing page gets this long, then the page goes without it. */
export const LIMITE_CONTRATOS_MS = 2000;

/** One read under a statement timeout; null when Postgres cancels it (57014), any other error is thrown. */
async function comLimite<T extends QueryResultRow>(sql: string, params: unknown[], ms: number): Promise<T[] | null> {
  const c = await pool().connect();
  try {
    await c.query("begin");
    await c.query(`set local statement_timeout = ${Math.trunc(ms)}`);
    const r = await c.query<T>(sql, params);
    await c.query("commit");
    return r.rows;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    if ((e as { code?: string }).code === "57014") return null;
    throw e;
  } finally {
    c.release();
  }
}

const json = (sql: string) => `(select coalesce(json_agg(x), '[]') from (${sql}) x)`;

/**
 * Everything one landing page shows, in two queries: the open editais of the combination read once into a
 * narrow CTE (editais_encerramento_idx, plus the GIN text index for a sector) and the contracts of the window
 * (contratos_uf_esfera_idx or the GIN index), each aggregated in place. Cached for an hour per combination.
 */
export async function panorama(uf: string | null, setorId: string | null): Promise<Panorama> {
  "use cache";
  const setor = setorId ? SETORES_PUBLICOS.find((s) => s.id === setorId) : null;
  const dias = diasContratos(!!setor);

  const pe: unknown[] = [];
  const we = ["encerramento > now()"];
  if (uf) we.push(`uf = $${pe.push(uf)}`);
  if (setor) we.push(`busca @@ ${tsq(pe.push(toWebsearch(setor.palavras)))}`);
  const [e] = await query<Omit<Panorama, "em" | "contratos">>(
    `with e as materialized (
       select id, cnpj, objeto, orgao, uf, municipio, modalidade, valor_estimado, encerramento from editais where ${we.join(" and ")}
     )
     select
       (select json_build_object('n', count(*), 'valor', coalesce(sum(valor_estimado), 0)::float8,
                                 'semValor', count(*) filter (where coalesce(valor_estimado, 0) = 0),
                                 'orgaos', count(distinct cnpj), 'proximo', min(encerramento)) from e) as abertas,
       ${json(`select coalesce(modalidade, 'Outra') as nome, count(*)::int as n from e group by 1 order by 2 desc limit 6`)} as modalidades,
       ${json(`select cnpj as id, max(orgao) as nome, count(*)::int as n, coalesce(sum(valor_estimado), 0)::float8 as valor
               from e group by 1 order by 3 desc, 4 desc limit 8`)} as orgaos,
       ${json(`select municipio as nome, count(*)::int as n from e where municipio is not null group by 1 order by 2 desc, 1 limit 10`)} as municipios,
       ${json(`select uf as nome, count(*)::int as n, coalesce(sum(valor_estimado), 0)::float8 as valor from e where uf is not null group by 1 order by 2 desc`)} as ufs,
       ${json(`select id, objeto, orgao, uf, municipio, modalidade, valor_estimado::float8 as valor_estimado, encerramento
               from e order by encerramento, id limit 20`)} as lista`,
    pe,
  );

  const pc: unknown[] = [dias];
  const wc = ["data_assinatura between current_date - $1::int and current_date"];
  if (uf) wc.push(`uf = $${pc.push(uf)}`);
  if (setor) wc.push(`busca @@ ${tsq(pc.push(toWebsearch(setor.palavras)))}`);
  const c = await comLimite<{ n: number; valor: number; mediana: number | null; orgaos: Nome[]; fornecedores: Nome[] }>(
    `with c as materialized (
       select orgao_cnpj, orgao, fornecedor_ni, fornecedor, valor_global from contratos where ${wc.join(" and ")}
     )
     select (select count(*)::int from c) as n,
            (select coalesce(sum(valor_global), 0)::float8 from c) as valor,
            (select (percentile_cont(0.5) within group (order by valor_global) filter (where valor_global > 0))::float8 from c) as mediana,
            ${json(`select orgao_cnpj as id, max(orgao) as nome, count(*)::int as n, coalesce(sum(valor_global), 0)::float8 as valor
                    from c group by 1 order by 4 desc limit 8`)} as orgaos,
            -- Companies only (14-digit CNPJ): individuals are never named on a public page.
            ${json(`select fornecedor_ni as id, max(fornecedor) as nome, count(*)::int as n, coalesce(sum(valor_global), 0)::float8 as valor
                    from c where length(fornecedor_ni) = 14 group by 1 order by 4 desc limit 8`)} as fornecedores`,
    pc,
    LIMITE_CONTRATOS_MS,
  );

  // A page without its contracts block is retried in minutes, not kept for the hour. One cacheLife call per run.
  if (c) cacheLife("hours");
  else cacheLife("minutes");
  return { ...e, em: new Date().toISOString(), contratos: c ? { dias, ...c[0] } : null };
}
