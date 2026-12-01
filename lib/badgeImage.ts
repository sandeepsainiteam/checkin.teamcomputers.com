/**
 * Badge as a picture for Bluetooth label printers that print through their own phone app (e.g. PeriPage).
 * 2" × 1.5" at 203 dpi = 406 × 305 px; PeriPage prints 384 px wide, so the picture is 384 × 288 (same 4:3 shape).
 * Same rules as the printed badge: name larger and bold on top, company smaller and bold below, centred, never clipped.
 */
const W = 384, H = 288, PAD = 18;

function lines(ctx: CanvasRenderingContext2D, text: string, size: number, maxW: number, maxLines: number): string[] | null {
  ctx.font = `800 ${size}px Lexend, "Segoe UI", Arial, sans-serif`;
  const words = text.trim().split(/\s+/);
  const out: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width <= maxW) { cur = next; continue; }
    if (!cur || ctx.measureText(w).width > maxW) return null; // a single word too wide: shrink
    out.push(cur); cur = w;
  }
  if (cur) out.push(cur);
  return out.length <= maxLines ? out : null;
}

function fitBlock(ctx: CanvasRenderingContext2D, text: string, max: number, min: number, maxLines: number, maxW: number) {
  for (let s = max; s >= min; s -= 1) {
    const l = lines(ctx, text, s, maxW, maxLines);
    if (l) return { size: s, lines: l };
  }
  return { size: min, lines: [text] };
}

export function badgeCanvas(name: string, company: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  const maxW = W - PAD * 2;
  const n = fitBlock(ctx, name || ' ', 64, 22, 2, maxW);
  const co = fitBlock(ctx, company || '', Math.min(36, n.size - 8), 16, 2, maxW);
  const nh = n.lines.length * n.size * 1.1, ch = company ? co.lines.length * co.size * 1.15 : 0, gap = company ? n.size * 0.35 : 0;
  let y = (H - (nh + gap + ch)) / 2;
  ctx.fillStyle = '#000'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.font = `800 ${n.size}px Lexend, "Segoe UI", Arial, sans-serif`;
  for (const l of n.lines) { ctx.fillText(l, W / 2, y); y += n.size * 1.1; }
  y += gap;
  ctx.font = `700 ${co.size}px Lexend, "Segoe UI", Arial, sans-serif`;
  for (const l of company ? co.lines : []) { ctx.fillText(l, W / 2, y); y += co.size * 1.15; }
  return c;
}

/** Hands the badge picture to the phone's share sheet (pick PeriPage); falls back to saving the picture. */
export async function shareBadge(name: string, company: string): Promise<'shared' | 'saved' | 'cancelled'> {
  const blob: Blob = await new Promise((r) => badgeCanvas(name, company).toBlob((b) => r(b!), 'image/png'));
  const file = new File([blob], `badge-${name.replace(/[^\w]+/g, '-').toLowerCase()}.png`, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title: `Badge: ${name}` }); return 'shared'; }
    catch (e) { if ((e as Error).name === 'AbortError') return 'cancelled'; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return 'saved';
}
