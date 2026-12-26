import TileFrame from '@/components/home/tile-frame';
import CarouselHeading from '@/components/ui/carousel-heading';
import type { LandingBlock } from './types';

type Block = Extract<LandingBlock, { type: 'brand-links' }>;

export default function BrandLinks({ block }: { block: Block }) {
  return (
    <TileFrame frame={block.frame}>
      <CarouselHeading title={block.title ?? 'Houses to know'} subtitle="Go straight to a designer" info={false} />
      <ul className="houses" role="list">
        {block.links.map((link) => (
          <li key={link.href}>
            <a href={link.href}>{link.text}</a>
          </li>
        ))}
      </ul>
    </TileFrame>
  );
}
