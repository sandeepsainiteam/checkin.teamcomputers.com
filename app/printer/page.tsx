'use client';
import { useState } from 'react';
import { Logo } from '@/components/Brand';
import { PeriPageCard, PeriPagePrintButton } from '@/components/PeriPage';

/** Printer check: connect the PeriPage from this laptop and print any badge. No sign-in, no event data. */
export default function PrinterPage() {
  const [name, setName] = useState('Rajesh Kumar');
  const [company, setCompany] = useState('Team Computers');
  return (
    <main className="band" style={{ maxWidth: 560, margin: '0 auto', padding: '16px 16px 40px' }}>
      <Logo height={34} />
      <h1 style={{ margin: '14px 0 4px' }}>Badge printer check</h1>
      <p className="small" style={{ marginTop: 0 }}>Use Chrome or Edge on the laptop. Turn the PeriPage on, click Connect PeriPage and pick it from the list.</p>
      <PeriPageCard />
      <label className="f"><span>Name</span><input value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="f"><span>Company</span><input value={company} onChange={(e) => setCompany(e.target.value)} /></label>
      <PeriPagePrintButton name={name} company={company} />
    </main>
  );
}
