/**
 * Delegate level from designation:
 *   CXO       – C-suite / Chief …, GM, VP (and SVP/EVP), President, MD, Founder, Owner, Chairman, Executive Director
 *   Head      – Head of …, Director, AVP, AGM/DGM (assistant/deputy GM), Senior Manager
 *   Manager   – Manager, Deputy/Assistant Manager, Lead
 *   Executive – everything below
 * Order matters: "Assistant General Manager" must match Head before "General Manager" matches CXO.
 */
export const LEVELS = ['CXO', 'Head', 'Manager', 'Executive'] as const;
export type Level = (typeof LEVELS)[number];

export function autoLevel(designation?: string | null): Level | '' {
  const t = ` ${String(designation || '').toLowerCase().replace(/[.,/&()-]/g, ' ').replace(/\s+/g, ' ').trim()} `;
  if (!t.trim()) return '';
  const has = (re: RegExp) => re.test(t);
  if (has(/ (assistant|asst|deputy|dy|associate) (general manager|gm|vice president|vp) /) || has(/ (avp|agm|dgm) /)) return 'Head';
  if (has(/ c[a-z]{1,3}o /) || has(/ chief /) || has(/ (gm|vp|svp|evp|md|cxo) /) || has(/ general manager /) || has(/ vice president /)
    || has(/ president /) || has(/ managing director /) || has(/ executive director /) || has(/ (co )?founder /) || has(/ owner /)
    || has(/ chairman /) || has(/ chairperson /)) return 'CXO';
  if (has(/ head /) || has(/ director /) || has(/ (senior|sr) manager /)) return 'Head';
  if (has(/ manager /) || has(/ lead /)) return 'Manager';
  return 'Executive';
}

export const levelOf = (d: { designation?: string | null; level_override?: string | null }): Level | 'Not given' =>
  (d.level_override as Level) || autoLevel(d.designation) || 'Not given';
