// Checks the badge layout: everything fits inside the 2" × 1.5" label, the name is larger than the company,
// and no line is wider than the printable width. Run: npm run test:zpl
import { badgeLayout, badgeZpl, LABEL } from '../lib/zpl.ts';

const cases: [string, string][] = [
  ['Ritu Sharma', 'Example Ltd'],
  ['Siddharth Rajagopalan-Venkataraman', 'Himalaya Precision Engineering & Manufacturing'],
  ['A', 'B'],
  ['Dr. Venkatanarasimharajuvaripeta Subramaniam', 'Team Computers Pvt Ltd'],
  ['Mohammed Abdul Rahman Siddiqui Khan', 'Indian Institute of Technology Delhi'],
];
let fail = 0;
for (const [n, c] of cases) {
  const L = badgeLayout(n, c);
  const lh = L.lh;
  const height = L.name.lines.length * lh(L.name.h) + L.gap + L.company.lines.length * lh(L.company.h);
  const widest = (lines: string[], h: number) => Math.max(...lines.map((l) => l.length * h * 0.56));
  const ok = L.y0 + height <= LABEL.h - 8 && L.name.h > L.company.h && L.name.lines.length <= 2 && L.company.lines.length <= 2
    && widest(L.name.lines, L.name.h) <= L.width + 1 && widest(L.company.lines, L.company.h) <= L.width + 1
    && L.name.lines.join(' ').replace(/\s/g, '').length >= n.replace(/\s/g, '').length;
  if (!ok) fail++;
  console.log(ok ? 'ok  ' : 'FAIL', `name ${L.name.h}px ×${L.name.lines.length}  company ${L.company.h}px ×${L.company.lines.length}  height ${height}/${LABEL.h}  —`, n);
}
console.log('\n' + badgeZpl('Ritu Sharma', 'Example Ltd'));
process.exit(fail ? 1 : 0);
