import { STAR_FAVICON, applyFavicon } from './israel';

describe('applyFavicon', () => {
  it('switches between the star and the normal icon', () => {
    applyFavicon(document, true);
    const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')!;
    expect(link.getAttribute('href')).toBe(STAR_FAVICON);
    expect(link.type).toBe('image/svg+xml');
    applyFavicon(document, false);
    expect(link.getAttribute('href')).toBe('favicon.ico');
    expect(document.querySelectorAll('link[rel="icon"]').length).toBe(1);
  });
});
