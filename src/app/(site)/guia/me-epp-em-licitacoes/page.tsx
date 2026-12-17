import Link from "next/link";
import { Guia, Resposta, Tabela, guiaMetadata } from "../Guia";
import { guia } from "@/lib/guias";

const g = guia("me-epp-em-licitacoes");
export const metadata = guiaMetadata(g);

const FAQ = [
  {
    q: "MEI tem os benefícios de ME em licitações?",
    a: "Sim. O MEI é uma microempresa para a LC 123/2006 e tem direito ao mesmo tratamento: disputas exclusivas, cota reservada, empate ficto e prazo extra para regularizar débitos fiscais.",
  },
  {
    q: "O que é o empate ficto?",
    a: "É quando a proposta de uma ME ou EPP fica até 10% acima da melhor proposta (5% no pregão). Nesse caso a lei considera empate, e a ME/EPP mais bem classificada pode cobrir o preço da primeira colocada.",
  },
  {
    q: "Débito ou restrição fiscal impede a ME/EPP?",
    a: "Não de imediato. A ME/EPP apresenta a documentação fiscal e trabalhista mesmo com restrição e, se for declarada vencedora, tem 5 dias úteis, prorrogáveis por igual período, para regularizar (art. 43, § 1º, da LC 123/2006). Certidão apenas vencida, sem débito, não é restrição: basta emitir uma nova antes de enviar.",
  },
  {
    q: "Toda licitação até R$ 80 mil é exclusiva para ME e EPP?",
    a: "É a regra para itens de até R$ 80 mil (art. 48, I), mas a lei permite exceções, por exemplo quando não há ao menos 3 fornecedores ME/EPP competitivos na região ou quando o tratamento diferenciado não é vantajoso (art. 49). O edital diz se a disputa é exclusiva.",
  },
];

export default function Page() {
  return (
    <Guia
      g={g}
      faq={FAQ}
      lead="Microempresas (ME), empresas de pequeno porte (EPP) e MEIs têm vantagens próprias em licitações, garantidas pela Lei Complementar 123/2006 e confirmadas pela Lei 14.133/2021: disputas só entre elas, cota reservada, desempate a seu favor e mais prazo para regularizar débitos fiscais."
      fontes={[
        { nome: "Lei Complementar 123/2006, arts. 3º e 42 a 49, Planalto", url: "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp123.htm" },
        { nome: "Lei 14.133/2021, art. 4º, Planalto", url: "https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2021/lei/l14133.htm" },
      ]}
    >
      <h2>Quem é ME e quem é EPP?</h2>
      <Resposta>
        Pela receita bruta anual: microempresa até R$ 360 mil; empresa de pequeno porte acima de R$ 360 mil e até R$ 4,8 milhões (art. 3º da LC
        123/2006).
      </Resposta>
      <p>
        O MEI é uma microempresa para esse fim, então tem os mesmos direitos. Na licitação, a empresa declara o enquadramento, e declarar algo falso
        sujeita a sanções.
      </p>

      <h2>Quais são os benefícios?</h2>
      <Tabela>
        <thead>
          <tr>
            <th>Benefício</th>
            <th>O que diz a lei</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Disputa exclusiva</td>
            <td>Itens de até R$ 80 mil devem ser disputados só por ME/EPP (art. 48, I).</td>
          </tr>
          <tr>
            <td>Cota reservada</td>
            <td>Na compra de bens divisíveis, o órgão deve reservar a ME/EPP uma cota de até 25% do objeto (art. 48, III).</td>
          </tr>
          <tr>
            <td>Subcontratação</td>
            <td>Em obras e serviços, o edital pode exigir que o vencedor subcontrate ME/EPP (art. 48, II).</td>
          </tr>
          <tr>
            <td>Empate ficto</td>
            <td>Proposta de ME/EPP até 10% acima da melhor (5% no pregão) conta como empate, e ela pode cobrir o preço (arts. 44 e 45).</td>
          </tr>
          <tr>
            <td>Regularização fiscal tardia</td>
            <td>Restrição fiscal ou trabalhista pode ser regularizada em 5 dias úteis, prorrogáveis por mais 5, depois de declarada vencedora (arts. 42 e 43).</td>
          </tr>
          <tr>
            <td>Prioridade local</td>
            <td>O edital pode dar prioridade a ME/EPP da cidade ou região, até 10% acima do melhor preço válido (art. 48, § 3º).</td>
          </tr>
        </tbody>
      </Tabela>

      <h2>Como funciona o empate ficto na prática?</h2>
      <Resposta>
        Se a melhor proposta é de uma empresa grande e a de uma ME/EPP está até 5% acima dela no pregão, a ME/EPP é chamada a oferecer um preço menor
        que o da primeira, em até 5 minutos depois do fim dos lances.
      </Resposta>
      <p>
        Exemplo: no pregão, a melhor oferta é R$ 100 mil, de uma empresa de médio porte. Uma EPP ofereceu R$ 104 mil, dentro dos 5%. Ela pode cobrir
        com, digamos, R$ 99,5 mil e passa a ser a primeira colocada. Se não cobrir, as outras ME/EPP dentro da faixa são chamadas, pela ordem.
      </p>

      <h2>Quando os benefícios não se aplicam?</h2>
      <Resposta>
        A Lei 14.133 limita os benefícios a itens de valor até o teto da EPP (R$ 4,8 milhões) e a empresas que, no ano, ainda não tenham contratos com
        o poder público acima desse teto (art. 4º, §§ 1º e 2º).
      </Resposta>
      <p>
        A LC 123 também dispensa a exclusividade e a cota quando não há pelo menos 3 fornecedores ME/EPP competitivos sediados na região, quando o
        tratamento diferenciado não é vantajoso para a administração ou nos casos de dispensa e inexigibilidade, com ressalvas (art. 49). Por isso, o que
        vale para cada disputa está escrito no edital.
      </p>

      <h2>Como achar as licitações exclusivas para ME e EPP?</h2>
      <p>
        O edital indica se o item é exclusivo ou se há cota reservada. No Vencedital, o resumo por IA do edital diz se a disputa é exclusiva para
        ME/EPP, e o alerta pode filtrar editais até R$ 80 mil. Para começar, veja{" "}
        <Link href="/guia/como-participar-de-licitacao">como participar de uma licitação</Link> e{" "}
        <Link href="/guia/documentos-de-habilitacao">quais documentos separar</Link>.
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
