'use client';
import { shareBadge } from '@/lib/badgeImage';
import { useData } from './Data';

/** "Print badge" for Bluetooth label printers driven by their own phone app (PeriPage and similar). */
export function PhonePrintButton({ name, company, className = 'sm' }: { name: string; company: string; className?: string }) {
  const { toast } = useData();
  return (
    <button className={className} onClick={async () => {
      const r = await shareBadge(name, company);
      if (r === 'saved') toast('Badge saved as a picture. Open the PeriPage app → Picture, choose it and print.');
    }}>Print badge (PeriPage)</button>
  );
}
