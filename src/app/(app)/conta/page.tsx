import { Suspense } from "react";
import type { Metadata } from "next";
import { Loading, PageHead } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { formatCnpj, icsToken } from "@/lib/auth";
import { query } from "@/lib/db";
import { PRECO_ANUAL, PRECO_MENSAL } from "@/lib/empresa";
import { formatDia } from "@/lib/format";
import { first } from "@/lib/params";
import { requireUser } from "@/lib/session";
import { assinar, gerenciarAssinatura } from "../../actions/assinatura";
import { definirEmails, excluirConta, sairDeTodos } from "../../actions/auth";
import { CopiarAgenda, SalvarCnpj, TrocarEmail, TrocarSenha } from "./TrocarEmail";

export const metadata: Metadata = { title: "Conta", robots: { index: false } };

async function Conta({ searchParams }: PageProps<"/conta">) {
  const user = await requireUser();
  const sp = await searchParams;
  const appUrl = process.env.APP_URL ?? "http://localhost:3000";
  const ics = `${appUrl}/pipeline.ics?u=${user.id}&t=${icsToken(user.id)}`;
  const [conta] = await query<{ tem_senha: boolean; cnpj: string | null; acesso_ate: Date; assinante: boolean; cliente: boolean; sem_email: boolean }>(
    `select senha_hash is not null as tem_senha, cnpj, acesso_ate, abacate_assinatura is not null as assinante, abacate_cliente is not null as cliente, sem_email
     from users where id = $1`,
    [user.id],
  );
  const ate = formatDia(conta?.acesso_ate);
  const expirou = !conta || conta.acesso_ate < new Date();
  return (
    <div className="page narrow" style={{ gap: 20 }}>
      <PageHead title="Conta" sub="Você entra com e-mail ou CNPJ e senha, ou com um link no seu e-mail." />
      {first(sp.ok) && <div className="notice ok">E-mail atualizado.</div>}
      {first(sp.erro) && <div className="notice">Não deu para trocar: esse e-mail passou a ter outra conta no Vencedital.</div>}

      <section id="assinatura" className="card">
        <div className="card-head">
          <h2>Assinatura</h2>
        </div>
        <div className="sec-body vert">
          {first(sp.assinatura) === "ok" && <div className="notice ok">Pagamento recebido. A assinatura aparece aqui assim que o AbacatePay confirmar, em poucos segundos.</div>}
          {first(sp.assinatura) === "expirou" && <div className="notice">Seu acesso terminou. Assine para voltar a usar o painel, os alertas e as disputas.</div>}
          {first(sp.assinatura) === "erro" && <div className="notice">Não deu para abrir o pagamento agora. Tente de novo em alguns minutos.</div>}
          <p className="small muted">
            {conta?.assinante
              ? `Assinatura ativa, renovada automaticamente. Pago até ${ate}.`
              : expirou
                ? `Seu acesso terminou em ${ate}. Assine para continuar recebendo os alertas.`
                : `Seu acesso vai até ${ate}. Assinando agora, a cobrança começa hoje.`}
          </p>
          <div className="row">
            {!conta?.assinante && (
              <form action={assinar} className="row">
                <SubmitButton className="btn btn-primary" name="plano" value="mensal">
                  Assinar por R$ {PRECO_MENSAL}/mês
                </SubmitButton>
                <SubmitButton className="btn" name="plano" value="anual">
                  R$ {PRECO_ANUAL}/ano (2 meses grátis)
                </SubmitButton>
              </form>
            )}
            {conta?.cliente && (
              <form action={gerenciarAssinatura}>
                <SubmitButton className="btn">{conta.assinante ? "Gerenciar assinatura" : "Ver pagamentos"}</SubmitButton>
              </form>
            )}
          </div>
          <p className="small muted">O pagamento é feito no AbacatePay. Trocar o cartão, ver recibos e cancelar ficam em Gerenciar assinatura.</p>
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>E-mail</h2>
        </div>
        <div className="sec-body vert">
          <p className="small muted">É para onde vão os links de acesso e o e-mail diário dos alertas, às 7h. Para trocar, confirme o novo endereço pelo link que mandamos para ele.</p>
          <TrocarEmail atual={user.email} />
        </div>
      </section>

      <section id="emails" className="card">
        <div className="card-head">
          <h2>E-mails diários</h2>
          <span className={`pill${conta?.sem_email ? " urg" : " ok"}`}>{conta?.sem_email ? "Pausados" : "Ligados"}</span>
        </div>
        <form action={definirEmails} className="sec-body">
          <p>
            {conta?.sem_email
              ? "Você pausou os e-mails: alertas, certidões e concorrentes não chegam. Os links de acesso continuam chegando."
              : "Alertas às 7h, avisos de certidões e contratos de quem você acompanha."}
          </p>
          <input type="hidden" name="ligar" value={conta?.sem_email ? "1" : "0"} />
          <SubmitButton className={conta?.sem_email ? "btn btn-primary" : "btn"}>{conta?.sem_email ? "Ligar os e-mails" : "Pausar os e-mails"}</SubmitButton>
        </form>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Senha</h2>
        </div>
        <div className="sec-body vert">
          <p className="small muted">
            {conta?.tem_senha
              ? "Trocar a senha desconecta os outros aparelhos."
              : "Sua conta ainda não tem senha: você entra pelo link no e-mail. Crie uma para entrar direto com e-mail ou CNPJ."}
          </p>
          <TrocarSenha temSenha={!!conta?.tem_senha} email={user.email} />
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>CNPJ da empresa</h2>
        </div>
        <div className="sec-body vert">
          <p className="small muted">Com o CNPJ salvo, você pode entrar digitando ele no lugar do e-mail.</p>
          <SalvarCnpj atual={conta?.cnpj ? formatCnpj(conta.cnpj) : ""} />
        </div>
      </section>

      <section id="agenda" className="card">
        <div className="card-head">
          <h2>Agenda</h2>
        </div>
        <div className="sec-body">
          <p>
            Os prazos de proposta de Minhas disputas aparecem no seu Google Agenda ou Outlook, com aviso um dia antes. No Google Agenda: Outras agendas → Do URL, e cole o
            link.
          </p>
          <CopiarAgenda url={ics} />
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Sessões</h2>
        </div>
        <form action={sairDeTodos} className="sec-body">
          <p>Desconecta este e todos os outros navegadores onde você entrou. Use se perdeu um aparelho ou entrou num computador compartilhado.</p>
          <SubmitButton className="btn">Sair de todos os dispositivos</SubmitButton>
        </form>
      </section>

      <section className="card perigo">
        <div className="card-head">
          <h2>Excluir conta</h2>
        </div>
        <form action={excluirConta} className="sec-body vert">
          <p className="small muted">Apaga sua conta, alertas, disputas, checklists e notas. Não dá para desfazer.</p>
          <label className="check">
            <input type="checkbox" name="confirmar" required style={{ accentColor: "var(--danger)" }} />
            Entendi que isso apaga tudo
          </label>
          <div>
            <SubmitButton className="btn btn-danger">Excluir minha conta</SubmitButton>
          </div>
        </form>
      </section>
    </div>
  );
}

export default function Page(props: PageProps<"/conta">) {
  return (
    <Suspense fallback={<Loading />}>
      <Conta {...props} />
    </Suspense>
  );
}
