const KEY = 'reminders';

function readAll(): Record<string, string> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

export const readReminder = (product: string): string | null => readAll()[product] ?? null;

export function writeReminder(product: string, sku: string | null) {
  const all = readAll();
  if (sku) all[product] = sku;
  else delete all[product];
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {}
}
