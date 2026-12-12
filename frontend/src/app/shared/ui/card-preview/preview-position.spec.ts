import { PREVIEW_W, previewPosition } from './preview-position';

describe('previewPosition', () => {
  const row = (left: number, right: number) => ({ left, right, top: 300, height: 50 }) as DOMRect;
  beforeEach(() => Object.assign(window, { innerWidth: 1280, innerHeight: 800 }));

  it('goes right of the row left to right, left of it when there is no room', () => {
    expect(previewPosition(row(300, 700), false).left).toBe(712);
    expect(previewPosition(row(300, 1200), false).left).toBe(300 - PREVIEW_W - 12);
  });

  it('goes left of the row right to left, so it stays off the sidebar', () => {
    expect(previewPosition(row(300, 700), true).left).toBe(300 - PREVIEW_W - 12);
    expect(previewPosition(row(100, 700), true).left).toBe(712);
  });
});
