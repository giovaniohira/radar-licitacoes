import Link from "next/link";
import { cacheLife } from "next/cache";
import { SubmitButton } from "@/components/SubmitButton";
import { editalHref } from "@/components/ui";
import { ehCnpj } from "@/lib/concorrentes";
import { pool } from "@/lib/db";
import { formatBRL, formatBRLCompact, formatDia, formatMesAno, frase, nome, tituloCurto } from "@/lib/format";
import {
  buscaDoEdital,
  contratoMaisAntigo,
  MAX_PARECIDOS,
  MINIMO_DE_COMPRAS,
  parecidosDoOrgao,
  parecidosNaUf,
  resumir,
  type ContratoParecido,
  type Parecidos,
  type Resumo,
} from "@/lib/quemganhou";
import { seguirForm } from "../../../actions/concorrentes";
import s from "./QuemGanhou.module.css";

const ESFERAS: Record<string, string> = { M: "órgãos municipais", E: "órgãos estaduais", F: "órgãos federais", D: "órgãos distritais" };

/** Contracts shown in the collapsed list. */
const NA_LISTA = 10;

interface Achado {
  resumo: Resumo;
  contratos: ContratoParecido[];
  /** Hit MAX_PARECIDOS, so the counts are a floor. */
  limitado: boolean;
  /** The lookup timed out. */
  esgotado: boolean;
}

// The summary reads the closest MAX_PARECIDOS matches; dates come from all of them, so they hold when the cap is hit.
const achado = (p: Parecidos): Achado => ({
  resumo: { ...resumir(p.contratos), desde: p.desde, ultima: p.ultima },
  contratos: p.contratos.slice(0, NA_LISTA),
  limitado: p.total > p.contratos.length || p.contratos.length >= MAX_PARECIDOS,
  esgotado: p.esgotado,
});

