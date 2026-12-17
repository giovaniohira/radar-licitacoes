import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { AuthLayout } from "@/components/AuthLayout";
import { first } from "@/lib/params";

export const metadata: Metadata = { title: "Parar os e-mails", robots: { index: false } };

// A button instead of acting on GET: mail scanners open links, and a GET would unsubscribe people by accident.
async function Conteudo({ searchParams }: PageProps<"/descadastrar">) {
  const sp = await searchParams;
  if (first(sp.feito)) {
    return (
      <>
        <h1>Pronto</h1>
        <p>Você não recebe mais e-mails de alertas, certidões nem concorrentes. Os links de acesso continuam chegando quando você pedir.</p>
        <p className="small muted">
          Mudou de ideia? Em <Link href="/conta#emails">Conta</Link>, ligue os e-mails de novo.
        </p>
      </>
    );
  }
  return (
    <>
      <h1>Parar os e-mails do Vencedital?</h1>
      <p>Você deixa de receber o e-mail diário dos alertas e os avisos de certidões e concorrentes. Sua conta e seus alertas continuam lá.</p>
      <form action="/api/descadastrar" method="post" className="stack">
        <input type="hidden" name="u" value={first(sp.u) ?? ""} />
        <input type="hidden" name="t" value={first(sp.t) ?? ""} />
        <input type="hidden" name="via" value="pagina" />
        <button type="submit" className="btn btn-primary">
          Parar os e-mails
        </button>
      </form>
    </>
  );
}

export default function Descadastrar(props: PageProps<"/descadastrar">) {
  return (
    <AuthLayout>
      <Suspense>
        <Conteudo {...props} />
      </Suspense>
    </AuthLayout>
  );
}
