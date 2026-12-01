// npm run test:level — checks the designation → level rules.
import { autoLevel } from '../lib/level.ts';
const T: Record<string, string[]> = {
  CXO: ['CEO', 'Chief Executive Officer', 'CTO', 'CIO', 'CFO', 'COO', 'CISO', 'CDO', 'CMO', 'CHRO', 'Chief Digital Officer', 'GM', 'General Manager', 'Sr. General Manager', 'GM - IT', 'VP', 'Vice President', 'VP Technology', 'SVP Sales', 'EVP', 'President', 'Managing Director', 'MD', 'Founder & CEO', 'Co-Founder', 'Owner', 'Chairman', 'Executive Director', 'CXO', 'Group CIO'],
  Head: ['Head of IT', 'IT Head', 'Head - Infrastructure', 'Director', 'Director IT', 'Senior Director', 'AVP', 'Assistant Vice President', 'AVP - IT', 'AGM', 'DGM', 'Deputy General Manager', 'Asst. General Manager', 'Senior Manager', 'Sr. Manager IT', 'Sr Manager'],
  Manager: ['Manager', 'IT Manager', 'Deputy Manager', 'Assistant Manager', 'Asst. Manager', 'Project Manager', 'Team Lead', 'Tech Lead', 'Manager - Procurement'],
  Executive: ['Executive', 'Senior Executive', 'Sr. Executive', 'Engineer', 'Software Engineer', 'Analyst', 'Officer', 'Associate', 'Consultant', 'Coordinator', 'Specialist', 'Administrator', 'Executive Assistant', 'Intern'],
};
let bad = 0, n = 0;
for (const [want, list] of Object.entries(T)) for (const d of list) { n++; const got = autoLevel(d); if (got !== want) { bad++; console.log('MISMATCH', d, '->', got, 'expected', want); } }
console.log(`${n} designations, ${bad} mismatches`);
process.exit(bad ? 1 : 0);
