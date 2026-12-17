/** The guides, in reading order. Dates are ISO (YYYY-MM-DD): change `modificado` whenever a guide's text changes. */
export const GUIAS = [
  {
    slug: "como-participar-de-licitacao",
    titulo: "Como participar de uma licitação: o passo a passo pela Lei 14.133",
    curto: "Como participar de licitação",
    descricao: "Do cadastro à assinatura do contrato: onde achar editais, quais documentos separar, prazos e como funciona a disputa, com base na Lei 14.133/2021.",
    publicado: "2026-12-17",
    modificado: "2026-12-17",
  },
  {
    slug: "me-epp-em-licitacoes",
    titulo: "ME e EPP em licitações: os benefícios da LC 123/2006, explicados",
    curto: "ME e EPP em licitações",
    descricao: "Disputa exclusiva até R$ 80 mil, cota de até 25%, empate ficto e prazo extra para regularizar débitos fiscais: o que a LC 123/2006 garante a micro e pequenas empresas.",
    publicado: "2026-12-17",
    modificado: "2026-12-17",
  },
  {
    slug: "documentos-de-habilitacao",
    titulo: "Documentos de habilitação em licitações: a lista completa",
    curto: "Documentos de habilitação",
    descricao: "Habilitação jurídica, fiscal, social e trabalhista, econômico-financeira e técnica: o que a Lei 14.133/2021 permite exigir e onde emitir cada certidão.",
    publicado: "2026-12-17",
    modificado: "2026-12-17",
  },
  {
    slug: "pncp-o-que-e",
    titulo: "PNCP: o que é o Portal Nacional de Contratações Públicas e como usar",
    curto: "O que é o PNCP",
    descricao: "O que o PNCP publica, quem é obrigado a usar, por que algumas prefeituras ainda não aparecem e como achar editais do seu ramo sem abrir o portal todo dia.",
    publicado: "2026-12-17",
    modificado: "2026-12-17",
  },
] as const;

export type Guia = (typeof GUIAS)[number];
export const guia = (slug: Guia["slug"]) => GUIAS.find((g) => g.slug === slug)!;
