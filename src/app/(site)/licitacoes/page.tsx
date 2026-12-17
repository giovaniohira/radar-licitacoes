import { Panorama, metadata } from "./Panorama";

export const generateMetadata = () => metadata(Promise.resolve({}));

export default function Page() {
  return <Panorama params={Promise.resolve({})} />;
}
