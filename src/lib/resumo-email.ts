import type { Pool } from "pg";
import type { EditalRow } from "./pncp";
import { gerarResumo } from "./summary";
import {
  RESUMO_VERSAO,
  ROTULO_VEREDITO,
  lerResumo,
  pegadinhasOrdenadas,
  type Resumo,
  type Severidade,
} from "./summary-tipos";

/**
 * The AI summary inside the 7h e-mail: the three open editais with the nearest deadline that still leaves time to
 * bid get a short block. The 06h job writes the summaries (shared cache by edital, so one that already exists costs
 * nothing); the 7h send only reads them. Summaries made here never count against a user's daily quota: they count
 * against one global daily cap instead (resumo_job_uso).
 */
export const EDITAIS_COM_RESUMO = 3;
export const DIAS_MINIMOS = 3;

/** Global cap of new summaries per day for the job. 0 turns the feature off. */
export const tetoDiario = () => {
  const n = Number(process.env.RESUMO_EMAIL_TETO_DIARIO ?? 100);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 100;
};

/** The editais of one e-mail that get a summary block: deadline at least 3 days away, nearest first, at most three. */
export function escolherParaResumo<
  T extends { id: string; encerramento: Date | string | null },
>(editais: T[], now = new Date(), n = EDITAIS_COM_RESUMO): T[] {
  const minimo = now.getTime() + DIAS_MINIMOS * 86_400_000;
  const vistos = new Set<string>();
  return editais
    .filter(
      (e) =>
        e.encerramento &&
        new Date(e.encerramento).getTime() >= minimo &&
        !vistos.has(e.id) &&
        !!vistos.add(e.id),
    )
    .sort(
      (a, b) =>
        new Date(a.encerramento!).getTime() -
        new Date(b.encerramento!).getTime(),
    )
    .slice(0, n);
}

export interface BlocoResumo {
  objeto: string;
  prazo: string | null;
  meEpp: string;
  veredito: {
    rotulo: string;
    motivo: string;
    nivel: Resumo["veredito"]["nivel"];
  };
  /** The two most severe pegadinhas. */
  atencao: { severidade: Severidade; texto: string }[];
}

/** Cuts at a whole sentence when one fits, else at a whole word, with "…" only in the second case. */
const curto = (s: string, max: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const corte = t.slice(0, max);
  const frase = Math.max(corte.lastIndexOf(". "), corte.lastIndexOf("; "));
  if (frase > max * 0.5) return corte.slice(0, frase + 1);
  const palavra = corte.lastIndexOf(" ");
  return `${(palavra > max * 0.5 ? corte.slice(0, palavra) : corte.slice(0, max - 1)).replace(/[\s,;:.]+$/, "")}…`;
};

/** The first sentence, so the block stays one line of what is being bought. */
const primeiraFrase = (s: string, max: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  const fim = t.search(/[.!?](\s|$)/);
  return curto(fim > 20 ? t.slice(0, fim + 1) : t, max);
};

/**
 * How much an event looks like "the date that decides whether you can bid": the bid limit, then the opening or session.
 * Starts ("início do envio"), questions, challenges and proposal validity are dates too, but not that one.
 */
const pesoDoPrazo = (evento: string) => {
  const e = evento.toLowerCase();
  let p = 0;
  if (
    /proposta/.test(e) &&
    /limite|encerra|at[eé]|prazo final|recebimento/.test(e)
  )
    p += 3;
  if (/sess[aã]o|abertura|disputa|lances/.test(e)) p += 2;
  if (/in[ií]cio|credenciamento|cadastr/.test(e)) p -= 3;
  if (/esclarecimento|impugna|validade|vig[eê]ncia/.test(e)) p -= 2;
  return p;
};

/** What the e-mail shows from a full summary: verdict, object, main deadline, ME/EPP, the two most severe pegadinhas. */
export function blocoDoResumo(r: Resumo): BlocoResumo {
  const prazos = r.prazos ?? [];
  const principal = prazos.reduce<(typeof prazos)[number] | undefined>(
    (melhor, p) =>
      !melhor || pesoDoPrazo(p.evento) > pesoDoPrazo(melhor.evento)
        ? p
        : melhor,
    undefined,
  );
  return {
    objeto: primeiraFrase(r.objeto, 220),
    prazo: principal
      ? `${curto(principal.evento, 60)}: ${curto(principal.data, 40)}`
      : null,
    meEpp: r.exclusivo_me_epp
      ? "reservada ou com cota para ME/EPP"
      : "ampla concorrência",
    veredito: {
      nivel: r.veredito.nivel,
      rotulo: ROTULO_VEREDITO[r.veredito.nivel],
      motivo: curto(r.veredito.motivo, 200),
    },
    atencao: pegadinhasOrdenadas(r)
      .slice(0, 2)
      .map((p) => ({
        severidade: p.severidade,
        texto: curto(
          `${p.titulo.replace(/[.\s]+$/, "")}: ${p.por_que_importa}`,
          190,
        ),
      })),
  };
}

/** Takes one slot of today's global cap; false when the cap is reached (the slot is given back). */
export async function reservarVaga(
  db: Pool,
  teto = tetoDiario(),
): Promise<boolean> {
  if (teto <= 0) return false;
  const { rows } = await db.query<{ total: number }>(
    `insert into resumo_job_uso (dia, total) values (current_date, 1)
     on conflict (dia) do update set total = resumo_job_uso.total + 1
     returning total`,
  );
  if (rows[0].total > teto) {
    await liberarVaga(db);
    return false;
  }
  return true;
}

export const liberarVaga = (db: Pool) =>
  db.query(
    `update resumo_job_uso set total = greatest(total - 1, 0) where dia = current_date`,
  );

type Gerar = typeof gerarResumo;

/**
 * The summary of an edital for the e-mail: the cached one, or a new one while the daily cap allows.
 * Returns null (never throws) when it cannot be had: cap reached, no PDF, ZIP or too large, Claude down.
 */
export async function resumoParaEmail(
  db: Pool,
  edital: EditalRow,
  {
    teto = tetoDiario(),
    gerar = gerarResumo,
  }: { teto?: number; gerar?: Gerar } = {},
): Promise<Resumo | null> {
  const cached = await db.query<{ dados: Resumo }>(
    `select dados from resumos where edital_id = $1 and versao >= $2`,
    [edital.id, RESUMO_VERSAO],
  );
  const valido = cached.rows[0] && lerResumo(cached.rows[0].dados);
  if (valido) return valido;
  if (!(await reservarVaga(db, teto))) return null;
  try {
    return (await gerar(db, edital)).dados;
  } catch (err) {
    await liberarVaga(db);
    console.error(
      `resumo do e-mail: edital ${edital.id}:`,
      err instanceof Error ? err.message : err,
    );
    return null;
  }
}

/** Cached summaries for these editais, by id. */
export async function resumosDoCache(
  db: Pool,
  ids: string[],
): Promise<Map<string, Resumo>> {
  if (!ids.length) return new Map();
  const { rows } = await db.query<{ edital_id: string; dados: Resumo }>(
    `select edital_id, dados from resumos where edital_id = any($1::text[]) and versao >= $2`,
    [ids, RESUMO_VERSAO],
  );
  return new Map(
    rows.flatMap((r) => {
      const dados = lerResumo(r.dados);
      return dados ? [[r.edital_id, dados] as const] : [];
    }),
  );
}
