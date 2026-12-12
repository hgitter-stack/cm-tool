/** Israel design of the hidden Yiddish mode: flag blue, Star of David favicon. Styles live in styles/_israel.scss. */
export const IL_BLUE = '#0038b8';

/** Star of David on white, as a data URL for <link rel="icon">. */
export const STAR_FAVICON =
  'data:image/svg+xml,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#fff"/>` +
      `<g fill="none" stroke="${IL_BLUE}" stroke-width="5" stroke-linejoin="round">` +
      `<path d="M32 8 52.8 44H11.2z"/><path d="M32 56 11.2 20h41.6z"/></g></svg>`,
  );
const DEFAULT_FAVICON = 'favicon.ico';

/** Shows the star as favicon in the Israel design and the normal icon otherwise. */
export function applyFavicon(doc: Document, israel: boolean): void {
  let link = doc.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!link) {
    link = doc.createElement('link');
    link.rel = 'icon';
    doc.head.appendChild(link);
  }
  const href = israel ? STAR_FAVICON : DEFAULT_FAVICON;
  if (link.getAttribute('href') !== href) {
    link.setAttribute('href', href);
    link.type = israel ? 'image/svg+xml' : 'image/x-icon';
  }
}
