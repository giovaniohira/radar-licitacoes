import { ImageResponse } from "next/og";
import { cacheLife } from "next/cache";
import { connection } from "next/server";
import { MARK } from "@/components/icons";
import { query } from "@/lib/db";
import { formatBRL, formatData, local, nome, tituloCurto } from "@/lib/format";
import { tituloEdital } from "@/lib/seo";

export const alt = "Edital de licitação no Vencedital: objeto, órgão, valor estimado e prazo da proposta";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

type Linha = { objeto: string; orgao: string; municipio: string | null; uf: string | null; modalidade: string | null; valor_estimado: string | null; encerramento: Date | null };

async function edital(id: string) {
  "use cache";
  cacheLife("days");
  return (
    await query<Linha>(`select objeto, orgao, municipio, uf, modalidade, valor_estimado, encerramento from editais where id = $1`, [id])
  )[0];
}

// Share card of one edital: what is bought, by whom, for how much and until when. Colors mirror globals.css (--ink, --brand).
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const e = await edital(decodeURIComponent((await params).id));
  const titulo = e ? tituloEdital(e.objeto, 110) : "Edital de licitação";
  const linha = e ? [tituloCurto(nome(e.orgao), 70), local(e.municipio, e.uf, e.orgao)].filter(Boolean).join(" · ") : "";
  const fatos = e
    ? [
        ["Valor estimado", formatBRL(e.valor_estimado)],
        ["Propostas até", e.encerramento ? formatData(e.encerramento) : "sem prazo"],
        ["Modalidade", e.modalidade ?? "—"],
      ]
    : [];
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "#0B0F14", color: "#FFFFFF" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 34, fontWeight: 700, letterSpacing: -1 }}>
            <svg width="44" height="44" viewBox="0 0 32 32">
              <path d={MARK.esquerda} fill="#FFFFFF" />
              <path d={MARK.direita} fill="#F97316" />
            </svg>
            vencedital
          </div>
          <div style={{ fontSize: 22, color: "#A4A9B1", letterSpacing: 2, textTransform: "uppercase" }}>{`Licitação${e?.uf ? ` · ${e.uf}` : ""}`}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: titulo.length > 70 ? 50 : 60, fontWeight: 700, lineHeight: 1.1, letterSpacing: -1.5 }}>{titulo}</div>
          {linha && <div style={{ fontSize: 28, color: "#FDBA74" }}>{linha}</div>}
        </div>
        <div style={{ display: "flex", gap: 48, borderTop: "1px solid rgba(255,255,255,0.15)", paddingTop: 28 }}>
          {fatos.map(([k, v]) => (
            <div key={k} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div style={{ fontSize: 20, color: "#A4A9B1" }}>{k}</div>
              <div style={{ fontSize: 30, fontWeight: 700 }}>{v}</div>
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
