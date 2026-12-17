import type { Metadata } from "next";
import { frase, tituloCurto } from "./format";

/** The edital's object as a short title. PNCP objects sometimes start with a stray dash or bullet, which would head the title. */
export function tituloEdital(objeto: string, max: number): string {
  return tituloCurto(frase(objeto).replace(/^[\s\-–—•:;,.]+/, ""), max);
}

/**
 * Title, description, canonical and the share tags of a public page. A page's `openGraph` replaces the root
 * layout's whole object (Next merges metadata shallowly), so locale, site name and the default image are
 * repeated here. A route with its own opengraph-image file passes `imagemPropria` so Next links that one.
 */
export function metadados(title: string, description: string, path: string, imagemPropria = false): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      locale: "pt_BR",
      siteName: "Vencedital",
      url: path,
      title,
      description,
      ...(!imagemPropria && { images: [{ url: "/opengraph-image", width: 1200, height: 630 }] }),
    },
    twitter: { card: "summary_large_image", title, description },
  };
}
