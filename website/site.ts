// What every page of the site shares: its address, its repository, and where a
// page of docs/ is served.

/** The site's address, for what must name it whole: a page's own address, its
 * translation's, the plan given to search engines. Links between pages stay
 * relative, so that the site works at any address. */
export const address = "https://artkabis.github.io/Peras/";
export const repository = "https://github.com/artkabis/Peras";
/** What tells Google Search Console that the site is its owner's: read on the
 * site's root alone, and public by nature. */
export const googleVerification = "NX8MpC9fK4NT-uuHnZNswhW5D7sfrm5wWhwCSqfBaX0";

/** The file a page of docs/<lang>/ is served as, from its path without `.md`:
 * the documentation's welcome page leaves `index.html` to the home page. */
export const served = (path: string): string => (path === "index" ? "docs.html" : `${path}.html`);
