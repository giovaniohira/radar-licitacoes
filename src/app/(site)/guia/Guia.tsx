import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { JsonLd } from "@/components/JsonLd";
import { DIAS_TESTE } from "@/lib/empresa";
import { formatDia } from "@/lib/format";
import { artigo, siteUrl } from "@/lib/schema";
import { metadados } from "@/lib/seo";
import { GUIAS, type Guia as Dados } from "@/lib/guias";
import s from "./guia.module.css";

export const guiaMetadata = (g: Dados): Metadata => {
  const m = metadados(g.titulo, g.descricao, `/guia/${g.slug}`);
  return { ...m, openGraph: { ...m.openGraph, type: "article", publishedTime: g.publicado, modifiedTime: g.modificado } };
};

/** "Resposta curta" box: the direct answer that opens a section. */
export const Resposta = ({ children }: { children: ReactNode }) => <p className={s.resposta}>{children}</p>;
export const Tabela = ({ children }: { children: ReactNode }) => (
  <div className={s.rolar}>
    <table className={s.tabela}>{children}</table>
  </div>
);

/**
 * A guide page. Static (no data), so it is prerendered; the JSON-LD mirrors the visible dates and FAQ.
 * `faq` must repeat, word for word, questions and answers printed in the body.
 */
export function Guia({ g, lead, faq = [], fontes, children }: { g: Dados; lead: ReactNode; faq?: { q: string; a: string }[]; fontes: { nome: string; url: string }[]; children: ReactNode }) {
  const path = `/guia/${g.slug}`;
  return (
    <main id="conteudo">
      <JsonLd
        data={artigo(siteUrl(), {
          path,
          titulo: g.titulo,
          descricao: g.descricao,
          publicado: g.publicado,
          modificado: g.modificado,
          trilha: [
            { nome: "Guia", path: "/guia" },
            { nome: g.curto, path },
          ],
          faq,
        })}
      />
      <section className="on-ink">
        <div className={`container ${s.topo}`}>
          <nav className={s.crumbs} aria-label="Você está em">
            <Link href="/guia">Guia de licitações</Link> / <span>{g.curto}</span>
          </nav>
          <p className="kicker">Guia de licitações</p>
          <h1 className={`display ${s.h1}`}>{g.titulo}</h1>
          <p className={s.lead}>{lead}</p>
          <p className={s.datas}>
            Equipe Vencedital · publicado em <time dateTime={g.publicado}>{formatDia(g.publicado)}</time> · atualizado em{" "}
            <time dateTime={g.modificado}>{formatDia(g.modificado)}</time>
          </p>
        </div>
      </section>
      <div className={`container ${s.grade}`}>
        <article className={s.texto}>
          {children}
          <div className={s.fontes}>
            <p>
              <b>Fontes.</b> Texto informativo, não é assessoria jurídica: as regras de cada disputa estão no edital.
            </p>
            <ul>
              {fontes.map((f) => (
                <li key={f.url}>
                  <a href={f.url} target="_blank" rel="noreferrer">
                    {f.nome}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </article>
        <aside className={s.lado}>
          <div className={`${s.caixa} ${s.cta}`}>
            <b>Ache os editais do seu ramo sem procurar</b>
            <p>Todo dia às 7h, as licitações novas do PNCP que combinam com o que você vende, no seu e-mail. A IA resume cada edital.</p>
            <Link className="btn btn-light" href="/criar-conta">
              {DIAS_TESTE} dias grátis <Icon name="arrowRight" size={14} className="arr" />
            </Link>
          </div>
          <nav className={s.caixa} aria-label="Outros guias">
            <b>Guia de licitações</b>
            {GUIAS.map((x) => (
              <Link key={x.slug} href={`/guia/${x.slug}`} className={x.slug === g.slug ? s.atual : undefined} aria-current={x.slug === g.slug ? "page" : undefined}>
                {x.curto}
              </Link>
            ))}
            <Link href="/licitacoes">Licitações abertas por estado</Link>
          </nav>
        </aside>
      </div>
    </main>
  );
}
