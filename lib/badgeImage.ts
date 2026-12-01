/**
 * Badge as a picture for PeriPage-style thermal printers (phone app share sheet, or direct from a laptop),
 * drawn at the printer's head width (384 px A6, 576 px A6+). Name larger and bold on top, company smaller and bold
 * below, centred, never clipped; compact height so a roll gives more badges.
 */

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

export function badgeCanvas(name: string, company: string, width = 384): HTMLCanvasElement {
  // Compact sticker: name on one line when it fits (two only for very long names), company on one line,
  // and the height follows the text instead of a fixed 4:3 shape, so little paper is wasted.
  const W = width, k = width / 384, PAD = Math.round(16 * k), maxW = W - PAD * 2;
  const probe = document.createElement('canvas').getContext('2d')!;
  const fit1 = (t: string, max: number, min: number) => { for (let s = max; s >= min; s -= 1) { const l = lines(probe, t, s, maxW, 1); if (l) return { size: s, lines: l }; } return null; };
  const n = fit1(name || ' ', Math.round(60 * k), Math.round(34 * k)) || fitBlock(probe, name || ' ', Math.round(44 * k), Math.round(22 * k), 2, maxW);
  const coMax = Math.min(Math.round(34 * k), n.size - Math.round(8 * k));
  const co = company ? (fit1(company, coMax, Math.round(18 * k)) || fitBlock(probe, company, coMax, Math.round(16 * k), 2, maxW)) : { size: 0, lines: [] as string[] };
  const nh = n.lines.length * n.size * 1.12, ch = co.lines.length * co.size * 1.18, gap = company ? Math.round(n.size * 0.3) : 0;
  const H = Math.ceil(PAD + nh + gap + ch + PAD);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  let y = PAD;
  ctx.fillStyle = '#000'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.font = `800 ${n.size}px Lexend, "Segoe UI", Arial, sans-serif`;
  for (const l of n.lines) { ctx.fillText(l, W / 2, y); y += n.size * 1.12; }
  y += gap;
  ctx.font = `700 ${co.size}px Lexend, "Segoe UI", Arial, sans-serif`;
  for (const l of co.lines) { ctx.fillText(l, W / 2, y); y += co.size * 1.18; }
  return c;
}

/** Hands the badge picture to the phone's share sheet (pick PeriPage); falls back to saving the picture. */
export async function shareBadge(name: string, company: string, width = 384): Promise<'shared' | 'saved' | 'cancelled'> {
  const blob: Blob = await new Promise((r) => badgeCanvas(name, company, width).toBlob((b) => r(b!), 'image/png'));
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
