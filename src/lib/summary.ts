import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { Pool } from "pg";
import { inflateRawSync } from "node:zlib";
import { Incompleto, extrairTexto, resumirTexto } from "./deepseek";
import { fetchArquivos, pickEdital, type EditalRow } from "./pncp";
import { RESUMO_VERSAO, ResumoError, ResumoSchema, SYSTEM_RESUMO, lerResumo, pedidoDeResumo, provedor, resumoConfigurado, type Resumo, type UsoDeTokens } from "./summary-tipos";

export { RESUMO_VERSAO, ResumoError, ResumoSchema, provedor, resumoConfigurado, type Resumo, type UsoDeTokens };

export const LIMITE_DIARIO = Number(process.env.RESUMO_LIMITE_DIARIO ?? 10);
const MAX_PDF_BYTES = 25 * 1024 * 1024;

export async function downloadPdf(url: string, fetchImpl: typeof fetch = fetch): Promise<Buffer> {
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new ResumoError(`Não foi possível baixar o edital (HTTP ${res.status}).`);
  const len = Number(res.headers.get("content-length") ?? 0);
  if (len > MAX_PDF_BYTES) throw new ResumoError("O edital tem mais de 25 MB; abra direto no PNCP.");
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_PDF_BYTES) throw new ResumoError("O edital tem mais de 25 MB; abra direto no PNCP.");
  const pdf = buf.subarray(0, 4).toString("latin1") === "PK\x03\x04" ? pdfDoZip(buf) : buf;
  if (pdf.subarray(0, 5).toString("latin1") !== "%PDF-") {
    throw new ResumoError("O documento principal não é um PDF (pode ser RAR ou DOC); abra direto no PNCP.");
  }
  return pdf;
}

/**
 * The edital PDF inside a ZIP: reads the central directory with zlib, no dependency. Picks the PDF whose name looks most
 * like the edital (not an annex). Encrypted entries and ZIP64 are not supported.
 */
export function pdfDoZip(zip: Buffer): Buffer {
  const eocd = zip.lastIndexOf(Buffer.from("PK\x05\x06", "latin1"));
  if (eocd < 0) throw new ResumoError("O ZIP do edital está corrompido; abra direto no PNCP.");
  const entradas: { nome: string; metodo: number; tamanho: number; local: number }[] = [];
  let p = zip.readUInt32LE(eocd + 16);
  for (let i = zip.readUInt16LE(eocd + 10); i > 0 && zip.readUInt32LE(p) === 0x02014b50; i--) {
    const flags = zip.readUInt16LE(p + 8);
    const n = zip.readUInt16LE(p + 28);
    const nome = zip.subarray(p + 46, p + 46 + n).toString(flags & 0x800 ? "utf8" : "latin1");
    if (!(flags & 1) && /\.pdf$/i.test(nome) && !nome.startsWith("__MACOSX")) {
      entradas.push({ nome, metodo: zip.readUInt16LE(p + 10), tamanho: zip.readUInt32LE(p + 20), local: zip.readUInt32LE(p + 42) });
    }
    p += 46 + n + zip.readUInt16LE(p + 30) + zip.readUInt16LE(p + 32);
  }
  const score = (nome: string) => {
    const t = nome.toLowerCase();
    return (/edital/.test(t) ? 2 : 0) + (/termo de refer|\btr\b/.test(t) ? 1 : 0) - (/anexo|planilha|tabela|errata|\bata\b|minuta|modelo/.test(t) ? 2 : 0);
  };
  const e = entradas.sort((a, b) => score(b.nome) - score(a.nome))[0];
  if (!e) throw new ResumoError("O ZIP do edital não tem PDF; abra direto no PNCP.");
  const inicio = e.local + 30 + zip.readUInt16LE(e.local + 26) + zip.readUInt16LE(e.local + 28);
  const dados = zip.subarray(inicio, inicio + e.tamanho);
  if (e.metodo === 0) return dados;
  if (e.metodo !== 8) throw new ResumoError("O ZIP do edital usa uma compressão não suportada; abra direto no PNCP.");
  try {
    return inflateRawSync(dados, { maxOutputLength: MAX_PDF_BYTES });
  } catch {
    throw new ResumoError("O PDF dentro do ZIP tem mais de 25 MB ou está corrompido; abra direto no PNCP.");
  }
}


