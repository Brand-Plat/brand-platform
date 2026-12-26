import type { Money } from './fields.ts';

// Money is an integer number of santim (BR-PRC-001: prices are whole birr).

export const birr = (amountMinor: number): Money => ({ amountMinor: Math.round(amountMinor), currency: 'ETB' });

/** "Br 2,355", or "Br 2,355.50" when there are santim. */
export function formatMoney(value: Money | number | null | undefined): string {
  if (value === null || value === undefined) return '–';
  const minor = typeof value === 'number' ? value : value.amountMinor;
  const whole = minor % 100 === 0;
  const amount = (Math.abs(minor) / 100).toLocaleString('en-US', {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${minor < 0 ? '−' : ''}Br ${amount}`;
}

/** "2,355" or "2355.50" typed by staff, as santim; null when it isn't an amount. */
export function parseBirr(typed: string): number | null {
  const clean = typed.replace(/[,\s]|^br/gi, '');
  if (!/^-?\d+(\.\d{1,2})?$/.test(clean)) return null;
  const [whole = '0', part = ''] = clean.replace('-', '').split('.');
  const minor = Number(whole) * 100 + Number(part.padEnd(2, '0') || 0);
  return clean.startsWith('-') ? -minor : minor;
}
