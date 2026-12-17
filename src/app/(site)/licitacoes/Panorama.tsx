import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { notFound, permanentRedirect } from "next/navigation";
import { Icon } from "@/components/icons";
import { JsonLd } from "@/components/JsonLd";
import { Loading, PrazoPill, editalHref, valorCurto } from "@/components/ui";
import { DIAS_TESTE } from "@/lib/empresa";
import { formatBRL, formatBRLCompact, formatData, formatInt, frase, nome, tituloCurto } from "@/lib/format";
import { FINA } from "@/lib/indexacao";
import {
  BRASIL,
  LUGARES,
  SETORES_PUBLICOS,
  abertasEm,
  caminho,
  contagens,
  diasContratos,
  lugarDoSlug,
  panorama,
  panoramaIndexavel,
  setorDoSlug,
  type Lugar,
  type Nome,
  type Panorama as Dados,
  type Setor,
} from "@/lib/licitacoes";
import { paginaDeDados, siteUrl } from "@/lib/schema";
import { metadados } from "@/lib/seo";
import s from "./panorama.module.css";

/**
 * Resolves the URL slugs of /licitacoes/{uf}/{setor}. Unknown slugs 404; an uppercase state ("/licitacoes/SC")
 * moves to the lowercase URL, and "/licitacoes/brasil" to the hub, so each page has a single address.
 */
export function resolver(ufSlug: string | null, setorSlug: string | null = null): { lugar: Lugar; setor: Setor | null } {
  const setor = setorSlug === null ? null : setorDoSlug(setorSlug);
  if (setorSlug !== null && !setor) notFound();
  let lugar = BRASIL;
  if (ufSlug !== null) {
    const achado = lugarDoSlug(ufSlug) ?? lugarDoSlug(ufSlug.toLowerCase());
    if (!achado) notFound();
    if (achado.slug !== ufSlug || (achado === BRASIL && !setorSlug)) permanentRedirect(caminho(achado, setor));
    lugar = achado;
  }
  return { lugar, setor };
}

const titulo = (lugar: Lugar, setor: Setor | null) => (setor ? `Licitações de ${setor.titulo} ${lugar.em}` : `Licitações abertas ${lugar.em}`);

export async function metadata(params: Params): Promise<Metadata> {
  // Request time: the build has no database.
  await connection();
  const p = await params;
  const { lugar, setor } = resolver(p.uf ?? null, p.setor ?? null);
  const abertas = abertasEm(await contagens(), lugar.uf, setor?.id ?? null);
  const t = titulo(lugar, setor);
  const oque = setor ? `licitações de ${setor.titulo}` : "licitações";
  const description = `${formatInt(abertas)} ${abertas === 1 ? oque.replace("licitações", "licitação") : oque} ${abertas === 1 ? "aberta" : "abertas"} ${lugar.em} no PNCP: valores, prazos, quem compra e quem vende. Atualizado a cada hora.`;
  const indexavel = lugar.uf === null && !setor ? true : panoramaIndexavel(abertas, !!setor);
  return { ...metadados(t, description, caminho(lugar, setor)), ...(!indexavel && FINA) };
}

