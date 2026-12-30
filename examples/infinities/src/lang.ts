// The language of the page: the one its address asks for, `?lang=fr`, as the
// site's home page does; else French where the browser's main language is
// French, and English everywhere else (idea I099). Read as index.html reads it;
// Node, where the tests load the page's modules, has no address.

const asked =
  typeof location === "undefined" ? null : new URLSearchParams(location.search).get("lang");
export const french = asked === null ? /^fr(-|$)/i.test(navigator.language) : asked === "fr";
/** How numbers are written. */
export const locale = french ? "fr-FR" : "en-GB";
/** The one that is said. */
export const tr = (english: string, francais: string): string => (french ? francais : english);
