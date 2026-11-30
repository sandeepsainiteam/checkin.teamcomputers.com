import { DataProvider } from '@/components/Data';
import { Shell } from '@/components/Shell';

export default function OrgLayout({ children }: { children: React.ReactNode }) {
  return <DataProvider><Shell>{children}</Shell></DataProvider>;
}
