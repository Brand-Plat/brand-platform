import type { MoreLink } from '@/components/layout/more-links';

const SHELF =
  /\s+(?:(?:womens|mens|women’s|men’s|women's|men's|kids|kids'|kids’|girls|boys|designer|sports)\s+)?(?:all|clothing|clothes|menswear|womenswear|shoes|jeans|sports shop|sports|sportswear|fashion|trainers|bags|accessories|dresses|jackets|coats|boots|sandals|underwear|swimwear|t-shirts|shirts|trousers|jumpers|sunglasses|watches|jewellery|handbags|backpacks|socks|belts|hats|beauty)(?=$|,|\s+(?:for|on|&|and)\s).*$/i;

function brandName({ text, link }: MoreLink): string {
  const parts = new URL(link, 'https://site').pathname.split('/').filter(Boolean);
  const short = text.replace(SHELF, '').trim();
  if (parts.length < 2 || !short) return text;
  const dropped = text.slice(short.length).trim().toLowerCase();
  return parts.at(-1)!.endsWith(`-${dropped}`) ? text : short;
}

/** The brands of a list by name, each once (its own page before a part of it), without searches. */
export function brandNames(links: MoreLink[]): MoreLink[] {
  const byName = new Map<string, { link: MoreLink; own: boolean }>();
  for (const link of links) {
    if (link.link.includes('?q=')) continue;
    const text = brandName(link);
    const key = text.toLowerCase();
    const own = text === link.text;
    if (!byName.has(key) || (own && !byName.get(key)!.own))
      byName.set(key, { link: { ...link, title: text, text }, own });
  }
  return [...byName.values()].map((b) => b.link);
}
