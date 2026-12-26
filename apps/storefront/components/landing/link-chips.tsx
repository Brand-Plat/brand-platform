import TileFrame from '@/components/home/tile-frame';
import CategoryLink from '@/components/listing/category-link';
import LinkRow from '@/components/listing/link-row';
import type { LandingBlock } from './types';

type Block = Extract<LandingBlock, { type: 'link-chips' }>;

export default function LinkChips({ block }: { block: Block }) {
  return (
    <TileFrame frame={block.frame}>
      <div className="landing-links">
        <LinkRow label="Pages">
          {block.links.map((link) => (
            <li key={link.href + link.text}>
              <CategoryLink className="category-link" href={link.href}>
                {link.text}
              </CategoryLink>
            </li>
          ))}
        </LinkRow>
      </div>
    </TileFrame>
  );
}
