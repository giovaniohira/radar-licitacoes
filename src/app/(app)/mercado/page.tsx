import { Suspense } from "react";
import type { Metadata } from "next";
import { metadados } from "@/lib/seo";
import { cacheLife } from "next/cache";
import Form from "next/form";
import Link from "next/link";
import { connection } from "next/server";
import { Bars } from "@/components/charts";
import { Icon } from "@/components/icons";
import { Empty, Loading } from "@/components/ui";
import { salvarBusca } from "@/app/actions/alertas";
import { pool, query } from "@/lib/db";
import { formatBRL, formatBRLCompact, formatInt, nome } from "@/lib/format";
import { PERIODOS, analisarMercado, type Ranking } from "@/lib/mercado";
import { first, withParams } from "@/lib/params";
import { buildSearch } from "@/lib/search";
import { SETORES, UFS } from "@/lib/setores";
import s from "./mercado.module.css";

// Static on purpose, like /buscar: filtered URLs share this canonical and robots.txt keeps crawlers off "/mercado?".
export const metadata: Metadata = metadados("Quem compra e quem vence nas licitações do PNCP", "Contratos publicados no PNCP por órgão, fornecedor e valor: quem mais compra, quem mais vence e o contrato mediano, por ramo e estado.", "/mercado");

// Without a keyword the figures come from the daily snapshot (analisarMercado); with one, the full-text index keeps
// the live query small. Each combination is still cached for an hour.
async function analise(q: string, uf: string, dias: number) {
  "use cache";
  cacheLife("hours");
  const abertos = buildSearch({ palavras: q, ufs: uf ? [uf] : [] }, { limit: 1 });
  const [m, [aberto]] = await Promise.all([analisarMercado(pool(), { q, uf, dias }), query<{ total: string }>(abertos.sql, abertos.params)]);
  return { m, nAbertos: Number(aberto?.total ?? 0) };
}

const ABAS = [
  { id: "compra", nome: "Quem compra" },
  { id: "vence", nome: "Quem vence" },
  { id: "faixas", nome: "Faixas de valor" },
  { id: "semana", nome: "Por semana" },
] as const;

