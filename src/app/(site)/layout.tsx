import Link from "next/link";
import { Icon, Logo } from "@/components/icons";
import { EMPRESA, quemSomos } from "@/lib/empresa";
import { GUIAS } from "@/lib/guias";
import { LUGARES, caminho } from "@/lib/licitacoes";
import r from "./rodape.module.css";

const NAV = [
  { href: "/#como", label: "Como funciona" },
  { href: "/buscar", label: "Licitações abertas" },
  { href: "/mercado", label: "Mercado" },
  { href: "/guia", label: "Guia" },
  { href: "/#precos", label: "Preços" },
];

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="landing">
      <header className="site-head on-ink">
        <div className="container">
          <Logo />
          <nav aria-label="Site">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href}>
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="acts">
            <Link className="btn btn-ghost" href="/entrar">
              Entrar
            </Link>
            <Link className="btn btn-light" href="/criar-conta">
              Começar teste grátis <Icon name="arrowRight" size={14} className="arr" />
            </Link>
          </div>
        </div>
      </header>
      {children}
      <footer className="site-foot on-ink">
        <div className="container">
          <div className="foot-grid">
            <div className="foot-brand">
              <Logo />
              <p>
                {EMPRESA.produto} é um serviço da {quemSomos()}.
                {EMPRESA.contato && (
                  <>
                    {" "}
                    <a href={`mailto:${EMPRESA.contato}`}>{EMPRESA.contato}</a>
                  </>
                )}
              </p>
            </div>
            <nav aria-label="Produto" className="foot-col">
              <p className="kicker">Produto</p>
              {NAV.map((n) => (
                <Link key={n.href} href={n.href}>
                  {n.label}
                </Link>
              ))}
            </nav>
            <nav aria-label="Legal" className="foot-col">
              <p className="kicker">Legal</p>
              <Link href="/termos">Termos</Link>
              <Link href="/privacidade">Privacidade</Link>
            </nav>
          </div>
          <div className={r.links}>
            <nav aria-label="Licitações por estado">
              <p className="kicker">
                <Link href="/licitacoes">Licitações abertas por estado</Link>
              </p>
              <div className={r.ufs}>
                {LUGARES.map((l) => (
                  <Link key={l.slug} href={caminho(l)} title={`Licitações abertas ${l.em}`}>
                    {l.uf}
                  </Link>
                ))}
              </div>
            </nav>
            <nav aria-label="Guia de licitações">
              <p className="kicker">
                <Link href="/guia">Guia de licitações</Link>
              </p>
              {GUIAS.map((g) => (
                <Link key={g.slug} href={`/guia/${g.slug}`}>
                  {g.curto}
                </Link>
              ))}
            </nav>
          </div>
          <div className="foot-base">
            <span>
              Dados públicos do{" "}
              <a href="https://pncp.gov.br" target="_blank" rel="noreferrer">
                PNCP
              </a>
              , sem vínculo com o governo
            </span>
          </div>
          <div className="foot-word" aria-hidden>
            vencedital
          </div>
        </div>
      </footer>
    </div>
  );
}