/** "A, B e C". Values like "R$ 2,8 mi" carry commas, so the list is joined, never split back. */
const e = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}` : (xs[0] ?? ""));
const lista3 = (xs: Nome[]) => e(xs.slice(0, 3).map((x) => `${nome(x.nome)} (${formatBRLCompact(x.valor)})`));

/** The FAQ is written from the page's own numbers, so it is never generic and never contradicts the page. */
function perguntas(d: Dados, lugar: Lugar, setor: Setor | null, dia: string) {
  const oque = setor ? `licitações de ${setor.titulo}` : "licitações";
  const c = d.contratos;
  const itens = [
    {
      q: `Quantas ${oque} estão abertas ${lugar.em}?`,
      a: `Em ${dia}, ${formatInt(d.abertas.n)} editais${setor ? ` de ${setor.titulo}` : ""} estavam com prazo de proposta aberto ${lugar.em} no PNCP, somando ${formatBRL(d.abertas.valor)} em valor estimado.${
        d.abertas.semValor === 1
          ? " 1 deles não informa o valor (orçamento sigiloso ou não divulgado)."
          : d.abertas.semValor
            ? ` ${formatInt(d.abertas.semValor)} deles não informam o valor (orçamento sigiloso ou não divulgado).`
            : ""
      }`,
    },
  ];
  if (c && c.orgaos.length >= 3)
    itens.push({
      q: setor ? `Quais órgãos mais compram ${setor.titulo} ${lugar.em}?` : `Quais órgãos mais contratam ${lugar.em}?`,
      a: `Nos últimos ${c.dias} dias, os órgãos com maior valor em contratos${setor ? ` de ${setor.titulo}` : ""} assinados ${lugar.em} foram ${lista3(c.orgaos)}, segundo os contratos publicados no PNCP.`,
    });
  if (c && c.fornecedores.length >= 3)
    itens.push({
      q: `Quais empresas mais vendem ${setor ? setor.titulo : ""} para o governo ${lugar.em}?`.replace(/\s+/g, " "),
      a: `Nos últimos ${c.dias} dias, as empresas com maior valor em contratos${setor ? ` de ${setor.titulo}` : ""} ${lugar.em} foram ${lista3(c.fornecedores)}.`,
    });
  if (c?.mediana)
    itens.push({
      q: `Qual o valor típico de um contrato${setor ? ` de ${setor.titulo}` : " público"} ${lugar.em}?`,
      a: `O contrato mediano dos últimos ${c.dias} dias foi de ${formatBRL(c.mediana)}: metade dos ${formatInt(c.n)} contratos ficou abaixo desse valor.`,
    });
  if (d.modalidades.length)
    itens.push({
      q: "Qual modalidade de licitação aparece mais?",
      a: `Entre os editais abertos, as modalidades mais comuns são ${e(d.modalidades.slice(0, 3).map((m) => `${m.nome} (${formatInt(m.n)})`))}.`,
    });
  itens.push({
    q: `Como receber as novas ${oque} ${lugar.em} por e-mail?`,
    a: `No Vencedital você escolhe o ramo e os estados, e todo dia às 7h recebe os editais novos que combinam, com o edital resumido por IA. Os primeiros ${DIAS_TESTE} dias são grátis, sem cartão.`,
  });
  return itens;
}

function Ranking({ rows, href, n }: { rows: { id?: string; nome: string; n: number; valor?: number }[]; href?: (id: string) => string | null; n: (r: { n: number; valor?: number }) => string }) {
  return (
    <div className={s.ranking}>
      {rows.map((r) => {
        const h = r.id && href ? href(r.id) : null;
        return (
          <div key={r.id ?? r.nome}>
            {h ? (
              <Link href={h} title={nome(r.nome)}>
                {nome(r.nome)}
              </Link>
            ) : (
              <span>{nome(r.nome)}</span>
            )}
            <span className={s.n}>{n(r)}</span>
          </div>
        );
      })}
    </div>
  );
}

const editais = (n: number) => `${formatInt(n)} ${n === 1 ? "edital" : "editais"}`;
const contratos = (r: { n: number; valor?: number }) => `${formatBRLCompact(r.valor)} · ${formatInt(r.n)} ${r.n === 1 ? "contrato" : "contratos"}`;

type Params = Promise<{ uf?: string; setor?: string }>;

async function Conteudo({ lugar, setor }: { lugar: Lugar; setor: Setor | null }) {
  await connection();
  const [d, cs] = await Promise.all([panorama(lugar.uf, setor?.id ?? null), contagens()]);
  const base = siteUrl();
  const path = caminho(lugar, setor);
  const t = titulo(lugar, setor);
  const dia = formatData(d.em).split(",")[0];
  const faq = perguntas(d, lugar, setor, dia);
  const busca = `/buscar?${new URLSearchParams({ ...(lugar.uf && { uf: lugar.uf }), ...(setor && { q: setor.palavras }) })}`;
  const trilha = [{ nome: "Licitações", path: "/licitacoes" }];
  if (lugar.uf) trilha.push({ nome: lugar.nome, path: caminho(lugar) });
  if (setor) trilha.push({ nome: setor.nome, path });
  const orgaosAbertos = d.orgaos.slice(0, 3).map((o) => `${nome(o.nome)} (${formatInt(o.n)})`);
  const prox = d.lista[0];

  // Links between combinations only point at pages that are indexable, so link equity goes where the data is.
  const porSetor = SETORES_PUBLICOS.map((x) => ({ setor: x, n: abertasEm(cs, lugar.uf, x.id) })).sort((a, b) => b.n - a.n);
  const porUf = setor
    ? LUGARES.map((l) => ({ lugar: l, n: abertasEm(cs, l.uf, setor.id) })).sort((a, b) => b.n - a.n)
    : LUGARES.map((l) => ({ lugar: l, n: abertasEm(cs, l.uf, null) })).sort((a, b) => b.n - a.n);

  return (
    <>
      <JsonLd
        data={paginaDeDados(base, {
          path,
          nome: t,
          descricao: `${formatInt(d.abertas.n)} ${setor ? `licitações de ${setor.titulo}` : "licitações"} abertas ${lugar.em}, com dados do PNCP.`,
          modificado: d.em,
          trilha: lugar.uf || setor ? trilha : [{ nome: "Licitações", path: "/licitacoes" }],
          faq,
        })}
      />
      <section className="on-ink">
        <div className={`container ${s.topo}`}>
          <nav className={s.crumbs} aria-label="Você está em">
            {trilha.slice(0, -1).map((x) => (
              <span key={x.path}>
                <Link href={x.path}>{x.nome}</Link> /
              </span>
            ))}
            <span>{trilha[trilha.length - 1].nome}</span>
          </nav>
          <p className="kicker">{setor ? `${setor.nome} · ${lugar.uf ?? "Brasil"}` : "Licitações abertas no PNCP"}</p>
          <h1 className={`display ${s.h1}`}>{t}</h1>
          <p className={s.resposta}>
            Em {dia}, há <b>{editais(d.abertas.n)}</b>
            {setor ? ` de ${setor.titulo}` : ""} com prazo de proposta aberto {lugar.em} no PNCP, somando <b>{formatBRL(d.abertas.valor)}</b> em valor
            estimado{d.abertas.semValor ? ` (${formatInt(d.abertas.semValor)} sem valor divulgado)` : ""}.
            {orgaosAbertos.length > 0 && <> Os órgãos com mais editais abertos são {e(orgaosAbertos)}.</>}
            {prox && (
              <>
                {" "}
                O prazo mais próximo fecha em <b>{formatData(prox.encerramento)}</b>.
              </>
            )}
          </p>
          <div className={s.numeros}>
            <div>
              <b>{formatInt(d.abertas.n)}</b>
              <span>editais abertos</span>
            </div>
            <div>
              <b>{formatBRLCompact(d.abertas.valor)}</b>
              <span>em valor estimado</span>
            </div>
            <div>
              <b>{formatInt(d.abertas.orgaos)}</b>
              <span>órgãos comprando</span>
            </div>
            {d.contratos && (
              <div>
                <b>{formatInt(d.contratos.n)}</b>
                <span>contratos em {d.contratos.dias} dias</span>
              </div>
            )}
          </div>
          <div className={s.acoes}>
            <Link className="btn btn-light btn-lg" href="/criar-conta">
              Receber estas licitações por e-mail <Icon name="arrowRight" size={15} className="arr" />
            </Link>
            <Link className="link-arr" href={busca}>
              Filtrar no buscador
            </Link>
            <span className={s.data}>Atualizado em {formatData(d.em)} · fonte: PNCP</span>
          </div>
        </div>
      </section>

      <div className={`container ${s.corpo}`}>
        <section className={s.bloco} aria-labelledby="prazos-h">
          <h2 id="prazos-h">Editais com o prazo mais próximo</h2>
          {d.lista.length ? (
            <div className={s.lista}>
              {d.lista.map((e) => (
                <div key={e.id} className={s.item}>
                  <Link href={editalHref(e.id)} title={frase(e.objeto)}>
                    {tituloCurto(frase(e.objeto), 90)}
                  </Link>
                  <span className={s.valor}>{valorCurto(e.valor_estimado)}</span>
                  <PrazoPill d={e.encerramento} />
                  <span className={s.meta}>{[nome(e.orgao), nome(e.municipio), e.uf, e.modalidade].filter(Boolean).join(" · ")}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className={s.nota}>Nenhum edital com proposta aberta agora. Novos editais entram todo dia: o alerta avisa quando aparecerem.</p>
          )}
          {d.abertas.n > d.lista.length && (
            <Link className="link-arr" href={busca}>
              Ver os {formatInt(d.abertas.n)} editais no buscador
            </Link>
          )}
        </section>

        <div className={s.duo}>
          <section className={s.bloco} aria-labelledby="compram-h">
            <h2 id="compram-h">Órgãos com mais editais abertos</h2>
            <Ranking rows={d.orgaos} href={(id) => `/orgao/${id}`} n={(r) => editais(r.n)} />
          </section>
          <section className={s.bloco} aria-labelledby="mod-h">
            <h2 id="mod-h">Modalidades dos editais abertos</h2>
            <Ranking rows={d.modalidades} n={(r) => editais(r.n)} />
          </section>
        </div>

        {d.contratos && d.contratos.n > 0 && (
          <div className={s.duo}>
            <section className={s.bloco} aria-labelledby="gastam-h">
              <h2 id="gastam-h">Quem mais contratou nos últimos {d.contratos.dias} dias</h2>
              <Ranking rows={d.contratos.orgaos} href={(id) => `/orgao/${id}`} n={contratos} />
            </section>
            {d.contratos.fornecedores.length > 0 && (
              <section className={s.bloco} aria-labelledby="vendem-h">
                <h2 id="vendem-h">Empresas que mais venderam</h2>
                <Ranking rows={d.contratos.fornecedores} href={(id) => `/fornecedor/${id}`} n={contratos} />
              </section>
            )}
          </div>
        )}

        {lugar.uf && d.municipios.length > 0 && (
          <section className={s.bloco} aria-labelledby="cidades-h">
            <h2 id="cidades-h">Cidades com mais editais abertos {lugar.em}</h2>
            <div className={s.grade}>
              {d.municipios.map((m) => (
                <div key={m.nome}>
                  <span>{nome(m.nome)}</span>
                  <span>{formatInt(m.n)}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {!setor && (
          <section className={s.bloco} aria-labelledby="setores-h">
            <h2 id="setores-h">Licitações abertas por setor {lugar.em}</h2>
            <div className={s.grade}>
              {porSetor.map(({ setor: x, n }) =>
                panoramaIndexavel(n, true) ? (
                  <Link key={x.id} href={caminho(lugar, x)}>
                    <span>{x.nome}</span>
                    <span className={s.n}>{formatInt(n)}</span>
                  </Link>
                ) : (
                  <div key={x.id} className={s.fraco}>
                    <span>{x.nome}</span>
                    <span>{formatInt(n)}</span>
                  </div>
                ),
              )}
            </div>
          </section>
        )}

        {(!lugar.uf || setor) && (
          <section className={s.bloco} aria-labelledby="ufs-h">
            <h2 id="ufs-h">{setor ? `Licitações de ${setor.titulo} por estado` : "Licitações abertas por estado"}</h2>
            <div className={s.grade}>
              {porUf.map(({ lugar: l, n }) =>
                panoramaIndexavel(n, !!setor) && l.uf !== lugar.uf ? (
                  <Link key={l.slug} href={caminho(l, setor)}>
                    <span>{l.nome}</span>
                    <span className={s.n}>{formatInt(n)}</span>
                  </Link>
                ) : (
                  <div key={l.slug} className={s.fraco}>
                    <span>{l.nome}</span>
                    <span>{formatInt(n)}</span>
                  </div>
                ),
              )}
            </div>
            {setor && lugar.uf && (
              <Link className="link-arr" href={caminho(BRASIL, setor)}>
                {setor.nome} no Brasil todo
              </Link>
            )}
          </section>
        )}

        <section className={s.bloco} aria-labelledby="faq-h">
          <h2 id="faq-h">Perguntas frequentes</h2>
          <div className="faq">
            {faq.map((f) => (
              <details key={f.q}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className={s.bloco} aria-labelledby="metodo-h">
          <h2 id="metodo-h">De onde vêm estes números</h2>
          <p className={s.nota}>
            Contamos os editais publicados no PNCP (Portal Nacional de Contratações Públicas) cujo prazo de proposta ainda não terminou, e os contratos
            assinados nos últimos {diasContratos(!!setor)} dias. Órgãos que publicam só no diário oficial ou no site próprio não aparecem.
            {setor && ` O setor é identificado pelas palavras do objeto (${setor.palavras}), então a contagem é aproximada.`} Valores estimados de
            orçamento sigiloso não entram na soma. Os números são recalculados a cada hora. Antes de participar, confira sempre o edital original. Veja
            também o <Link href="/guia">guia de licitações</Link>.
          </p>
        </section>

        <section className={`on-ink ${s.cta}`}>
          <div>
            <h2>Receba os editais novos {setor ? `de ${setor.titulo} ` : ""}às 7h, todo dia.</h2>
            <p>{DIAS_TESTE} dias grátis, sem cartão. A IA resume cada edital que você abrir.</p>
          </div>
          <Link className="btn btn-light btn-lg" href="/criar-conta">
            Começar teste grátis <Icon name="arrowRight" size={15} className="arr" />
          </Link>
        </section>
      </div>
    </>
  );
}

/** Every valid state and sector slug, so the route shells are prerendered and a bad slug 404s before any streaming. */
export function parametros(comSetor: boolean): { uf: string; setor?: string }[] {
  const ufs = LUGARES.map((l) => l.slug);
  if (!comSetor) return ufs.map((uf) => ({ uf }));
  return [BRASIL.slug, ...ufs].flatMap((uf) => SETORES_PUBLICOS.map((x) => ({ uf, setor: x.slug })));
}

/**
 * Page body for every /licitacoes route. The slugs are resolved here, outside Suspense, so an unknown one is a real
 * 404 (and an uppercase one a real 308) for every client; the data streams in at request time.
 */
export async function Panorama({ params }: { params: Params }) {
  const p = await params;
  const { lugar, setor } = resolver(p.uf ?? null, p.setor ?? null);
  return (
    <main id="conteudo">
      <Suspense fallback={<Loading />}>
        <Conteudo lugar={lugar} setor={setor} />
      </Suspense>
    </main>
  );
}

