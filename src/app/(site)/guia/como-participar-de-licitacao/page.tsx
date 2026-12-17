import Link from "next/link";
import { Guia, Resposta, Tabela, guiaMetadata } from "../Guia";
import { guia } from "@/lib/guias";

const g = guia("como-participar-de-licitacao");
export const metadata = guiaMetadata(g);

const FAQ = [
  {
    q: "Preciso de CNPJ para participar de licitação?",
    a: "Na prática, sim para quase todas: a habilitação fiscal pede inscrição no CNPJ (ou CPF, no caso de pessoa física) e certidões de regularidade. MEI pode participar e tem os mesmos benefícios de microempresa.",
  },
  {
    q: "Quanto tempo tenho para preparar a proposta?",
    a: "Depende do objeto. Para compra de bens pelo menor preço, a lei exige no mínimo 8 dias úteis entre a publicação do edital e a data das propostas; para serviços comuns e obras comuns de engenharia, 10 dias úteis (art. 55 da Lei 14.133/2021).",
  },
  {
    q: "Posso questionar um edital?",
    a: "Sim. Qualquer pessoa pode impugnar o edital ou pedir esclarecimentos até 3 dias úteis antes da abertura do certame, e a resposta deve sair em até 3 dias úteis (art. 164).",
  },
  {
    q: "Quem perde a licitação pode recorrer?",
    a: "Pode. O licitante manifesta a intenção de recorrer logo após o ato, e tem 3 dias úteis para apresentar as razões do recurso (art. 165).",
  },
];

export default function Page() {
  return (
    <Guia
      g={g}
      faq={FAQ}
      lead="Para vender ao governo, a empresa encontra o edital, confere se cumpre as exigências, envia a proposta pela plataforma indicada e, se vencer, apresenta os documentos de habilitação. O roteiro abaixo segue a Lei 14.133/2021, a lei de licitações em vigor."
      fontes={[
        { nome: "Lei 14.133/2021 (Lei de Licitações e Contratos), Planalto", url: "https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2021/lei/l14133.htm" },
        { nome: "Lei Complementar 123/2006, Planalto", url: "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp123.htm" },
        { nome: "PNCP, Portal Nacional de Contratações Públicas", url: "https://pncp.gov.br" },
      ]}
    >
      <h2>Qual lei regula as licitações hoje?</h2>
      <Resposta>
        A Lei 14.133/2021. Desde 30 de dezembro de 2023, a Lei 8.666/1993, a Lei do Pregão (10.520/2002) e o RDC não podem mais ser usados para abrir
        novas licitações.
      </Resposta>
      <p>
        A lei vale para a União, os estados, o Distrito Federal e os municípios. Ela define as modalidades (pregão, concorrência, concurso, leilão e
        diálogo competitivo), os critérios de julgamento e a ordem das fases. Cada edital detalha as regras da sua disputa, por isso ele é sempre o
        documento que manda.
      </p>

      <h2>Passo 1: onde encontrar licitações?</h2>
      <Resposta>
        No <Link href="/guia/pncp-o-que-e">PNCP</Link>, o portal nacional onde a Lei 14.133 obriga os órgãos a divulgar editais e contratos. Cada edital
        indica a plataforma em que a disputa acontece.
      </Resposta>
      <p>
        O governo federal usa o Compras.gov.br. Estados e prefeituras usam portais próprios ou plataformas privadas, e o nome da plataforma está no
        edital. Como o PNCP reúne tudo, vale filtrar por estado e por palavras do seu ramo. No Vencedital você vê as{" "}
        <Link href="/licitacoes">licitações abertas por estado e setor</Link> e pode receber as novas por e-mail todo dia.
      </p>

      <h2>Passo 2: o que conferir no edital antes de decidir?</h2>
      <Resposta>Objeto, prazos, documentos de habilitação, exigências técnicas e se a disputa é exclusiva para ME/EPP.</Resposta>
      <ul>
        <li>
          <strong>Objeto e termo de referência:</strong> o que exatamente será comprado, quantidades, especificações e local de entrega.
        </li>
        <li>
          <strong>Datas:</strong> limite para propostas, sessão de disputa e prazo para impugnar.
        </li>
        <li>
          <strong>Habilitação:</strong> certidões, balanço, atestados de capacidade técnica. Veja a{" "}
          <Link href="/guia/documentos-de-habilitacao">lista de documentos de habilitação</Link>.
        </li>
        <li>
          <strong>Exigências que pesam:</strong> amostra, visita técnica, garantia, prazo de entrega, penalidades.
        </li>
        <li>
          <strong>Tratamento de ME/EPP:</strong> itens exclusivos até R$ 80 mil ou cota reservada. Veja{" "}
          <Link href="/guia/me-epp-em-licitacoes">os benefícios de ME e EPP</Link>.
        </li>
      </ul>

      <h2>Passo 3: como se cadastrar e enviar a proposta?</h2>
      <Resposta>
        Cadastre a empresa na plataforma indicada no edital e envie a proposta, com os documentos pedidos, até a data limite.
      </Resposta>
      <p>
        No Compras.gov.br, o cadastro de fornecedores é o SICAF. Em outras plataformas o cadastro é feito no próprio site. Em regra a disputa é
        eletrônica: a lei prefere a forma eletrônica, e a presencial precisa ser justificada (art. 17, § 2º).
      </p>
      <p>Prazos mínimos entre a divulgação do edital e a apresentação das propostas (art. 55):</p>
      <Tabela>
        <thead>
          <tr>
            <th>Objeto e critério</th>
            <th>Prazo mínimo</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Bens, menor preço ou maior desconto</td>
            <td>8 dias úteis</td>
          </tr>
          <tr>
            <td>Bens, demais critérios</td>
            <td>15 dias úteis</td>
          </tr>
          <tr>
            <td>Serviços comuns e obras e serviços comuns de engenharia, menor preço ou maior desconto</td>
            <td>10 dias úteis</td>
          </tr>
          <tr>
            <td>Serviços especiais e obras e serviços especiais de engenharia, menor preço ou maior desconto</td>
            <td>25 dias úteis</td>
          </tr>
        </tbody>
      </Tabela>

      <h2>Passo 4: como funciona a disputa?</h2>
      <Resposta>
        As propostas são classificadas pelo critério do edital (no pregão, o menor preço ou maior desconto), há uma fase de lances e o primeiro
        colocado passa para a análise da proposta e da habilitação.
      </Resposta>
      <p>
        A ordem padrão da lei é: preparação, divulgação do edital, propostas e lances, julgamento, habilitação, recursos e homologação (art. 17). A
        habilitação vem depois do julgamento, e os documentos completos são exigidos só do licitante vencedor (art. 63, II). Se a primeira colocada
        for desclassificada ou inabilitada, a próxima é chamada.
      </p>

      <h2>Passo 5: o que acontece depois de vencer?</h2>
      <Resposta>O resultado é homologado, a empresa é convocada para assinar o contrato (ou a ata de registro de preços) e passa a fornecer.</Resposta>
      <p>
        O edital pode exigir garantia contratual, em regra de até 5% do valor inicial do contrato, podendo chegar a 10% conforme a complexidade (art.
        98). A empresa escolhe a modalidade, como caução, seguro-garantia ou fiança bancária (art. 96). Em atas de registro de preços, o órgão compra
        conforme a necessidade, sem obrigação de adquirir toda a quantidade registrada.
      </p>

      <h2>Perguntas frequentes</h2>
      {FAQ.map((f) => (
        <div key={f.q}>
          <h3>{f.q}</h3>
          <p>{f.a}</p>
        </div>
      ))}
    </Guia>
  );
}
