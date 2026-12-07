/**
 * Company facts shown in the delegate profile and on Approvals cards (India figures).
 * Add a company here as { match, revenueCr, employees, industry }. Names match on whole words.
 */
export type CompanyFacts = { name: string; revenueCr?: number; employees?: number; industry?: string };
const LIST: (CompanyFacts & { match: string[] })[] = [
  { name: 'Mphasis', match: ['mphasis'], revenueCr: 14230, employees: 30157, industry: 'IT services' },
  { name: 'LTIMindtree', match: ['ltimindtree', 'lti mindtree'], revenueCr: 38008, employees: 84307, industry: 'IT services' },
  { name: 'Subex', match: ['subex'], revenueCr: 286, employees: 731, industry: 'Telecom software' },
  { name: 'ScaleNetwork', match: ['scalenetwork', 'scale network'], industry: 'Consulting' },
];
const words = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;
export function companyFacts(company?: string | null): CompanyFacts | null {
  if (!company) return null;
  const w = words(company);
  return LIST.find((c) => c.match.some((m) => w.includes(` ${m} `))) || null;
}
const inr = (n: number) => new Intl.NumberFormat('en-IN').format(n);
export function factsLine(company?: string | null) {
  const f = companyFacts(company);
  if (!f) return 'Not looked up yet';
  return [f.revenueCr != null && `₹${inr(f.revenueCr)} Cr revenue`, f.employees != null && `${inr(f.employees)} employees`, f.industry].filter(Boolean).join(' · ');
}
export { inr };
