import type { ReactNode } from 'react';
import Carousel from '@/components/ui/carousel';
import SkipOver from '@/components/ui/skip-over';

/**
 * A row of cards that scrolls sideways. Four fit beside each other, two on
 * phones; a class on `className` can change that with --per-view, or
 * `listClassName` and `itemClassName` can lay the row out differently.
 */
export default function ScrollCarousel({
  label,
  className,
  listClassName = 'carousel__list',
  itemClassName = 'carousel__item',
  items,
}: {
  label: string;
  className?: string | undefined;
  listClassName?: string;
  itemClassName?: string;
  items: { key: string; node: ReactNode; className?: string | undefined }[];
}) {
  return (
    <Carousel {...(className ? { className } : {})}>
      <SkipOver label={label}>
        <ul className={listClassName} role="list">
          {items.map((item) => (
            <li key={item.key} className={item.className ? `${itemClassName} ${item.className}` : itemClassName}>
              {item.node}
            </li>
          ))}
        </ul>
      </SkipOver>
    </Carousel>
  );
}
