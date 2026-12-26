const ZONE = 'Africa/Addis_Ababa';
const format = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, ...options });

const DAY = format({ weekday: 'short', day: 'numeric', month: 'short' });
const LONG_DAY = format({ day: 'numeric', month: 'long', year: 'numeric' });
const TIME = format({ hour: '2-digit', minute: '2-digit' });
const WEEKDAY = format({ weekday: 'short' });

/** "Tue 29 Dec" */
export const dayOf = (at: string | Date) => DAY.format(new Date(at)).replace(',', '');
/** "29 December 2026" */
export const longDayOf = (at: string | Date) => LONG_DAY.format(new Date(at));
/** "Tue 29 Dec, 14:05" */
export const momentOf = (at: string | Date) => `${dayOf(at)}, ${TIME.format(new Date(at))}`;
/** "09:00–12:00" */
export const hoursOf = (from: string, to: string) => `${TIME.format(new Date(from))}–${TIME.format(new Date(to))}`;
/** "Tue 29 Dec, 09:00–12:00" */
export const windowOf = (from: string, to: string) => `${dayOf(from)}, ${hoursOf(from, to)}`;

const CUTOFF_HOUR = 15;

/** The first day an order placed now can arrive: tomorrow, or the day after once today's packing is done; never a Sunday. */
export function firstDelivery(now = new Date()): string {
  const day = new Date(now);
  const hour = Number(TIME.format(now).slice(0, 2));
  day.setUTCDate(day.getUTCDate() + (hour >= CUTOFF_HOUR ? 2 : 1));
  if (WEEKDAY.format(day) === 'Sun') day.setUTCDate(day.getUTCDate() + 1);
  return dayOf(day);
}