export async function summarizePdf(pdf: Buffer, client?: Anthropic): Promise<{ resumo: Resumo; modelo: string; uso: UsoDeTokens }> {
  if (!client && provedor() === "deepseek") return resumirTexto(await extrairTexto(pdf));
  client ??= new Anthropic();
  const response = await client.beta.messages.parse({
    model: process.env.RESUMO_MODEL ?? "claude-opus-5-5",
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: betaZodOutputFormat(ResumoSchema) },
    system: SYSTEM_RESUMO,
    messages: [
      {
        role: "user",
        content: [
          { type: "document", source: { type: "base64", media_type: "application/pdf", data: pdf.toString("base64") } },
          { type: "text", text: pedidoDeResumo() },
        ],
      },
    ],
  });
  if (response.stop_reason === "refusal") throw new ResumoError("O modelo não conseguiu resumir este documento.");
  if (response.stop_reason === "max_tokens" || !response.parsed_output) {
    throw new ResumoError("O resumo veio incompleto; tente de novo.");
  }
  return {
    resumo: response.parsed_output,
    modelo: response.model,
    uso: { entrada: response.usage?.input_tokens ?? 0, saida: response.usage?.output_tokens ?? 0 },
  };
}

/** Downloads the edital, summarizes it and stores it (one summary per edital, shared by everyone). */
export async function gerarResumo(db: Pool, edital: EditalRow): Promise<{ dados: Resumo; documento: string; uso: UsoDeTokens; modelo: string }> {
  const arquivo = pickEdital(await fetchArquivos(edital));
  if (!arquivo) throw new ResumoError("Este edital não tem documentos publicados no PNCP.");
  const { resumo, modelo, uso } = await summarizePdf(await downloadPdf(arquivo.url));
  // Replaces a summary of an older version; two people generating the same edital at once just both write.
  await db.query(
    `insert into resumos (edital_id, documento, dados, modelo, versao) values ($1, $2, $3, $4, $5)
     on conflict (edital_id) do update set documento = excluded.documento, dados = excluded.dados, modelo = excluded.modelo,
       versao = excluded.versao, criado_em = now()`,
    [edital.id, arquivo.url, JSON.stringify(resumo), modelo, RESUMO_VERSAO],
  );
  return { dados: resumo, documento: arquivo.url, uso, modelo };
}

/**
 * Returns the cached summary (of the current version) or builds one. Counts against the user's daily quota only when Claude is called.
 */
export async function getOrCreateResumo(db: Pool, edital: EditalRow, userId: number) {
  const cached = await db.query<{ dados: Resumo; documento: string }>(`select dados, documento from resumos where edital_id = $1 and versao >= $2`, [
    edital.id,
    RESUMO_VERSAO,
  ]);
  const valido = cached.rows[0] && lerResumo(cached.rows[0].dados);
  if (valido) return { dados: valido, documento: cached.rows[0].documento };

  const uso = await db.query<{ total: number }>(
    `insert into resumo_uso (user_id) values ($1)
     on conflict (user_id, dia) do update set total = resumo_uso.total + 1
     returning total`,
    [userId],
  );
  if (uso.rows[0].total > LIMITE_DIARIO) {
    await db.query(`update resumo_uso set total = total - 1 where user_id = $1 and dia = current_date`, [userId]);
    throw new ResumoError(`Limite de ${LIMITE_DIARIO} resumos por dia atingido.`);
  }
  try {
    const { dados, documento } = await gerarResumo(db, edital);
    return { dados, documento };
  } catch (err) {
    // A malformed reply was paid for (twice, with the retry): it stays on the quota so it cannot be looped for free.
    if (!(err instanceof Incompleto)) await db.query(`update resumo_uso set total = total - 1 where user_id = $1 and dia = current_date`, [userId]);
    if (err instanceof ResumoError) throw err;
    if (err instanceof Anthropic.APIError) {
      console.error("Claude API", err.status, err.message);
      throw new ResumoError("O serviço de resumo está indisponível agora; tente mais tarde.");
    }
    throw err;
  }
}
