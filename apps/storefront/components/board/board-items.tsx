'use client';

import Link from 'next/link';
import type { Product } from '@/components/home/types';
import HeartIcon from '@/components/icons/heart-icon';
import { Icon } from '@/components/icons/icon';
import ProductCard from '@/components/ui/product-card';
import type { BoardItem } from '@/lib/data/types';
import { matches, useBoardSelection } from '@/lib/utils/board-filter';

export type BoardCard = Pick<
  BoardItem,
  'key' | 'sku' | 'href' | 'brand' | 'name' | 'image' | 'flags' | 'price' | 'video' | 'sale' | 'category'
>;

function useVisible(items: BoardCard[]) {
  const selection = useBoardSelection();
  return items.filter((i) => matches(i, selection));
}

export function BoardCount({ items }: { items: BoardCard[] }) {
  const n = useVisible(items).length;
  return <strong data-testid="board-entity-count">{n === 1 ? '1 item' : `${n} items`}</strong>;
}

export function BoardGrid({
  items,
  path,
  selectedKey,
  phone,
}: {
  items: BoardCard[];
  path: string;
  selectedKey: string | null;
  phone: boolean;
}) {
  const visible = useVisible(items);
  const perRow = phone ? 3 : 4;
  const rows: BoardCard[][] = [];
  for (let i = 0; i < visible.length; i += perRow) rows.push(visible.slice(i, i + perRow));
  if (!rows.length) return <Nothing />;
  return (
    <section aria-label="The board’s items" className="board-grid">
      {rows.map((row) => (
        <div key={row[0]!.key} className="board-grid__row">
          {row.map((item) => (
            <GridItem
              key={item.key}
              path={path}
              item={item}
              selected={!phone && item.key === selectedKey}
              phone={phone}
            />
          ))}
        </div>
      ))}
    </section>
  );
}

const Nothing = () => (
  <p className="board-nothing">Nothing on this board matches these filters. Reset one to see more.</p>
);

function GridItem({
  path,
  item,
  selected,
  phone,
}: {
  path: string;
  item: BoardCard;
  selected: boolean;
  phone: boolean;
}) {
  const href = `${path}${path.includes('?') ? '&' : '?'}item=${encodeURIComponent(item.key)}`;
  const picture = (
    <>
      {item.image && <img draggable="false" alt={item.image.alt} src={item.image.src} loading="lazy" />}
      {item.video && !phone && !selected && <Icon name="playCircle" className="board-grid__video" />}
      {selected && (
        <span className="board-grid__on">
          <Icon name="eye" />
        </span>
      )}
    </>
  );
  return (
    <div className="board-grid__cell" data-card-type="media">
      {phone ? (
        <a data-testid="board-grid-item" href={item.href}>
          {picture}
        </a>
      ) : (
        <Link data-testid="board-grid-item" aria-current={selected || undefined} href={href} scroll={false}>
          {picture}
        </Link>
      )}
      {!selected && (
        <button className="board-grid__heart" type="button" aria-label="Add to favourites">
          <HeartIcon />
        </button>
      )}
    </div>
  );
}

const asProduct = (item: BoardCard): Product => ({
  sku: item.sku,
  href: item.href,
  brand: item.brand,
  name: item.name,
  price: item.price.map((p) => ({ text: p.text, sale: !!p.sale, strike: !!p.strike })),
  image: { alt: item.image?.alt ?? '', small: item.image?.src ?? '', medium: '', large: '' },
  flags: item.flags,
  benefit: null,
});

/** The Gallery view: product cards, four to a row, each with its "More options". */
export function BoardList({ items }: { items: BoardCard[] }) {
  const visible = useVisible(items);
  if (!visible.length) return <Nothing />;
  return (
    <ul className="board-list" role="list">
      {visible.map((item) => (
        <li key={item.key}>
          <ProductCard product={asProduct(item)} />
          <button
            type="button"
            className="board-list__more"
            aria-label="More options"
            id={`more-trigger-ern:product::${item.sku}`}
            aria-haspopup="dialog"
            aria-expanded="false"
            data-board-item={item.key}
          >
            <Icon name="more" />
          </button>
        </li>
      ))}
    </ul>
  );
}
