import { z } from "zod";

/**
 * Shape version of the summaries stored in `resumos.versao`. Rows of an older version are regenerated the next time
 * someone opens them (bump it whenever ResumoSchema changes in a way old rows cannot be read with).
 */
export const RESUMO_VERSAO = 2;

const NC = "Escreva 'não consta' quando o edital não trouxer a informação.";

export const SEVERIDADES = ["alta", "media", "baixa"] as const;

// Shared by the Anthropic and DeepSeek providers (kept apart so neither imports the other).
export const ResumoSchema = z.object({
  veredito: z
    .object({
      nivel: z
        .enum(["vale_olhar", "atencao", "provavelmente_nao"])
        .describe("vale_olhar: exigências comuns, uma pequena empresa do ramo consegue disputar. atencao: dá para disputar, mas há exigências que pesam e precisam ser checadas antes. provavelmente_nao: há barreira forte para pequena empresa (atestado ou capital alto, garantia pesada, prazo inviável, estrutura grande)."),
      motivo: z.string().describe("Uma frase curta e concreta com o porquê, citando a exigência ou número decisivo."),
    })
    .describe("Recomendação para uma pequena empresa do ramo decidir se vale abrir o edital."),
  objeto: z.string().describe("O que está sendo contratado, em 1-2 frases simples, com quantidades principais."),
  para_quem: z.string().describe("Que tipo de empresa consegue atender: ramo/atividade, porte e estrutura necessária (equipe, frota, registro em conselho)."),
  valor_estimado: z.string().describe(`Valor estimado total e, se houver, por lote ou item principal, como no edital. ${NC} Se for sigiloso, diga 'sigiloso'.`),
  modalidade_disputa: z.string().describe(`Modalidade e modo de disputa (aberto, aberto e fechado, fechado), e se é registro de preços. ${NC}`),
  criterio_julgamento: z.string().describe(`Critério de julgamento e se é por item, lote ou global. ${NC}`),
  sessao_publica: z.string().describe(`Data e hora da sessão pública/abertura das propostas (dd/mm/aaaa hh:mm) e onde (plataforma ou endereço). ${NC}`),
  prazos: z
    .array(z.object({ evento: z.string(), data: z.string() }))
    .describe("Datas do edital: limite de propostas, sessão, impugnação, esclarecimentos, amostra, visita técnica. Só as que constam."),
  prazo_entrega_execucao: z.string().describe(`Prazo para entregar ou executar após o pedido/ordem de serviço, e a vigência do contrato ou da ata. ${NC}`),
  local_entrega_execucao: z.string().describe(`Onde entregar ou executar (cidade, endereço, quantos locais). ${NC}`),
  pagamento: z.string().describe(`Prazo de pagamento após a nota fiscal/atesto e se há reajuste. ${NC}`),
  exclusivo_me_epp: z.boolean().describe("true se a participação é exclusiva para ME/EPP ou há cota reservada para ME/EPP."),
  participacao_me_epp: z.string().describe("Explique: exclusiva ME/EPP, cota reservada (qual %/itens), ou ampla concorrência; e se consórcio e subcontratação são permitidos."),
  garantia: z.string().describe("Garantia de proposta e garantia contratual (percentual e valor quando houver); 'não exige' se o edital disser que não exige; 'não consta' se não falar."),
  habilitacao: z
    .object({
      juridica: z.array(z.string()),
      fiscal_trabalhista: z.array(z.string()),
      tecnica: z.array(z.string()).describe("Atestados com quantitativo mínimo (% e quantidade), registro em conselho (CREA, CRQ, CRF...), responsável técnico, licenças, alvarás."),
      economica: z.array(z.string()).describe("Balanço, índices (LG, SG, LC) com valor mínimo, capital social ou patrimônio líquido mínimo (% e valor), certidão de falência."),
    })
    .describe("Documentos de habilitação, um por item, curtos e concretos, como uma checklist. Lista vazia quando o edital não pede nada daquele grupo."),
  pegadinhas: z
    .array(
      z.object({
        severidade: z.enum(SEVERIDADES).describe("alta: pode eliminar ou dar prejuízo sério. media: custa dinheiro ou tempo e precisa de preparo. baixa: detalhe para não esquecer."),
        titulo: z.string().describe("A armadilha em poucas palavras."),
        por_que_importa: z.string().describe("O impacto concreto para uma pequena empresa, com o número do edital (prazo, %, valor, distância)."),
        referencia: z.string().describe("Onde está: item/cláusula/anexo do edital e, se possível, um trecho literal curto entre aspas. 'não localizado' se não souber o item."),
        o_que_fazer: z.string().describe("Ação prática: o que preparar, perguntar ou conferir antes de decidir."),
      }),
    )
    .describe("Riscos e armadilhas reais deste edital, da mais grave para a mais leve. Só o que está no texto."),
});

export type Resumo = z.infer<typeof ResumoSchema>;
export type Pegadinha = Resumo["pegadinhas"][number];
export type Severidade = (typeof SEVERIDADES)[number];

export const ROTULO_VEREDITO: Record<Resumo["veredito"]["nivel"], string> = {
  vale_olhar: "Vale olhar",
  atencao: "Atenção",
  provavelmente_nao: "Provavelmente não",
};

export const ROTULO_SEVERIDADE: Record<Severidade, string> = { alta: "Alta", media: "Média", baixa: "Baixa" };

/** A stored summary, re-validated on read: a row that no longer fits the schema counts as missing (and is regenerated). */
export const lerResumo = (dados: unknown): Resumo | null => {
  const r = ResumoSchema.safeParse(dados);
  return r.success ? r.data : null;
};

