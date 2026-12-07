import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AutoUpdate } from '@/components/AutoUpdate';

// Every page needs live data and the Supabase keys, so render on request rather than at build time.
// This also lets test (preview) builds succeed without the production-only keys.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Delegate Boarding',
  description: 'Event check-in for Team Computers',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'Boarding', statusBarStyle: 'black-translucent' },
  icons: { icon: '/icons/icon-192.png', apple: '/icons/apple-touch-icon.png' },
};

export const viewport: Viewport = {
  width: 'device-width', initialScale: 1, viewportFit: 'cover',
  themeColor: [{ color: '#ffffff' }],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Lexend:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
      </head>
      <body>
        <AutoUpdate />
        {children}
        <script dangerouslySetInnerHTML={{ __html: "if('serviceWorker' in navigator){addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}))}" }} />
      </body>
    </html>
  );
}
