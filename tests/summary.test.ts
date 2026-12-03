import type Anthropic from "@anthropic-ai/sdk";
import { deflateRawSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import { downloadPdf, ResumoError, summarizePdf, type Resumo } from "@/lib/summary";

const resumo: Resumo = {
  objeto: "Compra de notebooks",
  valor_estimado: "R$ 100.000,00",
  prazos: [{ evento: "Sessão pública", data: "29/10/2026 09:00" }],
  exigencias_habilitacao: ["CND federal"],
  exclusivo_me_epp: true,
  garantia: "não exige",
  criterio_julgamento: "Menor preço por item",
  local_entrega_execucao: "Sede da prefeitura",
  pontos_de_atencao: ["Amostra em 3 dias úteis"],
};

/** A minimal deflated ZIP, enough for pdfDoZip (CRC left at 0: the reader does not check it). */
function fazerZip(arquivos: Record<string, string>): Buffer {
  const locais: Buffer[] = [];
  const centrais: Buffer[] = [];
  let offset = 0;
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    const n = Buffer.from(nome);
    const dados = deflateRawSync(Buffer.from(conteudo));
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(dados.length, 18);
    local.writeUInt16LE(n.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(dados.length, 20);
    central.writeUInt16LE(n.length, 28);
    central.writeUInt32LE(offset, 42);
    locais.push(local, n, dados);
    centrais.push(central, n);
    offset += 30 + n.length + dados.length;
  }
  const cd = Buffer.concat(centrais);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(Object.keys(arquivos).length, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locais, cd, eocd]);
}

function fakeClient(response: object) {
  const parse = vi.fn().mockResolvedValue(response);
  return { client: { beta: { messages: { parse } } } as unknown as Anthropic, parse };
}

describe("summarizePdf", () => {
  it("sends the PDF as a base64 document with structured output and fallbacks", async () => {
    const { client, parse } = fakeClient({ stop_reason: "end_turn", parsed_output: resumo, model: "claude-opus-5-5" });
    const out = await summarizePdf(Buffer.from("%PDF-1.7 teste"), client);
    expect(out).toEqual({ resumo, modelo: "claude-opus-5-5", uso: { entrada: 0, saida: 0 } });

    const req = parse.mock.calls[0][0];
    expect(req.model).toBe("claude-opus-5-5");
    expect(req.fallbacks).toBe("default");
    expect(req.betas).toContain("server-side-fallback-2026-07-01");
    expect(req.output_config.format.type).toBe("json_schema");
    expect(req.messages[0].content[0]).toMatchObject({
      type: "document",
      source: { type: "base64", media_type: "application/pdf", data: Buffer.from("%PDF-1.7 teste").toString("base64") },
    });
  });

  it("surfaces refusals and truncation as user-facing errors", async () => {
    await expect(summarizePdf(Buffer.from("%PDF-"), fakeClient({ stop_reason: "refusal", parsed_output: null }).client)).rejects.toBeInstanceOf(ResumoError);
    await expect(summarizePdf(Buffer.from("%PDF-"), fakeClient({ stop_reason: "max_tokens", parsed_output: null }).client)).rejects.toThrow("incompleto");
  });
});

describe("downloadPdf", () => {
  it("accepts PDFs", async () => {
    const f = vi.fn().mockResolvedValue(new Response("%PDF-1.4 ...", { status: 200 }));
    await expect(downloadPdf("http://x", f)).resolves.toBeInstanceOf(Buffer);
  });
  it("takes the edital PDF out of a ZIP, skipping annexes", async () => {
    const zip = fazerZip({ "Anexo I - Planilha.pdf": "%PDF-anexo", "EDITAL PE 12-2026.pdf": "%PDF-edital", "leia.txt": "x" });
    const f = vi.fn().mockResolvedValue(new Response(new Uint8Array(zip), { status: 200 }));
    expect((await downloadPdf("http://x", f)).toString()).toBe("%PDF-edital");
  });
  it("rejects ZIPs without a PDF, DOCs and oversized files", async () => {
    const semPdf = vi.fn().mockResolvedValue(new Response(new Uint8Array(fazerZip({ "edital.docx": "x" })), { status: 200 }));
    await expect(downloadPdf("http://x", semPdf)).rejects.toThrow("não tem PDF");
    const doc = vi.fn().mockResolvedValue(new Response("ÐÏ\u0011à...", { status: 200 }));
    await expect(downloadPdf("http://x", doc)).rejects.toThrow("não é um PDF");
    const big = vi.fn().mockResolvedValue(new Response("%PDF-", { status: 200, headers: { "content-length": String(30 * 1024 * 1024) } }));
    await expect(downloadPdf("http://x", big)).rejects.toThrow("25 MB");
  });
});
