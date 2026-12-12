export const PREVIEW_W = 240;
export const PREVIEW_H = 350;
const GAP = 12;
const EDGE = 8;

/**
 * Where the big card image goes beside a hovered row, inside the viewport.
 * Left to right it prefers the right side; right to left (Yiddish, sidebar on the right) the left side,
 * so the image never covers the sidebar.
 */
export function previewPosition(r: DOMRect, rtl = document.documentElement.dir === 'rtl'): { top: number; left: number } {
  const after = r.right + GAP;
  const before = r.left - PREVIEW_W - GAP;
  const fitsAfter = after + PREVIEW_W <= innerWidth;
  const fitsBefore = before >= EDGE;
  const left = rtl ? (fitsBefore ? before : fitsAfter ? after : EDGE) : fitsAfter ? after : Math.max(EDGE, before);
  const top = Math.min(Math.max(EDGE, r.top + r.height / 2 - PREVIEW_H / 2), innerHeight - PREVIEW_H - EDGE);
  return { top, left };
}
