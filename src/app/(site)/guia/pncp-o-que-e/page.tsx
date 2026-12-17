import Link from "next/link";
import { Guia, Resposta, guiaMetadata } from "../Guia";
import { guia } from "@/lib/guias";

const g = guia("pncp-o-que-e");
export const metadata = guiaMetadata(g);

const FAQ = [
  {
    q: "O PNCP é o lugar onde a licitação acontece?",
    a: "Não. O PNCP divulga os editais, atas e contratos. A disputa (propostas e lances) acontece na plataforma indicada no edital, como o Compras.gov.br ou o portal escolhido pelo estado ou município.",
  },
  {
    q: "Todas as licitações do Brasil estão no PNCP?",
    a: "Ainda não. Municípios com até 20 mil habitantes têm até 2027 para cumprir as regras de divulgação em sítio oficial (art. 176 da Lei 14.133/2021) e, até lá, podem publicar no diário oficial. Alguns órgãos também atrasam a publicação.",
  },
  {
    q: "Preciso de cadastro para consultar o PNCP?",
    a: "Não. A consulta de editais, atas e contratos no PNCP é pública e gratuita.",
  },
];

export default function Page() {
  return (
    <Guia
      g={g}
      faq={FAQ}
      lead="O PNCP (Portal Nacional de Contratações Públicas) é o site oficial, criado pela Lei 14.133/2021, onde órgãos federais, estaduais e municipais divulgam editais, atas de registro de preços e contratos. Ele reúne num só lugar as compras públicas do país, e qualquer pessoa pode consultar."
      fontes={[
        { nome: "PNCP, Portal Nacional de Contratações Públicas", url: "https://pncp.gov.br" },
        { nome: "Lei 14.133/2021, arts. 54, 94, 174 e 176, Planalto", url: "https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2021/lei/l14133.htm" },
      ]}
    >
      <h2>O que é o PNCP?</h2>
      <Resposta>
        É o sítio eletrônico oficial de divulgação das contratações públicas, instituído pelo art. 174 da Lei 14.133/2021, no endereço pncp.gov.br.
      </Resposta>
      <p>
        O portal é gerido pelo Comitê Gestor da Rede Nacional de Contratações Públicas e vale para todos os entes: União, estados, Distrito Federal e
        municípios. Ele não substitui as plataformas de disputa; ele concentra a publicidade.
      </p>

      <h2>O que é publicado no PNCP?</h2>
      <Resposta>Planos anuais de contratação, editais e avisos de licitação, atas de registro de preços, contratos e seus aditivos.</Resposta>
      <ul>
        <li>
          <strong>Editais:</strong> a lei exige a divulgação do edital e seus anexos no PNCP (art. 54).
        </li>
        <li>
          <strong>Contratos:</strong> a divulgação no PNCP é condição para o contrato valer (art. 94), por isso é ali que se vê quem venceu e por
          quanto.
        </li>
        <li>
          <strong>Dispensas e inexigibilidades:</strong> as contratações diretas também são divulgadas.
        </li>
      </ul>

      <h2>Por que algumas licitações não aparecem no PNCP?</h2>
      <Resposta>
        Porque municípios com até 20 mil habitantes têm um prazo de transição de 6 anos, contado de abril de 2021, para cumprir as regras de
        divulgação em sítio oficial (art. 176).
      </Resposta>
      <p>
        Enquanto não adotam o PNCP, esses municípios publicam as informações no diário oficial (o extrato é admitido) e deixam os documentos à
        disposição na repartição. Por isso, quem vende para prefeituras pequenas ainda
        precisa acompanhar o diário oficial da cidade ou do estado.
      </p>

      <h2>Como achar licitações do meu ramo no PNCP?</h2>
      <Resposta>
        Pela busca do portal, filtrando por palavras do objeto, estado e situação. O trabalho é repetir a busca todo dia, porque editais novos entram
        a toda hora.
      </Resposta>
      <p>
        Dicas: use as palavras que os órgãos escrevem nos editais (por exemplo, &quot;gêneros alimentícios&quot; e &quot;merenda escolar&quot;, e não
        só &quot;comida&quot;), filtre só as abertas e leia o objeto completo, porque o título costuma ser genérico.
      </p>
      <p>
        O Vencedital faz essa busca por você: lê o PNCP todo dia, separa os editais do seu ramo e dos seus estados e envia às 7h por e-mail. Você
        também pode ver as <Link href="/licitacoes">licitações abertas por estado e setor</Link> ou usar o <Link href="/buscar">buscador</Link>, sem
        cadastro.
      </p>

      <h2>Como ver quem venceu uma licitação?</h2>
      <p>
        Pelos contratos publicados no PNCP: cada contrato traz o fornecedor, o valor e a data de assinatura. Uma licitação pode ter vários vencedores,
        um por item ou lote, então confira os contratos ou atas ligados àquela compra. No Vencedital, a página de cada órgão mostra os fornecedores
        que mais vendem para ele, com base nesses contratos.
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
