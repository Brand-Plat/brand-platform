const TICKET = { width: 741, height: 425, corner: 25, notch: 21, tear: 562, pad: 57 };

/**
 * The ticket's outline as an SVG path for a ticket this wide: a bite out of
 * each corner, and one at either end of the line where the stub tears off.
 */
export function ticketOutline(width: number): string {
  const k = width / TICKET.width;
  const w = width;
  const h = width / (TICKET.width / TICKET.height);
  const [corner, notch, tear] = [TICKET.corner * k, TICKET.notch * k, TICKET.tear * k];
  const bite = (r: number, x: number, y: number) => `A${r} ${r} 0 0 0 ${x} ${y}`;
  return (
    `M${corner} 0H${tear - notch}${bite(notch, tear + notch, 0)}H${w - corner}${bite(corner, w, corner)}` +
    `V${h - corner}${bite(corner, w - corner, h)}H${tear + notch}${bite(notch, tear - notch, h)}H${corner}${bite(corner, 0, h - corner)}` +
    `V${corner}${bite(corner, corner, 0)}Z`
  );
}

/** A name as capitals on up to three lines, a word on each; what's left over stays on the last. */
export function nameLines(name: string): string[] {
  const words = name.toUpperCase().split(/\s+/).filter(Boolean);
  return words.length > 3 ? [...words.slice(0, 2), words.slice(2).join(' ')] : words;
}

/** How much the name shrinks to stay clear of the stub and of the line below it (1: as designed). */
export function nameFit(lines: string[]): number {
  if (!lines.length) return 1;
  const letters = Math.max(...lines.map((l) => l.length));
  const wide = TICKET.tear - TICKET.pad - 0.03 * TICKET.width;
  const tall = 348 - 185 - 0.02 * TICKET.width;
  return Math.max(0.05, Math.min(1, wide / (letters * 0.59 * 64.79), tall / (lines.length * 65)));
}
