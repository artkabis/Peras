// The language of the page: French where the browser's main language is
// French, English everywhere else (idea I099).

export const french = /^fr(-|$)/i.test(navigator.language);
/** How numbers are written. */
export const locale = french ? "fr-FR" : "en-GB";
/** The one that is said. */
export const tr = (english: string, francais: string): string => (french ? francais : english);
