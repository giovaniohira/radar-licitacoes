import Link from "next/link";
import { Guia, Resposta, Tabela, guiaMetadata } from "../Guia";
import { guia } from "@/lib/guias";

const g = guia("documentos-de-habilitacao");
export const metadata = guiaMetadata(g);

const FAQ = [
  {
    q: "Todos os licitantes precisam enviar os documentos de habilitação?",
    a: "Em regra, não. Pela Lei 14.133/2021, os documentos de habilitação são exigidos apenas do licitante vencedor, salvo quando o edital coloca a habilitação antes do julgamento (art. 63, II).",
  },
  {
    q: "O edital pode pedir qualquer documento?",
    a: "Não. A lei lista o que pode ser exigido em cada grupo de habilitação (arts. 66 a 69), e exigências além disso podem ser impugnadas até 3 dias úteis antes da abertura (art. 164).",
  },
  {
    q: "Quais certidões vencem mais rápido?",
    a: "O Certificado de Regularidade do FGTS (CRF) costuma valer 30 dias. A certidão federal conjunta (Receita e PGFN) e a CNDT costumam valer 180 dias. Confira a validade impressa em cada uma.",
  },
];

export default function Page() {
  return (
    <Guia
      g={g}
      faq={FAQ}
      lead="Habilitação é a parte da licitação em que a empresa prova que pode ser contratada. A Lei 14.133/2021 divide os documentos em quatro grupos: jurídica, técnica, fiscal, social e trabalhista, e econômico-financeira (art. 62). O edital escolhe o que pedir dentro do que a lei permite."
      fontes={[
        { nome: "Lei 14.133/2021, arts. 62 a 70, Planalto", url: "https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2021/lei/l14133.htm" },
        { nome: "Certidão de regularidade fiscal federal (Receita e PGFN), gov.br", url: "https://www.gov.br/pt-br/servicos/emitir-certidao-de-regularidade-fiscal-perante-a-fazenda-nacional" },
        { nome: "Certificado de Regularidade do FGTS, Caixa", url: "https://consulta-crf.caixa.gov.br/consultacrf/pages/consultaEmpregador.jsf" },
        { nome: "Certidão Negativa de Débitos Trabalhistas, TST", url: "https://cndt-certidao.tst.jus.br/inicio.faces" },
      ]}
    >
      <h2>Quais documentos de habilitação a lei permite exigir?</h2>
      <Resposta>
        Quatro grupos: habilitação jurídica (quem é a empresa), técnica (se já fez algo parecido), fiscal, social e trabalhista (se está em dia com
        tributos, FGTS e Justiça do Trabalho) e econômico-financeira (se tem saúde financeira para cumprir o contrato).
      </Resposta>
      <Tabela>
        <thead>
          <tr>
            <th>Grupo</th>
            <th>Documentos usuais</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Jurídica (art. 66)</td>
            <td>Ato constitutivo (contrato social ou estatuto) e alterações, ou o registro do empresário individual ou do MEI.</td>
          </tr>
          <tr>
            <td>Fiscal, social e trabalhista (art. 68)</td>
            <td>
              Inscrição no CNPJ; inscrição estadual ou municipal, conforme a atividade; regularidade com as fazendas federal, estadual e municipal;
              regularidade do FGTS; regularidade trabalhista (CNDT); declaração de que não emprega menor em situação proibida.
            </td>
          </tr>
          <tr>
            <td>Econômico-financeira (art. 69)</td>
            <td>Balanço patrimonial e demonstrações contábeis dos 2 últimos exercícios sociais; certidão negativa de falência.</td>
          </tr>
          <tr>
            <td>Técnica (art. 67)</td>
            <td>Atestados de capacidade técnica de contratos anteriores; registro no conselho profissional (CREA, CRA etc.), quando a atividade exige.</td>
          </tr>
        </tbody>
      </Tabela>

      <h2>Onde emitir as certidões de regularidade?</h2>
      <Resposta>Quase todas são emitidas de graça na internet, com o CNPJ da empresa.</Resposta>
      <ul>
        <li>
          <strong>Federal (tributos federais e dívida ativa da União):</strong> certidão conjunta da Receita Federal e da PGFN, no gov.br.
        </li>
        <li>
          <strong>FGTS:</strong> Certificado de Regularidade do FGTS (CRF), no site da Caixa.
        </li>
        <li>
          <strong>Trabalhista:</strong> Certidão Negativa de Débitos Trabalhistas (CNDT), no site do TST.
        </li>
        <li>
          <strong>Estadual e municipal:</strong> no site da secretaria da fazenda do estado e da prefeitura da sede da empresa.
        </li>
        <li>
          <strong>Falência:</strong> no tribunal de justiça do estado da sede.
        </li>
      </ul>
      <p>
        A certidão positiva com efeitos de negativa (quando há débito parcelado ou suspenso) vale como prova de regularidade. Se a empresa é ME ou
        EPP, uma restrição fiscal ou trabalhista não a elimina na hora: ela pode regularizar depois de declarada vencedora. Veja{" "}
        <Link href="/guia/me-epp-em-licitacoes">os benefícios de ME e EPP</Link>.
      </p>

      <h2>Quando os documentos são pedidos?</h2>
      <Resposta>
        Depois do julgamento das propostas, e só da empresa vencedora, na ordem padrão da Lei 14.133/2021 (art. 17 e art. 63, II).
      </Resposta>
      <p>
        Antes disso, o edital pode pedir apenas uma declaração de que a empresa cumpre os requisitos de habilitação (art. 63, I). Quem declara e
        depois não comprova fica sujeito a sanções. No Compras.gov.br, quem tem cadastro no SICAF em dia pode usá-lo para comprovar parte da
        documentação.
      </p>

      <h2>Como não perder uma licitação por certidão vencida?</h2>
      <p>
        Mantenha uma pasta com todos os documentos e anote a validade de cada certidão. O CRF do FGTS é o que vence mais rápido. No Vencedital, a
        página Certidões guarda a validade de cada uma e avisa por e-mail antes de vencer, e o resumo do edital por IA lista os documentos que aquele
        edital pede.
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
