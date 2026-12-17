import { z } from "zod";
import { extractText, getDocumentProxy } from "unpdf";
import { ResumoError, ResumoSchema, SYSTEM_RESUMO, pedidoDeResumo, type Resumo, type UsoDeTokens } from "./summary-tipos";

/**
 * AI summaries with DeepSeek, an alternative to the Anthropic provider (RESUMO_PROVEDOR=deepseek). DeepSeek takes text
 * only, so the edital PDF is turned into text first; a scanned PDF (images only) cannot be summarized this way.
 */
export const DEEPSEEK_URL = "https://api.deepseek.com/chat/completions";
export const MODELO_DEEPSEEK = () => process.env.RESUMO_MODEL_DEEPSEEK ?? "deepseek-flash";

/** About 120k tokens: a long edital fits whole, and a runaway document cannot make one summary expensive. */
const MAX_CARACTERES = 400_000;
const MIN_CARACTERES = 300;

const SYSTEM = `${SYSTEM_RESUMO}

Responda somente com um objeto json que siga exatamente este json schema, sem texto fora do json:`;

/** "Média" or "Atenção" instead of "media"/"atencao": json_object mode does not enforce the schema's enums. */
const semAcento = (v: unknown) => (typeof v === "string" ? v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().replace(/\s+/g, "_") : v);
function normalizar(json: unknown): unknown {
  const r = json as { veredito?: { nivel?: unknown }; pegadinhas?: { severidade?: unknown }[] };
  if (r?.veredito) r.veredito.nivel = semAcento(r.veredito.nivel);
  if (Array.isArray(r?.pegadinhas)) for (const p of r.pegadinhas) if (p) p.severidade = semAcento(p.severidade);
  return json;
}

export async function extrairTexto(pdf: Buffer): Promise<string> {
  const doc = await getDocumentProxy(new Uint8Array(pdf));
  const { text } = await extractText(doc, { mergePages: true });
  const limpo = text.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (limpo.length < MIN_CARACTERES) {
    throw new ResumoError("O edital é um PDF digitalizado (sem texto); abra direto no PNCP.");
  }
  return limpo.slice(0, MAX_CARACTERES);
}

interface RespostaDeepSeek {
  model?: string;
  choices?: { message?: { content?: string | null }; finish_reason?: string }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_cache_hit_tokens?: number };
}

/** A reply that was cut, was not json or did not fit the schema: worth one more try. */
export class Incompleto extends ResumoError {
  constructor() {
    super("O resumo veio incompleto; tente de novo.");
  }
}

type Opcoes = { fetchImpl?: typeof fetch; apiKey?: string; modelo?: string };

/** Summarizes the edital text; a malformed reply is retried once (json_object mode does not enforce the schema). */
export async function resumirTexto(texto: string, opcoes: Opcoes = {}): Promise<{ resumo: Resumo; modelo: string; uso: UsoDeTokens }> {
  try {
    return await umaChamada(texto, opcoes);
  } catch (err) {
    if (!(err instanceof Incompleto)) throw err;
    return umaChamada(texto, opcoes);
  }
}

async function umaChamada(
  texto: string,
  { fetchImpl = fetch, apiKey = process.env.DEEPSEEK_API_KEY, modelo = MODELO_DEEPSEEK() }: Opcoes,
): Promise<{ resumo: Resumo; modelo: string; uso: UsoDeTokens }> {
  if (!apiKey) throw new ResumoError("Resumo por IA não configurado neste servidor.");
  const res = await fetchImpl(DEEPSEEK_URL, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: modelo,
      messages: [
        { role: "system", content: `${SYSTEM}\n${JSON.stringify(z.toJSONSchema(ResumoSchema))}` },
        { role: "user", content: `${pedidoDeResumo()}\n\n<edital>\n${texto}\n</edital>` },
      ],
      response_format: { type: "json_object" },
      // Thinking off: the summary is extraction, and the reasoning tokens would be billed as output for no gain.
      thinking: { type: "disabled" },
      max_tokens: 12000, // the v2 summary runs 2-5k tokens
    }),
    signal: AbortSignal.timeout(90_000), // with the one retry, the worst case stays under 3 min
  }).catch((err: unknown) => {
    // Network error or timeout: the page shows a message instead of "unexpected failure".
    console.error("DeepSeek:", err instanceof Error ? err.message : err);
    throw new ResumoError("O serviço de resumo está indisponível agora; tente mais tarde.");
  });
  if (!res.ok) throw new ResumoError(`O serviço de resumo está indisponível agora (HTTP ${res.status}); tente mais tarde.`);
  const corpo = (await res.json()) as RespostaDeepSeek;
  const escolha = corpo.choices?.[0];
  const conteudo = escolha?.message?.content?.trim();
  if (!conteudo || escolha?.finish_reason === "length") throw new Incompleto();
  let json: unknown;
  try {
    json = JSON.parse(conteudo);
  } catch {
    throw new Incompleto();
  }
  const validado = ResumoSchema.safeParse(normalizar(json));
  if (!validado.success) {
    console.error("DeepSeek: resumo fora do schema:", JSON.stringify(validado.error.issues.slice(0, 3)));
    throw new Incompleto();
  }
  return {
    resumo: validado.data,
    modelo: corpo.model ?? modelo,
    uso: { entrada: corpo.usage?.prompt_tokens ?? 0, saida: corpo.usage?.completion_tokens ?? 0 },
  };
}