const pct = (parte: number, total: number) => `${((parte / Math.max(total, 1)) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

/** One ranking as a table: name, contracts, value and its share of the period's total value. */
function Tabela({ rows, total, quem, href }: { rows: Ranking[]; total: number; quem: string; href: (id: string) => string }) {
  if (!rows.length) return <Empty title="Ninguém no período">Sem {quem.toLowerCase()} pessoa jurídica nesses contratos.</Empty>;
  const max = Math.max(1, ...rows.map((r) => r.valor));
  return (
    <div style={{ overflowX: "auto" }}>
      <table className={s.tabela}>
        <thead>
          <tr>
            <th scope="col">{quem}</th>
            <th scope="col" className={s.dir}>Contratos</th>
            <th scope="col" className={s.dir}>Valor contratado</th>
            <th scope="col" style={{ width: "28%" }}>Participação no valor</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>
                <Link href={href(r.id)}>{nome(r.nome)}</Link>
              </td>
              <td className={s.dir}>{formatInt(r.n)}</td>
              <td className={s.dir}>{formatBRLCompact(r.valor)}</td>
              <td>
                <div className={s.part}>
                  <div>
                    <i style={{ width: `${Math.max(1.5, (r.valor / max) * 100)}%` }} />
                  </div>
                  <span>{pct(r.valor, total)}</span>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

async function Mercado({ searchParams }: PageProps<"/mercado">) {
  await connection();
  const sp = await searchParams;
  const q = first(sp.q).slice(0, 300);
  const uf = first(sp.uf);
  const ufValida = (UFS as readonly string[]).includes(uf) ? uf : "";
  const dias = PERIODOS.find((p) => String(p) === first(sp.dias)) ?? 90;
  const aba = ABAS.find((a) => a.id === first(sp.aba))?.id ?? "compra";
  const { m, nAbertos } = await analise(q, uf, dias);
  const buscaHref = `/buscar?q=${encodeURIComponent(q)}${uf ? `&uf=${uf}` : ""}`;
  const mediana = m.totais.mediana;
  const ramo = q && (SETORES.find((x) => x.palavras === q)?.nome ?? q.split(",")[0].trim());
  const periodo = dias === 365 ? "nos últimos 12 meses" : `nos últimos ${dias} dias`;
  const contagem: Record<string, number> = { compra: m.totais.orgaos, vence: m.totais.fornecedores };
  const nFaixas = m.faixas.reduce((t, f) => t + f.n, 0);
  const maxFaixa = Math.max(1, ...m.faixas.map((f) => f.n));

  return (
    <div className="page" style={{ gap: 24 }}>
      <header className="stack" style={{ gap: 16 }}>
        <h1 style={{ fontSize: 34, lineHeight: 1.15 }}>
          {ramo ? `Mercado de ${ramo}` : "Mercado"} {ufValida ? `em ${ufValida}` : "no Brasil"}
        </h1>
        <Form id="mercado" action="/mercado" className={s.filtros}>
          <input type="hidden" name="dias" value={dias} />
          <label className="searchbox" style={{ flex: "1 1 320px" }}>
            <Icon name="search" size={18} />
            <span className="sr-only">Qual mercado?</span>
            <input name="q" defaultValue={q} placeholder="Qual mercado? ex.: notebook, merenda escolar, pavimentação" />
          </label>
          <label>
            <span className="sr-only">Estado</span>
            <select className="input input-lg" name="uf" defaultValue={uf} style={{ width: "auto", height: "100%" }}>
              <option value="">Brasil</option>
              {UFS.map((u) => (
                <option key={u}>{u}</option>
              ))}
            </select>
          </label>
          <div className="seg lg" aria-label="Período">
            {PERIODOS.map((p) => (
              <Link key={p} href={`/mercado${withParams(sp, { dias: String(p) })}`} aria-current={p === dias ? "true" : undefined}>
                {p === 365 ? "12 meses" : `${p} dias`}
              </Link>
            ))}
          </div>
          <button className="sr-only">Analisar</button>
        </Form>
        {!q && (
          <div className={s.ramos}>
            <span className="muted">Escolha um ramo:</span>
            {SETORES.map((x) => (
              <Link key={x.id} className="chip-link" href={`/mercado?q=${encodeURIComponent(x.palavras)}&dias=${dias}${uf ? `&uf=${uf}` : ""}`}>
                {x.nome}
              </Link>
            ))}
          </div>
        )}
      </header>

      {m.totais.contratos === 0 ? (
        <div className="card">
          <Empty title="Nenhum contrato encontrado no período">Tente outras palavras, outro estado ou um período maior.</Empty>
        </div>
      ) : (
        <>
          <section className={s.placar} aria-label="Resumo">
            <div>
              <p className={s.rot}>Contrato mediano</p>
              {mediana ? (
                <>
                  <p className={s.num}>{formatBRL(mediana)}</p>
                  <p className={s.rot}>Metade fica abaixo{mediana <= 80000 ? ", faixa em que muitos editais são exclusivos para ME/EPP" : ""}</p>
                </>
              ) : (
                <p className={s.num}>Sem valor divulgado</p>
              )}
            </div>
            <div>
              <p className={s.rot}>Editais abertos agora</p>
              <p className={s.num}>{formatInt(nAbertos)}</p>
              <div className={s.acoes}>
                {nAbertos > 0 && (
                  <Link className="btn btn-primary" href={buscaHref}>
                    Ver editais abertos
                  </Link>
                )}
                {q && (
                  <button className="btn" form="mercado" formAction={salvarBusca}>
                    Salvar como alerta
                  </button>
                )}
              </div>
            </div>
          </section>
          <p className={s.contexto}>
            {formatInt(m.totais.contratos)} {m.totais.contratos === 1 ? "contrato" : "contratos"} e {formatBRLCompact(m.totais.valor)} contratados {periodo}, por{" "}
            {formatInt(m.totais.orgaos)} {m.totais.orgaos === 1 ? "órgão" : "órgãos"} e {formatInt(m.totais.fornecedores)}{" "}
            {m.totais.fornecedores === 1 ? "fornecedor" : "fornecedores"}.
          </p>

          <nav className={s.abas} aria-label="Detalhes do mercado">
            {ABAS.map((a) => (
              <Link key={a.id} href={`/mercado${withParams(sp, { aba: a.id === "compra" ? undefined : a.id })}`} aria-current={a.id === aba ? "page" : undefined} scroll={false}>
                {a.nome}
                {contagem[a.id] != null && <small>{formatInt(contagem[a.id])}</small>}
              </Link>
            ))}
          </nav>

          <section className="card" style={{ overflow: "hidden" }}>
            {aba === "compra" && <Tabela rows={m.orgaos} total={m.totais.valor} quem="Órgão" href={(id) => `/orgao/${id}`} />}
            {aba === "vence" && <Tabela rows={m.fornecedores} total={m.totais.valor} quem="Fornecedor" href={(id) => `/fornecedor/${id}`} />}
            {aba === "faixas" && !nFaixas && <Empty title="Sem valor divulgado">Os contratos do período não informam valor.</Empty>}
            {aba === "faixas" && nFaixas > 0 && (
              <div style={{ overflowX: "auto" }}>
                <table className={s.tabela}>
                  <thead>
                    <tr>
                      <th scope="col">Valor do contrato</th>
                      <th scope="col" className={s.dir}>Contratos</th>
                      <th scope="col" style={{ width: "40%" }}>Parcela dos contratos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {m.faixas.map((f) => (
                      <tr key={f.faixa}>
                        <td>{f.faixa}</td>
                        <td className={s.dir}>{formatInt(f.n)}</td>
                        <td>
                          <div className={s.part}>
                            <div>
                              <i style={{ width: `${Math.max(1.5, (f.n / maxFaixa) * 100)}%` }} />
                            </div>
                            <span>{pct(f.n, nFaixas)}</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {aba === "semana" && (
              <div className="card-pad stack" style={{ gap: 14 }}>
                <h2 style={{ fontSize: 18, fontWeight: 500 }}>Valor contratado por semana</h2>
                <Bars points={m.serie} />
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

export default function Page(props: PageProps<"/mercado">) {
  return (
    <Suspense fallback={<Loading label="Analisando contratos…" />}>
      <Mercado {...props} />
    </Suspense>
  );
}
