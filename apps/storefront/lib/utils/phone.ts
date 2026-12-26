/** An Ethiopian mobile number however it was typed (0911…, 911…, +251 911…), as +251911234567; null when it isn't one. */
export function ethiopianNumber(typed: string): string | null {
  const digits = typed
    .replace(/\D/g, '')
    .replace(/^(00)?251/, '')
    .replace(/^0/, '');
  return /^[79]\d{8}$/.test(digits) ? `+251${digits}` : null;
}

/** "+251 911 234 567" */
export const spacedNumber = (number: string) => number.replace(/^\+251(\d{3})(\d{3})(\d{3})$/, '+251 $1 $2 $3');
