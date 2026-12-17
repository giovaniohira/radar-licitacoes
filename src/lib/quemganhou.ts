import type { Pool } from "pg";
import { semAbertura } from "./format";

/**
 * "Quem já ganhou aqui": contracts signed for something similar to an open edital, by the same buyer or, when it has
 * too little history, by other buyers of the same state and sphere; summed up as price range, discount and who wins.
 * Similar = the contract shares at least two of the edital's first three distinctive words (see CABECA), after dropping
 * procurement boilerplate and the buyer's own name.
 */

/** Words that appear in almost every notice and say nothing about what is being bought. */
const GENERICAS = new Set(
  `aquisicao aquisicoes contratacao contratacoes contratar adquirir empresa empresas especializada especializado especializadas
   fornecimento fornecimentos fornecer prestacao servico servicos registro precos preco futura futuras eventual eventuais
   objeto objetos atender atendimento atendimentos necessidade necessidades demanda demandas parcelada parcelado conforme
   termo referencia anexo anexos edital editais destinado destinada destinados destinadas visando atraves mediante
   constantes descritas descritivo descricao processo licitacao licitacoes licitatorio pregao eletronico presencial publica
   publico publicas geral diversos diversas tipo forma demais objetivo objetivando sistema unidade unidades periodo meses anos
   estimado total valor item itens lote lotes sobre entre como solicitacao solicitacoes suprir compras portal licitanet
   compra comprar outros outras demais especificacoes especificacao quantitativos quantitativo estabelecidos estabelecidas condicoes
   condicao administracao necessarios necessaria necessarias incluindo inclusive utilizada utilizado utilizados utilizadas
   realizacao realizar execucao disponibilizacao contratado contratada contrato contratos atuar acordo oferta
   comum comuns continuo continua continuos continuados sob demanda ata saldo remanescente vigencia presente instrumento
   pessoa pessoas juridica juridicas fisica unico unica conjunto grupo setor setores departamento departamentos
   prefeitura camara fundo fundacao secretaria secretarias municipio municipal municipais estadual federal governo
   solucao solucoes integrada integrado informatizada informatizado correlatos correlata despesa referente pagamento
   para pela pelo pelas pelos suas seus esta este essa esse desta deste dessa desse seja sendo serem onde quando apos cada
   toda todo todos todas outro uns umas nao mais menos muito mediante visto devendo deverao dever possui possuir
   capacidade caracteristicas caracteristica planilha projeto projetos contempladas operacionais conveniencia periodicas
   periodicos periodica periodico executivo basico basica especializados tecnicos tecnica tecnicas tecnico elaboracao
   selecao propostas proposta consiste formalizacao convocacao interessados procedimento procedimentos portaria
   credenciamento credenciar credenciada credenciadas credenciado credenciados adesao empenho emergencial emergencia
   preventiva preventivo corretiva corretivo instalacao adequacao finalidade anuencia abertura administrativo administrativa
   fornecedora fornecedor fornecedores dois duas tres quatro cinco seis sete oito nove dez doze novo novos nova novas zero
   proveniente provenientes recurso recursos prestados prestada prestadas compreendendo entregues entregue destinando oficial
   usuario usuarios produto produtos`
    .split(/\s+/)
    .filter(Boolean),
);

const semAcento = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const palavras = (s: string) => semAcento(s).split(/[^a-z0-9]+/).filter(Boolean);

/**
 * Up to `max` distinctive words of an edital's object, in the order they appear. Only the start of the text is read
 * (after the boilerplate opening):
 * that is where the object is stated; the tail is specifications and conditions. `excluir` is text whose words are
 * dropped too (buyer, unit, city), since every contract of the same buyer mentions them.
 */
export function termosDoObjeto(objeto: string, excluir = "", max = 6): string[] {
  const proprios = new Set(palavras(excluir));
  const vistos = new Set<string>();
  for (const w of palavras(semAbertura(objeto).slice(0, 260))) {
    if (w.length < 4 || /\d/.test(w) || GENERICAS.has(w) || proprios.has(w)) continue;
    vistos.add(w);
    if (vistos.size >= max) break;
  }
  return [...vistos];
}

/** A contract that matched, with what the summary needs. */
export interface ContratoParecido {
  id: string;
  objeto: string;
  orgao: string;
  municipio: string | null;
  fornecedor: string | null;
  fornecedor_ni: string | null;
  valor_global: number | null;
  data_assinatura: string | null;
  compra_id: string | null;
  tipo_contrato: string | null;
  /** valor_estimado of the edital the contract came from, when we hold it. */
  estimado_compra: number | null;
  tem_edital: boolean;
  /** All contracts of the compra (matched or not), when its edital is ours. */
  contratos_da_compra: number | null;
}

