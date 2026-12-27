import { siteHref } from '@/lib/data/links';
import { keyed } from '@/lib/utils/keyed';

const PIECE = /(\*\*[^*]+\*\*|\[TO CONFIRM[^\]]*\]|\[[^\]]+\]\([^)\s]+\))/;
const LINK = /^\[([^\]]+)\]\(([^)\s]+)\)$/;

/** A paragraph that is nothing but a link, which is shown as a button. */
export function buttonIn(text: string): { text: string; href: string } | null {
  const link = LINK.exec(text.trim());
  return link ? { text: link[1]!, href: siteHref(link[2]!) } : null;
}

export default function RichText({ children }: { children: string }) {
  return keyed(children.split(PIECE), (piece) => piece.slice(0, 40)).map(({ key, item: piece }) => {
    if (piece.startsWith('**')) return <strong key={key}>{piece.slice(2, -2)}</strong>;
    if (piece.startsWith('[TO CONFIRM')) return <mark key={key}>{piece}</mark>;
    const link = LINK.exec(piece);
    if (link && /^(\/(?!\/)|#|https:\/\/|mailto:|tel:)/.test(link[2]!)) {
      return (
        <a key={key} href={link[2]!.startsWith('/') ? siteHref(link[2]!) : link[2]}>
          {link[1]}
        </a>
      );
    }
    return piece;
  });
}