// Two index lookups; on the production database a cold run can take a second, and contracts only change when the 06h
// ingest runs, so each edital's result is kept for an hour.
async function buscar(cnpj: string, objeto: string, excluir: string, uf: string | null, esfera: string | null) {
  "use cache";
  cacheLife("hours");
  const db = pool();
  const busca = await buscaDoEdital(db, objeto, excluir);
  const orgao = achado(await parecidosDoOrgao(db, cnpj, busca));
  // Too little history at this buyer: the summary comes from other buyers of the same state and sphere.
  const naUf = orgao.resumo.compras < MINIMO_DE_COMPRAS && uf && esfera && ESFERAS[esfera] ? achado(await parecidosNaUf(db, uf, esfera, cnpj, busca)) : null;
  const desde = orgao.resumo.compras === 0 && !naUf?.resumo.compras ? await contratoMaisAntigo(db) : null;
  return { orgao, naUf, desde };
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const vezes = (n: number) => (n === 1 ? "1 vez" : `${n} vezes`);

/**
 * "Quem já ganhou aqui": what similar purchases cost and who won them, in a few plain sentences, with the contracts
 * behind it collapsed below. From the buyer itself, or from other buyers of its state and sphere when it has too little
 * history; a short "pouco histórico" note when neither has enough. Open to visitors without an account.
 */
export async function QuemJaGanhou({
  cnpj,
  objeto,
  excluir,
  uf,
  esfera,
  estimado,
}: {
  cnpj: string;
  objeto: string;
  excluir: string;
  uf: string | null;
  esfera: string | null;
  estimado: number | null;
}) {
  const { orgao, naUf, desde } = await buscar(cnpj, objeto, excluir, uf, esfera);
  const doOrgao = orgao.resumo.compras >= MINIMO_DE_COMPRAS;
  const base = doOrgao ? orgao : naUf && naUf.resumo.compras >= MINIMO_DE_COMPRAS ? naUf : null;
  const poucos = base ? null : orgao.resumo.compras ? orgao : naUf;
  const lista = base ?? poucos;

  return (
    <section className="card" aria-labelledby="quemganhou-h">
      <div className="card-head">
        <h2 id="quemganhou-h">Quem já ganhou aqui</h2>
        <Link className="small" href={`/orgao/${cnpj}`}>
          Ver o órgão
        </Link>
      </div>
      <div className={`card-body ${s.corpo}`}>
        {!doOrgao && orgao.resumo.compras > 0 && orgao.resumo.ultima && (
          <p className={s.recorrencia}>
            Este órgão contratou algo parecido {vezes(orgao.resumo.compras)}
            {orgao.resumo.desde && orgao.resumo.compras > 1 && <> desde {formatMesAno(orgao.resumo.desde)}</>}, a última em{" "}
            <span className="num">{formatDia(orgao.resumo.ultima)}</span>.
          </p>
        )}
        {base ? (
          <Insight a={base} escopo={doOrgao ? "deste órgão" : `de outros ${ESFERAS[esfera ?? ""]} de ${uf}`} estimado={estimado} />
        ) : (
          <p className="small muted">
            Pouco histórico para comparar preço e concorrência:{" "}
            {orgao.esgotado || naUf?.esgotado
              ? "a busca por compras parecidas demorou demais desta vez."
              : poucos?.resumo.compras
              ? `achamos só ${poucos.resumo.compras === 1 ? "1 compra parecida" : `${poucos.resumo.compras} compras parecidas`}${poucos === naUf ? ` em outros ${ESFERAS[esfera ?? ""]} de ${uf}` : ""}.`
              : "não achamos compras parecidas deste órgão nem de outros do mesmo estado."}
            {desde && <> Olhamos os contratos publicados no PNCP desde {formatMesAno(desde)}.</>}
          </p>
        )}
        {lista && lista.contratos.length > 0 && <Contratos a={lista} comOrgao={lista === naUf} />}
        <p className="xs subtle">Valores totais de contrato, não preço por item. Fonte: contratos publicados no PNCP.</p>
      </div>
    </section>
  );
}

function Insight({ a, escopo, estimado }: { a: Achado; escopo: string; estimado: number | null }) {
  const r = a.resumo;
  const lider = r.vencedores[0];
  const faixa = r.preco && estimado && estimado > 0 ? (estimado > r.preco.p75 ? "acima" : estimado < r.preco.p25 ? "abaixo" : "dentro") : null;
  return (
    <>
      <p className={s.escopo}>
        {a.limitado ? "Mais de " : ""}
        <b className="num">{r.compras}</b> compras parecidas {escopo}
        {r.desde && <> desde {formatMesAno(r.desde)}</>}
        {r.ultima && (
          <>
            , a última em <span className="num">{formatDia(r.ultima)}</span>
          </>
        )}
        .
      </p>
      <ul className={s.frases}>
        {r.preco && (
          <li>
            Metade das compras fechou entre <b className="num">{formatBRL(r.preco.p25)}</b> e <b className="num">{formatBRL(r.preco.p75)}</b> (mediana{" "}
            <span className="num">{formatBRL(r.preco.mediana)}</span>).
            {faixa && estimado && (
              <>
                {" "}
                O estimado deste edital, <span className="num">{formatBRL(estimado)}</span>, está {faixa === "dentro" ? "dentro dessa faixa" : `${faixa} dela`}.
              </>
            )}
          </li>
        )}
        {r.desconto && (
          <li>
            Onde dá para comparar ({r.desconto.n} compras), o contratado ficou{" "}
            {Math.round(r.desconto.mediana * 100) === 0 ? (
              <b>praticamente igual ao estimado</b>
            ) : (
              <>
                <b className="num">{r.desconto.mediana < 0 ? `${pct(-r.desconto.mediana)} abaixo` : `${pct(r.desconto.mediana)} acima`}</b> do estimado
              </>
            )}
            .
          </li>
        )}
        {/* Shares of three or four purchases say nothing: one win each is already "100%". */}
        {lider &&
          (lider.compras >= 2 && r.lider >= 0.4 ? (
            <li>
              Mercado concentrado: <b>{nome(lider.nome)}</b> ganhou <b className="num">{pct(r.lider)}</b> dessas compras.
            </li>
          ) : r.compras >= 6 && r.top3 >= 0.6 ? (
            <li>
              Os 3 fornecedores mais frequentes ganharam <b className="num">{pct(r.top3)}</b> dessas compras.
            </li>
          ) : r.compras >= 5 && (
            <li>
              Mercado aberto: nenhum fornecedor ganhou mais de <b className="num">{pct(r.lider)}</b> dessas compras.
            </li>
          ))}
      </ul>
      <h3 className={s.sub}>Quem mais ganhou</h3>
      <ol className={s.vencedores}>
        {r.vencedores.map((v) => (
          <li key={v.ni ?? v.nome}>
            <span className={s.nome}>{v.ni ? <Link href={`/fornecedor/${v.ni}`}>{nome(v.nome)}</Link> : nome(v.nome)}</span>
            <span className={`${s.conta} num`}>
              {v.compras === 1 ? "1 compra" : `${v.compras} compras`}
              {v.valor > 0 && <> · {formatBRLCompact(v.valor)}</>}
            </span>
            {v.ni && ehCnpj(v.ni) && (
              <form action={seguirForm} className={s.seguir}>
                <input type="hidden" name="ni" value={v.ni} />
                <SubmitButton className="btn btn-ghost btn-sm" aria-label={`Acompanhar ${nome(v.nome)}`}>
                  Acompanhar
                </SubmitButton>
              </form>
            )}
          </li>
        ))}
      </ol>
    </>
  );
}

/** A contract value; PNCP uses 0 for "not informed", which formatBRL would print as "Sigiloso". */
const valor = (v: number | null) => (v && v > 0 ? formatBRL(v) : "valor não informado");

function Contratos({ a, comOrgao }: { a: Achado; comOrgao: boolean }) {
  const n = a.resumo.contratos;
  return (
    <details className={s.detalhes}>
      <summary>
        {n > a.contratos.length ? `Ver os ${a.contratos.length} contratos mais parecidos (de ${a.limitado ? "mais de " : ""}${n})` : n === 1 ? "Ver o contrato" : `Ver os ${n} contratos`}
      </summary>
      <ul className={s.contratos}>
        {a.contratos.map((c) => (
          <li key={c.id}>
            <p className={s.objeto}>{tituloCurto(frase(c.objeto), 110)}</p>
            <p className="xs muted">
              {c.fornecedor_ni ? <Link href={`/fornecedor/${c.fornecedor_ni}`}>{nome(c.fornecedor)}</Link> : nome(c.fornecedor)}
              {comOrgao && <> · {nome(c.orgao)}</>} · <span className="num">{valor(c.valor_global)}</span>
              {c.data_assinatura && (
                <>
                  {" "}
                  · <span className="num">{formatDia(c.data_assinatura)}</span>
                </>
              )}
              {c.tem_edital && c.compra_id && (
                <>
                  {" "}
                  · <Link href={editalHref(c.compra_id)} aria-label={`Ver edital: ${tituloCurto(frase(c.objeto), 80)}`}>ver edital</Link>
                </>
              )}
            </p>
          </li>
        ))}
      </ul>
    </details>
  );
}