/**
 * The first CABECA words say what is bought; the rest is often a place, a unit or who it is for. A contract must share
 * two of them (all of them when the object has fewer than two), one being the first word, which buscaDoEdital makes
 * the more specific of the first two ("motocicleta" over "veículo", so an ambulance for the health unit is not a
 * match). Contracts that share more words come first.
 */
export const CABECA = 3;

/**
 * The match rule as a tsquery: the first word with each other head word. Pairs in AND are selective, so the GIN index
 * narrows the rows a lot; it is a plain string, so the planner can also AND it with the buyer's or the state's index.
 */
export function prefiltroGin(termos: string[]): string {
  const [a, ...resto] = termos.slice(0, CABECA);
  if (!resto.length) return a ?? "";
  return resto.map((b) => `(${a} & ${b})`).join(" | ");
}

/** Puts the rarer of the first two words first. `freq` is each word's share of contracts, null = rarer than any listed. */
export function chaveNaFrente(termos: string[], freq: (number | null)[]): string[] {
  const f = (i: number) => freq[i] ?? 0;
  return termos.length >= 2 && f(1) < f(0) ? [termos[1], termos[0], ...termos.slice(2)] : termos;
}

/** Most contracts read per lookup; a buyer or state rarely has more for one object, and the summary is stable well before. */
export const MAX_PARECIDOS = 300;

/**
 * Goods or services, from how the object is worded: "aquisição de ônibus" and "serviço de transporte escolar" share
 * words but not a market. Null when the wording does not say (the contract's categoria is then not looked at).
 */
export function tipoDoObjeto(objeto: string): "compra" | "servico" | null {
  // The first telling word wins: "aquisição de fraldas ... usuários do serviço" is goods, "serviço de manutenção" is not.
  const m = semAcento(objeto.slice(0, 200)).match(/\b(?:(servicos?|prestacao|locacao|manutencao|obras?|reforma|construcao)|aquisicao|aquisicoes|compra|fornecimento)\b/);
  return m ? (m[1] ? "servico" : "compra") : null;
}

/**
 * $2 words, $3 prefiltroGin (which is also the match rule: the first word and another head word), $4 row cap,
 * $5 tipoDoObjeto ('' = any). `onde` picks whose contracts are read.
 */
const sqlParecidos = (onde: string) => `with q as (select to_tsquery('portuguese', f_unaccent(t)) as tq, n from unnest($2::text[]) with ordinality as u(t, n)),
          m as (
            select k.id, k.objeto, k.orgao, k.municipio, k.fornecedor, k.fornecedor_ni, k.valor_global, k.data_assinatura,
                   k.compra_id, k.tipo_contrato, (select count(*) from q where k.busca @@ q.tq) as acertos
            from contratos k
            where ${onde} and k.tipo_pessoa <> 'PF' and k.fornecedor is not null
              and k.busca @@ to_tsquery('portuguese', $3)
              -- A contract without categoria is kept either way.
              and ($5 = '' or k.categoria is null or ($5 = 'compra') = (k.categoria = 'Compras'))
          )
     -- Count and dates over every match, not just the rows returned.
     select count(*) over () as total, min(m.data_assinatura) over ()::text as desde_todos, max(m.data_assinatura) over ()::text as ultima_todos,
            m.id, m.objeto, m.orgao, m.municipio, m.fornecedor, m.fornecedor_ni, m.valor_global::float8 as valor_global,
            m.data_assinatura::text as data_assinatura, m.compra_id, m.tipo_contrato,
            e.valor_estimado::float8 as estimado_compra, e.id is not null as tem_edital,
            -- How many contracts the whole compra has, to tell a full match from some lots of it (discount).
            case when e.id is not null then (select count(*) from contratos c2 where c2.compra_id = m.compra_id)::int end as contratos_da_compra
     from m left join editais e on e.id = m.compra_id
     order by m.acertos desc, m.data_assinatura desc nulls last
     limit $4`;

const SQL_DO_ORGAO = sqlParecidos("k.orgao_cnpj = $1");
// Other buyers of the same state and sphere, last 24 months: $1 UF, $6 esfera, $7 the buyer itself (already looked at).
const SQL_DA_UF = sqlParecidos("k.uf = $1 and k.esfera = $6 and k.orgao_cnpj <> $7 and k.data_assinatura >= current_date - interval '24 months'");

