"use client";

import { useActionState, type ReactNode } from "react";
import { Icon } from "@/components/icons";
import { SubmitButton } from "@/components/SubmitButton";
import { ROTULO_SEVERIDADE, ROTULO_VEREDITO, pegadinhasOrdenadas, type Resumo } from "@/lib/summary-tipos";
import { adicionarAoPipeline } from "../../../actions/pipeline";
import { resumir, type ResumoState } from "../../../actions/resumo";
import s from "./ResumoIA.module.css";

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

const naoConsta = (v: string) => !v.trim() || /^n[aã]o (consta|informado)\b/i.test(v.trim());

const GRUPOS_HABILITACAO: [keyof Resumo["habilitacao"], string][] = [
  ["juridica", "Jurídica"],
  ["fiscal_trabalhista", "Fiscal e trabalhista"],
  ["tecnica", "Técnica"],
  ["economica", "Econômico-financeira"],
];

function ResumoView({ r, documento, detalhes, decisao }: { r: Resumo; documento?: string; detalhes: ReactNode; decisao: ReactNode }) {
  const pegadinhas = pegadinhasOrdenadas(r);
  const numeros: [string, string][] = [
    ["Valor estimado", r.valor_estimado],
    ["Sessão pública", r.sessao_publica],
    ["Disputa", r.modalidade_disputa],
    ["Ganha quem", r.criterio_julgamento],
    ["Prazo de entrega/execução", r.prazo_entrega_execucao],
    ["Local", r.local_entrega_execucao],
    ["Pagamento", r.pagamento],
    ["Garantia", r.garantia],
    ["ME/EPP", r.participacao_me_epp],
  ];
  const habilitacao = GRUPOS_HABILITACAO.filter(([k]) => r.habilitacao[k].length > 0);
  return (
    <section className="card" style={{ overflow: "hidden" }}>
      <Cabecalho sub="A IA leu o edital e resumiu o que pesa na decisão. Confira no original antes de enviar a proposta." />

      <div className={`${s.veredito} ${s[r.veredito.nivel]}`}>
        <span className={s.vereditoRotulo}>{ROTULO_VEREDITO[r.veredito.nivel]}</span>
        <p>{r.veredito.motivo}</p>
      </div>
      <p className={`notice info ${s.aviso}`} role="note">
        <strong>Resumo gerado por IA, pode ter erros.</strong> Confira prazos, valores e exigências no edital oficial antes de decidir. Não é assessoria
        jurídica nem consultoria.
      </p>

      <div className={s.bloco}>
        <h3>O que estão comprando</h3>
        <p>{r.objeto}</p>
        {!naoConsta(r.para_quem) && (
          <p className={s.para}>
            <b>Serve para:</b> {r.para_quem}
          </p>
        )}
      </div>

      <div className={s.bloco}>
        <h3>Números e condições</h3>
        <dl className={s.numeros}>
          {numeros.map(([rotulo, valor]) => (
            <div key={rotulo}>
              <dt>{rotulo}</dt>
              <dd className={naoConsta(valor) ? s.vazio : undefined}>{naoConsta(valor) ? "Não consta no edital" : valor}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className={s.bloco}>
        <h3>Tem alguma pegadinha?</h3>
        {pegadinhas.length ? (
          <ol className={s.pegadinhas}>
            {pegadinhas.map((p, i) => (
              <li key={i} className={s[p.severidade]}>
                <div className={s.pegTopo}>
                  <span className={s.sev}>{ROTULO_SEVERIDADE[p.severidade]}</span>
                  <strong>{p.titulo}</strong>
                </div>
                <p>{p.por_que_importa}</p>
                <p>
                  <b>O que fazer:</b> {p.o_que_fazer}
                </p>
                {!naoConsta(p.referencia) && !/^n[aã]o localizado/i.test(p.referencia) && <p className={s.ref}>Onde está: {p.referencia}</p>}
              </li>
            ))}
          </ol>
        ) : (
          <p>A IA não encontrou exigências fora do comum neste edital.</p>
        )}
      </div>

      {r.prazos.length > 0 && (
        <div className={s.bloco}>
          <h3>Datas do edital</h3>
          <ul className={s.datas}>
            {r.prazos.map((p, i) => (
              <li key={i}>
                <span className="num">{p.data}</span>
                <span>{p.evento}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {habilitacao.length > 0 && (
        <div className={s.bloco}>
          <h3>Documentos de habilitação</h3>
          <div className={s.habilitacao}>
            {habilitacao.map(([k, rotulo]) => (
              <div key={k}>
                <h4>{rotulo}</h4>
                <ul>
                  {r.habilitacao[k].map((x, i) => (
                    <li key={i}>{x}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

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
      <Cabecalho sub="A IA lê o edital e diz se vale olhar, as pegadinhas com o item de onde saíram, os números que importam e a lista de documentos." />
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
