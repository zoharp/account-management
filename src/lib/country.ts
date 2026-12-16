/**
 * Country names for the ISO codes traceability records on deck views (offline DB-IP lookup,
 * trace `deck_analytics._country`). Client-safe. Accepts a list or a comma-separated string;
 * returns '' when there is nothing, so callers can show "—".
 */
export function countryNames(codes: string[] | string | null | undefined): string {
  const list = (Array.isArray(codes) ? codes : String(codes ?? '').split(','))
    .map((c) => c.trim().toUpperCase())
    .filter((c) => /^[A-Z]{2}$/.test(c));
  if (list.length === 0) return '';
  let dn: Intl.DisplayNames | null = null;
  try { dn = new Intl.DisplayNames(['en'], { type: 'region' }); } catch { /* old runtime: show codes */ }
  return [...new Set(list)]
    .map((c) => { try { return dn?.of(c) || c; } catch { return c; } })
    .sort()
    .join(', ');
}