/** What to look for: the edital's words (termosDoObjeto) and kind (tipoDoObjeto). */
export interface Busca {
  termos: string[];
  tipo: "compra" | "servico" | null;
}

/**
 * The words and kind of an edital's object, with the more specific of the first two words first. How common each word
 * is comes from the planner's statistics of contratos.busca (pg_stats): free, and refreshed by autovacuum's analyze.
 */
export async function buscaDoEdital(db: Pool, objeto: string, excluir = ""): Promise<Busca> {
  const termos = termosDoObjeto(objeto, excluir);
  const tipo = tipoDoObjeto(objeto);
  if (termos.length < 2) return { termos, tipo };
  const { rows } = await db.query<{ f: number | null }>(
    `select (select max(u.f) from pg_stats s, unnest(s.most_common_elems::text::text[], s.most_common_elem_freqs) as u(e, f)
             where s.tablename = 'contratos' and s.attname = 'busca'
               and u.e = any(tsvector_to_array(to_tsvector('portuguese', f_unaccent(t))))) as f
     from unnest($1::text[]) with ordinality as x(t, n) order by n`,
    [termos.slice(0, 2)],
  );
  return { termos: chaveNaFrente(termos, rows.map((r) => r.f)), tipo };
}

export interface Parecidos {
  /** The closest MAX_PARECIDOS matches. */
  contratos: ContratoParecido[];
  /** Over every match, not just `contratos`. */
  total: number;
  desde: string | null;
  ultima: string | null;
  /** The lookup ran out of time: nothing to say, but not "nothing found" either. */
  esgotado: boolean;
}

/** A lookup slower than this gives up: the page must not wait on one very common pair of words. */
export const TEMPO_MAXIMO_MS = 1500;

async function rodar(db: Pool, sql: string, primeiro: string, { termos, tipo }: Busca, extra: string[] = []): Promise<Parecidos> {
  const vazio: Parecidos = { contratos: [], total: 0, desde: null, ultima: null, esgotado: false };
  if (!termos.length) return vazio;
  const c = await db.connect();
  try {
    await c.query("begin");
    await c.query(`set local statement_timeout = ${TEMPO_MAXIMO_MS}`);
    // Each word goes through the same Portuguese stemming as the index (f_unaccent + 'portuguese'), one tsquery per word.
    const { rows } = await c.query<ContratoParecido & { total: string; desde_todos: string | null; ultima_todos: string | null }>(sql, [
      primeiro,
      termos,
      prefiltroGin(termos),
      MAX_PARECIDOS,
      tipo ?? "",
      ...extra,
    ]);
    await c.query("commit");
    const r = rows[0];
    return {
      contratos: rows.map((k) => {
        const { total, desde_todos, ultima_todos, ...c } = k;
        void [total, desde_todos, ultima_todos];
        return c;
      }),
      total: r ? Number(r.total) : 0,
      desde: r?.desde_todos ?? null,
      ultima: r?.ultima_todos ?? null,
      esgotado: false,
    };
  } catch (e) {
    await c.query("rollback").catch(() => {});
    if ((e as { code?: string }).code !== "57014") throw e; // query_canceled
    console.warn(`quemganhou: lookup over ${TEMPO_MAXIMO_MS}ms for ${termos.join(" ")}`);
    return { ...vazio, esgotado: true };
  } finally {
    c.release();
  }
}

export const parecidosDoOrgao = (db: Pool, cnpj: string, busca: Busca) => rodar(db, SQL_DO_ORGAO, cnpj, busca);

/** The same search over the other buyers of the edital's state and sphere (municipal, state, federal). */
export const parecidosNaUf = (db: Pool, uf: string, esfera: string, excluirCnpj: string, busca: Busca) =>
  rodar(db, SQL_DA_UF, uf, busca, [esfera, excluirCnpj]);

/** Below this many similar purchases a summary is noise: the block says "pouco histórico" instead. */
export const MINIMO_DE_COMPRAS = 3;

// Empenhos and "Outros" are mostly slices of a bigger purchase (one order against a price register), not its price;
// comodato, concessão and arrendamento are not a purchase price at all. (PNCP lists amendments apart, not here.)
const SO_PARCELA = new Set(["Empenho", "Outros", "Comodato", "Concessão", "Arrendamento"]);

