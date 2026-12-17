// Runs the DeepSeek summary on a few real open editais of different modalidades and prints the result, to judge the
// prompt by eye against the PDF. Writes nothing to the database. The PDF text is cached in --cache (default
// .resumo-cache/) so re-running after a prompt change only pays for the API call.
//
//   npx tsx --env-file=.env.local scripts/testar-resumo.ts [--ids=id1,id2] [--n=6] [--cache=dir] [--so-texto]
import { mkdirSync, readFileSync, existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { closePool, pool } from "../src/lib/db";
import { extrairTexto, resumirTexto } from "../src/lib/deepseek";
import { fetchArquivos, pickEdital, type EditalRow } from "../src/lib/pncp";
import { downloadPdf } from "../src/lib/summary";

const arg = (nome: string) => process.argv.find((a) => a.startsWith(`--${nome}=`))?.split("=").slice(1).join("=");
const CACHE = arg("cache") ?? ".resumo-cache";
const N = Number(arg("n") ?? 6);
// DeepSeek V4 Flash list price, US$ per million tokens (cache miss in, out). Only for the printed estimate.
const PRECO = { entrada: 0.27, saida: 1.1 };

/** One open edital per kind, so the prompt is judged on goods, works, services and a direct purchase. */
const TIPOS: { nome: string; where: string }[] = [
  { nome: "pregão bens", where: `modalidade ilike 'Pregão - Eletr%' and objeto ~* '(aquisi|compra)'` },
  { nome: "obra concorrência", where: `modalidade ilike 'Concorr%' and objeto ~* '(obra|pavimenta|constru|reforma)'` },
  { nome: "serviço pregão", where: `modalidade ilike 'Pregão%' and objeto ~* '(presta[cç][aã]o de servi|servi[cç]os? de)'` },
  { nome: "dispensa", where: `modalidade = 'Dispensa'` },
  { nome: "serviço engenharia", where: `modalidade ilike 'Concorr%' and objeto ~* 'servi[cç]os? de engenharia'` },
  { nome: "pregão saúde", where: `modalidade ilike 'Pregão%' and objeto ~* '(medicament|hospitalar)'` },
];

async function textoDe(e: EditalRow): Promise<string> {
  const f = join(CACHE, `${e.id.replace(/[^\w-]/g, "_")}.txt`);
  if (existsSync(f)) return readFileSync(f, "utf8");
  const arquivo = pickEdital(await fetchArquivos(e));
  if (!arquivo) throw new Error("sem documento");
  const texto = await extrairTexto(await downloadPdf(arquivo.url));
  writeFileSync(f, texto);
  return texto;
}

async function main() {
  mkdirSync(CACHE, { recursive: true });
  const db = pool();
  const escolhidos: { tipo: string; e: EditalRow; texto: string }[] = [];
  const ids = arg("ids")?.split(",");
  if (ids) {
    for (const id of ids) {
      const e = (await db.query<EditalRow>(`select * from editais where id = $1`, [id])).rows[0];
      if (e) escolhidos.push({ tipo: e.modalidade ?? "", e, texto: await textoDe(e) });
    }
  } else {
    for (const t of TIPOS.slice(0, N)) {
      const { rows } = await db.query<EditalRow>(`select * from editais where encerramento > now() + interval '3 days' and ${t.where} order by random() limit 8`);
      for (const e of rows) {
        try {
          escolhidos.push({ tipo: t.nome, e, texto: await textoDe(e) });
          break;
        } catch (err) {
          console.log(`pulei ${e.id}: ${err instanceof Error ? err.message : err}`);
        }
      }
    }
  }
  let usd = 0;
  for (const { tipo, e, texto } of escolhidos) {
    console.log(`\n=== ${tipo} · ${e.id} · ${texto.length} caracteres\n${e.objeto.slice(0, 200)}`);
    if (process.argv.includes("--so-texto")) continue;
    const t = Date.now();
    try {
      const { resumo, uso } = await resumirTexto(texto);
      const custo = (uso.entrada * PRECO.entrada + uso.saida * PRECO.saida) / 1e6;
      usd += custo;
      writeFileSync(join(CACHE, `${e.id.replace(/[^\w-]/g, "_")}.json`), JSON.stringify(resumo, null, 2));
      console.log(JSON.stringify(resumo, null, 1));
      console.log(`in=${uso.entrada} out=${uso.saida} ${((Date.now() - t) / 1000).toFixed(0)}s US$ ${custo.toFixed(4)}`);
    } catch (err) {
      console.log(`FALHOU: ${err instanceof Error ? err.message : err}`);
    }
  }
  console.log(`\n${escolhidos.length} editais, ~US$ ${usd.toFixed(3)}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(closePool);
