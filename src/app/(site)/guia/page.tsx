import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { siteUrl, trilha } from "@/lib/schema";
import { metadados } from "@/lib/seo";
import { GUIAS } from "@/lib/guias";
import s from "./guia.module.css";

export const metadata = metadados(
  "Guia de licitações para pequenas empresas",
  "Como participar de licitações, benefícios de ME e EPP, documentos de habilitação e o que é o PNCP: guias diretos, com base na Lei 14.133/2021 e na LC 123/2006.",
  "/guia",
);

export default function Page() {
  return (
    <main id="conteudo">
      <JsonLd data={trilha(siteUrl(), [{ nome: "Guia", path: "/guia" }])} />
      <section className="on-ink">
        <div className={`container ${s.topo}`}>
          <p className="kicker">Guia de licitações</p>
          <h1 className={`display ${s.h1}`}>Licitações, do primeiro edital ao contrato</h1>
          <p className={s.lead}>
            Guias curtos e diretos para quem vende ou quer vender ao governo, escritos a partir da Lei 14.133/2021 e da Lei Complementar 123/2006.
          </p>
        </div>
      </section>
      <div className={`container ${s.cards}`}>
        {GUIAS.map((g) => (
          <Link key={g.slug} href={`/guia/${g.slug}`} className={s.card}>
            <b>{g.titulo}</b>
            <span>{g.descricao}</span>
          </Link>
        ))}
        <Link href="/licitacoes" className={s.card}>
          <b>Licitações abertas por estado e setor</b>
          <span>Quantas licitações estão abertas agora em cada estado, quem compra e quem vende, com dados do PNCP atualizados a cada hora.</span>
        </Link>
      </div>
    </main>
  );
}
