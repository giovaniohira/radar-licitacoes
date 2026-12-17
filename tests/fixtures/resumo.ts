import type { Resumo } from "@/lib/summary-tipos";

/** A complete v2 summary for tests; override what the test cares about. */
export const umResumo = (o: Partial<Resumo> = {}): Resumo => ({
  veredito: { nivel: "atencao", motivo: "Exige amostra em 3 dias úteis." },
  objeto: "Aquisição de 40 notebooks para a secretaria. Entrega em 30 dias.",
  para_quem: "Revendas de informática.",
  valor_estimado: "R$ 200.000,00",
  modalidade_disputa: "Pregão eletrônico, modo aberto",
  criterio_julgamento: "menor preço",
  sessao_publica: "02/12/2026 10:00, Compras.gov.br",
  prazos: [
    { evento: "Sessão pública", data: "02/12/2026 10:00" },
    { evento: "Limite de propostas", data: "02/12/2026 09:00" },
  ],
  prazo_entrega_execucao: "30 dias após o empenho",
  local_entrega_execucao: "Curitiba/PR",
  pagamento: "30 dias após o atesto",
  exclusivo_me_epp: true,
  participacao_me_epp: "Exclusiva ME/EPP",
  garantia: "não exige",
  habilitacao: { juridica: ["Contrato social"], fiscal_trabalhista: ["CND federal"], tecnica: ["Atestado de 50% do item"], economica: [] },
  pegadinhas: [
    { severidade: "baixa", titulo: "Multa de 10% por atraso", por_que_importa: "Atraso custa caro.", referencia: "item 20", o_que_fazer: "Planeje a entrega." },
    { severidade: "alta", titulo: "Amostra em 3 dias úteis", por_que_importa: "Sem amostra, desclassifica.", referencia: "item 8.2", o_que_fazer: "Tenha a amostra pronta." },
    { severidade: "media", titulo: "Visita técnica obrigatória", por_que_importa: "Exige ir até o local.", referencia: "item 9", o_que_fazer: "Agende a visita." },
  ],
  ...o,
});
