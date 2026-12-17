import { Panorama, metadata, parametros } from "../Panorama";

export const generateStaticParams = () => parametros(false);
export const generateMetadata = ({ params }: PageProps<"/licitacoes/[uf]">) => metadata(params);

export default function Page({ params }: PageProps<"/licitacoes/[uf]">) {
  return <Panorama params={params} />;
}
