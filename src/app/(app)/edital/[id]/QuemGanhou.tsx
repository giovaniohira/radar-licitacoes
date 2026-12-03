import Link from "next/link";
import { cacheLife } from "next/cache";
import { editalHref } from "@/components/ui";
import { pool } from "@/lib/db";
import { formatBRL, formatMesAno, frase, nome, tituloCurto } from "@/lib/format";
import { contratoMaisAntigo, MINIMO_DO_ORGAO, quemGanhou, quemGanhouNaUf, termosDoObjeto, type ContratoParecido } from "@/lib/quemganhou";

// The lookup reads the buyer's contracts through two indexes; on the production database a cold run can take seconds,
// and contracts only change when the 06h ingest runs, so each (buyer, words) result is kept for an hour.
async function buscar(cnpj: string, termos: string[]) {
  "use cache";
  cacheLife("hours");
  return quemGanhou(pool(), cnpj, termos);
}

async function buscarNaUf(uf: string, esfera: string, cnpj: string, termos: string[]) {
  "use cache";
  cacheLife("hours");
  return quemGanhouNaUf(pool(), uf, esfera, cnpj, termos);
}

const ESFERAS: Record<string, string> = { M: "municipais", E: "estaduais", F: "federais", D: "distritais" };

// How far back the contracts go changes only when an older month is loaded.
async function desdeQuando() {
  "use cache";
  cacheLife("hours");
  return contratoMaisAntigo(pool());
}

/** A contract value; PNCP uses 0 for "not informed", which formatBRL would print as "Sigiloso". */
const valor = (v: number | null) => (v && v > 0 ? formatBRL(v) : "—");

/** How many contracts are shown before "ver mais": the card sits in the side column, under the files. */
const VISIVEIS = 3;

/**
 * "Quem já ganhou aqui": context for the decision, not the decision, so a compact card in the side column.
 * Up to five contracts the same buyer signed for something similar (or, when it has too few, other buyers of the
 * same state and sphere), three visible and the rest folded. Always shown, open to visitors without an account.
 */
export async function QuemJaGanhou({ cnpj, objeto, excluir, uf, esfera }: { cnpj: string; objeto: string; excluir: string; uf: string | null; esfera: string | null }) {
  const termos = termosDoObjeto(objeto, excluir);
  const r = await buscar(cnpj, termos);
  // Too little history at this buyer: show what other buyers of the same state and sphere hired, as a separate list.
  const ufOk = r.total < MINIMO_DO_ORGAO && uf && esfera && ESFERAS[esfera];
  const naUf = ufOk ? await buscarNaUf(uf, esfera, cnpj, termos) : null;
  const desde = r.contratos.length === 0 && !naUf?.contratos.length ? await desdeQuando() : null;
  return (
    <section className="card card-pad stack" aria-labelledby="quemganhou-h">
      <div className="card-title">
        <h2 id="quemganhou-h">Quem já ganhou aqui</h2>
        <Link href={`/orgao/${cnpj}`}>Ver o órgão</Link>
      </div>
      {r.contratos.length > 0 && <Lista contratos={r.contratos} total={r.total} valorMin={r.valorMin} valorMax={r.valorMax} onde="deste órgão" />}
      {naUf && naUf.contratos.length > 0 && esfera && (
        <>
          <p className="small muted">
            {!r.contratos.length && "Este órgão não tem contratos parecidos. "}
            Em outros órgãos {ESFERAS[esfera]} de {uf}, nos últimos 24 meses:
          </p>
          <Lista contratos={naUf.contratos} total={naUf.total} valorMin={naUf.valorMin} valorMax={naUf.valorMax} comOrgao />
        </>
      )}
      {desde && (
        <p className="small muted">
          Não achamos contratos parecidos deste órgão no PNCP. Olhamos os contratos publicados desde {formatMesAno(desde)}.
        </p>
      )}
      <p className="xs subtle">Valor total do contrato, não preço por item. Fonte: PNCP.</p>
    </section>
  );
}

function Lista({
  contratos,
  total,
  valorMin,
  valorMax,
  onde,
  comOrgao = false,
}: {
  contratos: ContratoParecido[];
  total: number;
  valorMin: number | null;
  valorMax: number | null;
  onde?: string;
  comOrgao?: boolean;
}) {
  const item = (c: ContratoParecido) => <Contrato key={c.id} c={c} comOrgao={comOrgao} />;
  return (
    <>
      {total >= 2 && (
        <p className="small">
          <b className="num">{total}</b> contratos parecidos{onde ? ` ${onde}` : ""}
          {valorMin != null && valorMax != null && (
            <>
              , de <span className="num">{formatBRL(valorMin)}</span> a <span className="num">{formatBRL(valorMax)}</span>
            </>
          )}
          .
        </p>
      )}
      <ul className="ganhou">{contratos.slice(0, VISIVEIS).map(item)}</ul>
      {contratos.length > VISIVEIS && (
        <details className="ganhou-mais">
          <summary>Ver mais {contratos.length - VISIVEIS}</summary>
          <ul className="ganhou">{contratos.slice(VISIVEIS).map(item)}</ul>
        </details>
      )}
    </>
  );
}

function Contrato({ c, comOrgao }: { c: ContratoParecido; comOrgao: boolean }) {
  const objeto = tituloCurto(frase(c.objeto), 70);
  return (
    <li>
      <b>{c.fornecedor_ni ? <Link href={`/fornecedor/${c.fornecedor_ni}`}>{nome(c.fornecedor)}</Link> : nome(c.fornecedor)}</b>
      <span className="xs muted">{c.tem_edital && c.compra_id ? <Link href={editalHref(c.compra_id)}>{objeto}</Link> : objeto}</span>
      <span className="xs subtle">
        <span className="num">{valor(c.valor_global)}</span>
        {c.data_assinatura && ` · ${formatMesAno(c.data_assinatura)}`}
        {comOrgao && ` · ${nome(c.municipio ?? c.orgao)}`}
      </span>
    </li>
  );
}
