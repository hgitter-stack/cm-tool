import { CARD_IMAGE_SW, registerCardImageCache } from './card-image-cache';

describe('registerCardImageCache', () => {
  it('registers the image service worker', async () => {
    const register = (url: string) => Promise.resolve(url);
    const calls: string[] = [];
    const nav = { serviceWorker: { register: (u: string) => (calls.push(u), register(u)) } } as unknown as Navigator;
    expect(await registerCardImageCache(nav)).toBe(true);
    expect(calls).toEqual([CARD_IMAGE_SW]);
  });

  it('returns false without service worker support or when registration fails', async () => {
    expect(await registerCardImageCache({} as Navigator)).toBe(false);
    const failing = { serviceWorker: { register: () => Promise.reject(new Error('insecure')) } } as unknown as Navigator;
    expect(await registerCardImageCache(failing)).toBe(false);
  });
});
