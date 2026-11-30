/**
 * Badge layout for a 2" × 1.5" label at 203 dpi (406 × 305 dots).
 * Name on top, larger and bold; company below, smaller and bold; both centred.
 * Long text is wrapped to at most two lines and shrunk until it fits, never clipped.
 */
export const LABEL = { w: 406, h: 305, margin: 16 } as const;

// Zebra font 0 (CG Triumvirate Bold Condensed) is roughly 0.5–0.56 × height wide per character.
const CHAR_W = 0.56;

function wrap(text: string, maxChars: number): string[] | null {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if (w.length > maxChars) return null; // a single word too wide → shrink further
    const next = cur ? `${cur} ${w}` : w;
    if (next.length <= maxChars) cur = next;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Largest height (dots) at which `text` fits in `maxLines` lines of `width` dots. */
export function fitText(text: string, width: number, maxH: number, minH: number, maxLines: number) {
  for (let h = maxH; h >= minH; h -= 2) {
    const lines = wrap(text || ' ', Math.floor(width / (h * CHAR_W)));
    if (lines && lines.length <= maxLines) return { h, lines };
  }
  // Last resort: hard-break characters at the minimum size so nothing is ever clipped off the label.
  const per = Math.floor(width / (minH * CHAR_W));
  const lines: string[] = [];
  for (let i = 0; i < text.length && lines.length < maxLines; i += per) lines.push(text.slice(i, i + per));
  return { h: minH, lines };
}

export function badgeLayout(name: string, company: string) {
  const width = LABEL.w - LABEL.margin * 2;
  const n = fitText(name, width, 64, 22, 2);
  const c = fitText(company, width, Math.min(40, n.h - 10), 16, 2);
  const lh = (h: number) => Math.round(h * 1.08);
  const gap = Math.round(n.h * 0.28);
  const total = n.lines.length * lh(n.h) + gap + c.lines.length * lh(c.h);
  const y0 = Math.max(LABEL.margin, Math.round((LABEL.h - total) / 2));
  return { name: n, company: c, lh, gap, y0, width };
}

const zesc = (s: string) => s.replace(/[\^~\\]/g, ' ');

export function badgeZpl(name: string, company: string) {
  const L = badgeLayout(name, company);
  const yC = L.y0 + L.name.lines.length * L.lh(L.name.h) + L.gap;
  const block = (y: number, h: number, lines: string[]) =>
    `^FO${LABEL.margin},${y}^A0N,${h},${h}^FB${L.width},${lines.length},${L.lh(h) - h},C,0^FD${lines.map(zesc).join('\\&')}^FS`;
  return [
    '^XA', '^CI28', `^PW${LABEL.w}`, `^LL${LABEL.h}`, '^LH0,0',
    block(L.y0, L.name.h, L.name.lines),
    block(yC, L.company.h, L.company.lines),
    '^PQ1', '^XZ',
  ].join('\n');
}
