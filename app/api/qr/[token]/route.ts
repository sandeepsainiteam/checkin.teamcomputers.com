import QRCode from 'qrcode';
import { supabaseAdmin } from '@/lib/supabase/server';

export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { data } = await supabaseAdmin().from('delegates').select('qr,status').eq('token', token).maybeSingle();
  if (!data?.qr || data.status !== 'approved') return new Response('Not found', { status: 404 });
  const png = await QRCode.toBuffer(data.qr, { margin: 2, width: 600, errorCorrectionLevel: 'M' });
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=3600' } });
}
