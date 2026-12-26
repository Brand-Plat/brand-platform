const FULL = new Intl.NumberFormat('en-GB');
const SHORT = new Intl.NumberFormat('en-GB', { notation: 'compact', maximumFractionDigits: 1 });

/** A number of people or saves the way profiles show it: "842", "9,120", "24.4K". */
export const shortCount = (count: number) => (count < 10_000 ? FULL : SHORT).format(count);
