export const CARD_IMAGE_SW = '/card-image-sw.js';

/**
 * Registers the service worker that stores card images after the first download
 * (see public/card-image-sw.js). Where service workers are unavailable images load
 * straight from YGOPRODeck, i.e. only the browser's HTTP cache applies.
 */
export async function registerCardImageCache(nav: Navigator = navigator): Promise<boolean> {
  if (!('serviceWorker' in nav)) return false;
  try {
    await nav.serviceWorker.register(CARD_IMAGE_SW);
    return true;
  } catch {
    return false;
  }
}