/** Pegadinhas from the most to the least severe, keeping the model's order within one severity. */
export const pegadinhasOrdenadas = (r: Pick<Resumo, "pegadinhas">): Pegadinha[] =>
  [...(r.pegadinhas ?? [])].sort((a, b) => SEVERIDADES.indexOf(a.severidade) - SEVERIDADES.indexOf(b.severidade));

/** All habilitação documents in one list (checklist seed), group by group. */
export const itensDeHabilitacao = (r: Pick<Resumo, "habilitacao">): string[] => {
  const h = r.habilitacao;
  return h ? [...h.juridica, ...h.fiscal_trabalhista, ...h.tecnica, ...h.economica].filter((x) => x.trim()) : [];
};

export const SYSTEM_RESUMO = `Você é um consultor sênior de licitações públicas brasileiras (Lei 14.133/2021, LC 123/2006) que assessora pequenas empresas.
Sua tarefa: ler o edital e entregar ao dono de uma micro ou pequena empresa tudo o que ele precisa para decidir em 2 minutos se vale disputar, e o que preparar.

Regras:
- Use só o que está no documento. Nunca invente número, data, item ou exigência. Se algo não está no texto, escreva "não consta".
- Seja concreto: números, percentuais, quantidades, datas (dd/mm/aaaa hh:mm), cidades. Nada de frases genéricas como "atentar às exigências do edital" ou "verificar documentação".
- Contas suas (ex.: 10% de R$ 500.000,00 = R$ 50.000,00) são bem-vindas, mas nunca atribua ao edital um número que ele não traz. Confira a coerência: não escreva "4 dias" se as datas dão 13.
- Português claro, sem juridiquês. Frases curtas.
- Os campos de números e condições (valor_estimado, modalidade_disputa, criterio_julgamento, sessao_publica, prazo_entrega_execucao, local_entrega_execucao, pagamento, garantia, participacao_me_epp) aparecem em cartões pequenos: no máximo 30 palavras cada, só o essencial. Detalhe, divergência e risco vão nas pegadinhas.
- Na habilitação, um documento por item, como uma checklist. Na técnica, traga o quantitativo mínimo dos atestados (ex.: "Atestado de fornecimento de no mínimo 50% de cada item"). Na econômica, traga índices e capital/patrimônio mínimo com valor. Não repita a mesma certidão em dois grupos.

Pegadinhas: procure ativamente as armadilhas clássicas e liste só as que aparecem neste edital, cada uma com o número concreto e onde está:
prazo de entrega ou execução curto; amostra ou prova de conceito (prazo para apresentar); visita técnica obrigatória; atestado com quantitativo alto; garantia de proposta ou contratual; marca, modelo ou certificação exigida; ME/EPP (cota versus exclusividade; ausência de benefício); local de entrega distante ou vários locais; entregas parceladas sob demanda sem quantidade garantida (registro de preços); pagamento demorado; multas e sanções altas; vigência longa sem reajuste; subcontratação vedada; consórcio vedado; registro em conselho; carta de solidariedade do fabricante; ICMS, frete, instalação ou montagem incluídos no preço; exigência de estrutura local (escritório, depósito); prazo para assinar o contrato curto; equipe técnica mínima; documentos que precisam de firma reconhecida ou original.
Inconsistências do próprio edital (valores ou critérios divergentes entre partes, datas que já passaram ou parecem erro de digitação) também são pegadinhas: aponte e sugira pedir esclarecimento.
Se o documento for só um aviso ou extrato, sem as regras do edital, diga isso no veredito e não invente o resto.
Severidade: "alta" só para o que pode eliminar a empresa ou inviabilizar o contrato (atestado ou capital que ela talvez não tenha, amostra com prazo curto, local obrigatório, garantia pesada, pagamento condicionado); normalmente no máximo 3. Multa de 0,5% a 30% e impedimento de licitar são o padrão da Lei 14.133 (art. 156): só cite multa se fugir disso (ex.: multa diária alta) e, mesmo assim, como "media".
Nas listas de habilitação, não escreva itens "não consta"; se o edital remete a habilitação a um anexo que não está no texto, diga isso em um único item.
Não liste como pegadinha o que é rotina em toda licitação (certidões negativas comuns, declarações padrão). Prefira 3 a 8 pegadinhas boas a muitas fracas. Ordene da mais grave para a mais leve.

Veredito: "vale_olhar" quando as exigências são comuns para uma pequena empresa do ramo; "atencao" quando dá para disputar mas algo pesa e precisa ser checado; "provavelmente_nao" quando há barreira forte para pequena empresa. Não use "atencao" como resposta padrão: se nada foge do comum para o ramo, é "vale_olhar"; se há uma barreira que a maioria das pequenas empresas do ramo não supera (raio de distância, estrutura ou frota grande, atestado ou capital alto para o porte), é "provavelmente_nao". O motivo cita a exigência ou o número decisivo.`;

/** The user turn: today's date lets the model flag dates already past or that look like typos. */
export const pedidoDeResumo = (hoje = new Date()) =>
  `Hoje é ${hoje.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}. Analise este edital e preencha o json.`;

export class ResumoError extends Error {}

export interface UsoDeTokens {
  entrada: number;
  saida: number;
}

/** Which AI provider writes the summaries: Anthropic (default, reads the PDF itself) or DeepSeek (reads the PDF's text). */
export const provedor = () => (process.env.RESUMO_PROVEDOR === "deepseek" ? "deepseek" : "anthropic");

/** True when the chosen provider has its key, so the feature can be offered. */
export const resumoConfigurado = () => (provedor() === "deepseek" ? !!process.env.DEEPSEEK_API_KEY : !!process.env.ANTHROPIC_API_KEY);
