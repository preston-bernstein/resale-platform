export function formatCents(cents: number | null | undefined): string {
  if ((cents === null || cents === undefined)) return '—';
  const sign = cents < 0 ? '-' : '';
  return `${sign}$${(Math.abs(cents) / 100).toFixed(2)}`;
}

export function parseUsdToCents(raw: string): number | undefined {
  const cleaned = raw.replaceAll(/[^0-9.]/g, '').trim();
  if (!cleaned) return undefined;
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? Math.round(num * 100) : undefined;
}