/** Linear-interpolated quantile (0..1) of a non-empty list. */
export const quantil = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  const i = (s.length - 1) * p;
  const lo = Math.floor(i);
  return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo);
};

export interface Vencedor {
  ni: string | null;
  nome: string;
  /** Purchases won (several contracts of one purchase count once). */
  compras: number;
  valor: number;
}

export interface Resumo {
  contratos: number;
  /** Distinct purchases: contracts of the same compra (lots, suppliers) count once. */
  compras: number;
  desde: string | null;
  ultima: string | null;
  /**
   * Total of each purchase, from its real contracts (not empenhos): the middle half (p25..p75) and median, since the
   * extremes are mostly a single lot or a huge framework. Null below MINIMO_DE_COMPRAS purchases with a value.
   */
  preco: { n: number; p25: number; mediana: number; p75: number } | null;
  /** Median of (sum of the purchase's contracts / its edital's estimate - 1), negative = below; null below MINIMO_DE_COMPRAS. */
  desconto: { n: number; mediana: number } | null;
  /** Top suppliers by purchases won, then value. */
  vencedores: Vencedor[];
  /** Share of the purchases won by the top supplier and by the top three (0..1). */
  lider: number;
  top3: number;
}

/** Sums up the matched contracts. Pure, so it is tested without a database. */
export function resumir(cs: ContratoParecido[]): Resumo {
  const compra = (c: ContratoParecido) => c.compra_id ?? c.id;
  const compras = new Map<string, ContratoParecido[]>();
  for (const c of cs) compras.set(compra(c), [...(compras.get(compra(c)) ?? []), c]);

  const totais: number[] = [];
  const descontos: number[] = [];
  for (const g of compras.values()) {
    const reais = g.filter((c) => !SO_PARCELA.has(c.tipo_contrato ?? "") && (c.valor_global ?? 0) > 0);
    if (!reais.length) continue;
    const soma = reais.reduce((a, c) => a + (c.valor_global ?? 0), 0);
    totais.push(soma);
    const est = g[0].estimado_compra;
    // Only when every contract of the compra matched and is a real one: some lots alone would look like a discount.
    // A sum far off the estimate is still a mismatched link (a typo, a cancelled lot); it would skew the median.
    const inteira = g[0].contratos_da_compra != null && g[0].contratos_da_compra === g.length && reais.length === g.length;
    if (inteira && est && est > 0 && soma / est > 0.3 && soma / est < 1.5) descontos.push(soma / est - 1);
  }

  const porFornecedor = new Map<string, Vencedor & { ids: Set<string> }>();
  for (const c of cs) {
    const k = c.fornecedor_ni ?? c.fornecedor ?? "";
    const v = porFornecedor.get(k) ?? { ni: c.fornecedor_ni, nome: c.fornecedor ?? "", compras: 0, valor: 0, ids: new Set<string>() };
    v.ids.add(compra(c));
    v.compras = v.ids.size;
    v.valor += c.valor_global && c.valor_global > 0 ? c.valor_global : 0;
    porFornecedor.set(k, v);
  }
  const vencedores = [...porFornecedor.values()]
    .sort((a, b) => b.compras - a.compras || b.valor - a.valor)
    .map(({ ni, nome, compras, valor }) => ({ ni, nome, compras, valor }));
  const n = compras.size;
  const ganhas = (k: number) => (n ? Math.min(1, vencedores.slice(0, k).reduce((a, v) => a + v.compras, 0) / n) : 0);
  const datas = cs.map((c) => c.data_assinatura).filter((d): d is string => !!d).sort();

  return {
    contratos: cs.length,
    compras: n,
    desde: datas[0] ?? null,
    ultima: datas.at(-1) ?? null,
    preco: totais.length >= MINIMO_DE_COMPRAS ? { n: totais.length, p25: quantil(totais, 0.25), mediana: quantil(totais, 0.5), p75: quantil(totais, 0.75) } : null,
    desconto: descontos.length >= MINIMO_DE_COMPRAS ? { n: descontos.length, mediana: quantil(descontos, 0.5) } : null,
    vencedores: vencedores.slice(0, 5),
    lider: ganhas(1),
    top3: ganhas(3),
  };
}

/** Publication date of the oldest contract we hold, so the empty state says how far back we really look. */
export async function contratoMaisAntigo(db: Pool): Promise<string | null> {
  const { rows } = await db.query<{ d: string | null }>(`select min(publicado_em)::text as d from contratos`);
  return rows[0]?.d ?? null;
}
