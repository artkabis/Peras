// The plan of the site for search engines, sitemap.xml: every page, with its
// translation. A site under a folder has no robots.txt to name it, so its
// address is given by hand, once, in Google Search Console.
import { address, served } from "../site.ts";
import { pagesOf } from "./data.ts";
import { homeWords } from "./words.ts";

/** Every page, by its address from the site's root, and its translation's. */
export function everyPage(): { at: string; en?: string; fr?: string }[] {
  const both = (en: string, fr: string) => [
    { at: en, en, fr },
    { at: fr, en, fr },
  ];
  const french = new Set(pagesOf("fr"));
  return [
    ...both("", "fr/"),
    ...pagesOf("en").flatMap((path) => {
      const en = `en/${served(path)}`;
      return french.has(path) ? both(en, `fr/${served(path)}`) : [{ at: en }];
    }),
    // One address for both languages: the page follows the reader's.
    ...homeWords.en.lab.list
      .filter((one) => one.id !== "try")
      .map((one) => ({ at: one.href.replace(/index\.html(\?.*)?$/, "") })),
  ];
}

export function sitemap(): string {
  const other = (lang: string, at: string): string =>
    `<xhtml:link rel="alternate" hreflang="${lang}" href="${address}${at}"/>`;
  const urls = everyPage().map(({ at, en, fr }) => {
    const pair = en === undefined || fr === undefined ? "" : other("en", en) + other("fr", fr);
    return `<url><loc>${address}${at}</loc>${pair}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join("\n")}
</urlset>
`;
}
