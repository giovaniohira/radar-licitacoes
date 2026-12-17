import { Panorama, metadata, parametros } from "../../Panorama";

export const generateStaticParams = () => parametros(true);
export const generateMetadata = ({ params }: PageProps<"/licitacoes/[uf]/[setor]">) => metadata(params);

export default function Page({ params }: PageProps<"/licitacoes/[uf]/[setor]">) {
  return <Panorama params={params} />;
}
