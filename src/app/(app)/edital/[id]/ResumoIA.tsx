"use client";

import { useActionState, type ReactNode } from "react";
import { Icon } from "@/components/icons";
import { SubmitButton } from "@/components/SubmitButton";
import type { Resumo } from "@/lib/summary";
import { adicionarAoPipeline } from "../../../actions/pipeline";
import { resumir, type ResumoState } from "../../../actions/resumo";

function Cabecalho({ sub }: { sub: string }) {
  return (
    <div className="ia-head">
      <div className="row">
        <Icon name="sparkle" size={18} />
        <h2>O que você precisa saber</h2>
      </div>
      <p>{sub}</p>
    </div>
  );
}

function Pergunta({ p, alerta, children }: { p: string; alerta?: boolean; children: ReactNode }) {
  return (
    <div className={`qa${alerta ? " alerta" : ""}`}>
      <span className="mk" aria-hidden>
        {alerta ? "!" : "?"}
      </span>
      <div>
        <h3>{p}</h3>
        {children}
      </div>
    </div>
  );
}

/**
 * "Vale disputar?": the decision for an edital not yet in Minhas disputas, at the end of what it is decided on.
 * Primary once there is a summary to decide on; before that the primary button is "Resumir edital com IA".
 */
function Decisao({ editalId, primaria }: { editalId: string; primaria: boolean }) {
  return (
    <div className="guide">
      <div className="body">
        <div className="k">Sua decisão</div>
        <div className="t">Vale disputar este edital?</div>
      </div>
      {/* Straight to "Em análise": "Triagem" would ask the same question again. */}
      <form action={adicionarAoPipeline}>
        <input type="hidden" name="edital" value={editalId} />
        <input type="hidden" name="etapa" value="analise" />
        <SubmitButton className={`btn${primaria ? " btn-primary" : ""}`}>Vou disputar</SubmitButton>
      </form>
      <form action={adicionarAoPipeline}>
        <input type="hidden" name="edital" value={editalId} />
        <input type="hidden" name="etapa" value="descartada" />
        <SubmitButton className="btn">Não é pra mim</SubmitButton>
      </form>
    </div>
  );
}

function ResumoView({ r, documento, detalhes, decisao }: { r: Resumo; documento?: string; detalhes: ReactNode; decisao: ReactNode }) {
  return (
    <section className="card" style={{ overflow: "hidden" }}>
      <Cabecalho sub="A IA leu o PDF do edital. Confira no original antes de enviar." />
      <p className="notice info" role="note" style={{ margin: "12px 16px 0" }}>
        <strong>Resumo gerado por IA, pode ter erros.</strong> Confira prazos, valores e exigências no edital oficial antes de decidir. Não é assessoria
        jurídica nem consultoria.
      </p>
      <Pergunta p="O que estão comprando?">
        <p>{r.objeto}</p>
      </Pergunta>
      <Pergunta p="Posso participar como ME/EPP?">
        <p>{r.exclusivo_me_epp ? "Sim. Há participação exclusiva ou cota reservada para micro e pequenas empresas." : "Não há cota exclusiva: a disputa é de ampla concorrência."}</p>
      </Pergunta>
      <Pergunta p="Tem alguma pegadinha?" alerta={r.pontos_de_atencao.length > 0}>
        {r.pontos_de_atencao.length ? (
          <ul>
            {r.pontos_de_atencao.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
        ) : (
          <p>Nenhum ponto de atenção encontrado no edital.</p>
        )}
      </Pergunta>
      {r.prazos.length > 0 && (
        <Pergunta p="Quais são as datas?">
          <ul>
            {r.prazos.map((p, i) => (
              <li key={i}>
                <span className="num">{p.data}</span> · {p.evento}
              </li>
            ))}
          </ul>
        </Pergunta>
      )}
      <Pergunta p="Onde entregar e qual garantia?">
        <p>
          {r.local_entrega_execucao}. Garantia: {r.garantia}. Ganha quem: {r.criterio_julgamento}.
        </p>
      </Pergunta>
      <div className="ia-foot">
        {decisao}
        {documento && (
          <a href={documento} target="_blank" rel="noreferrer">
            Abrir o documento que a IA leu
          </a>
        )}
        {detalhes}
      </div>
    </section>
  );
}

export function ResumoIA({
  editalId,
  inicial,
  logado,
  decidir,
  detalhes,
}: {
  editalId: string;
  inicial: ResumoState;
  logado: boolean;
  /** Logged in and the edital is not in Minhas disputas yet: show "Vale disputar?". */
  decidir: boolean;
  detalhes: ReactNode;
}) {
  const [state, action, pending] = useActionState(resumir, inicial);
  if (state?.resumo)
    return <ResumoView r={state.resumo} documento={state.documento} detalhes={detalhes} decisao={decidir && <Decisao editalId={editalId} primaria />} />;
  return (
    <section className="card" style={{ overflow: "hidden" }}>
      <Cabecalho sub="A IA lê o PDF do edital e responde: prazos, documentos de habilitação, cota ME/EPP, garantia e as pegadinhas." />
      <div className="ia-foot" style={{ paddingBlock: 16 }}>
        {logado ? (
          <form action={action}>
            <input type="hidden" name="edital" value={editalId} />
            <button type="submit" className="btn btn-primary" disabled={pending}>
              <Icon name="sparkle" size={15} /> {pending ? "Lendo o edital… (até 1 min)" : "Resumir edital com IA"}
            </button>
          </form>
        ) : (
          <a className="btn btn-primary" href="/entrar" style={{ width: "fit-content" }}>
            Entre para resumir com IA
          </a>
        )}
        {state?.error && <div className="notice">{state.error}</div>}
        {decidir && <Decisao editalId={editalId} primaria={false} />}
        {detalhes}
      </div>
    </section>
  );
}
